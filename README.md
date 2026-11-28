# Tecnocel — Laboratorio Celular
Proyecto Final de Estadías Profesionales

## Estructura
- `frontend/` → Landing page, panel administrativo (`admin/`) y escáner QR (`scanner/`). HTML + JS sin build.
- `backend/` → API REST con Express y bot de WhatsApp (Node.js)
- `analytics/` → Análisis de datos (Python)
- `db/schema/` → Esquema de PostgreSQL
- `db/seeds/` → Datos de prueba, **solo para local**
- `docs/` → [Despliegue con PostgreSQL](docs/DESPLIEGUE_POSTGRES.md)

## Requisitos
| Herramienta | Versión |
|---|---|
| Node.js | 22 recomendado; mínimo 20.19 (la 20 ya no recibe soporte desde abril de 2026), con el npm 10 que incluyen |
| Docker Desktop | Con Docker Compose |
| Python | 3.11 o superior |
| Git | Para clonar; una dependencia de Baileys se descarga desde GitHub |

> **npm 12 o superior:** bloquea por defecto las dependencias que vienen de Git, así que
> `npm ci` falla con `EALLOWGIT` (por `libsignal`, que usa Baileys). Usa el npm 10 que
> viene con Node 20 o 22. Relajar esa protección es una decisión de seguridad aparte.
> Comprueba tu versión con `npm -v`.

## Levantar todo en local
Los comandos parten de la raíz del repositorio.

### 1. Configuración
```bash
cp backend/.env.example backend/.env        # PowerShell: Copy-Item backend/.env.example backend/.env
```
Pon un valor aleatorio en `SECRET_KEY`. Puedes generarlo con:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Base de datos (Docker)
```bash
docker compose up -d --wait
```
Con un volumen vacío, crea las tablas y carga los datos de prueba (56 piezas, 30 órdenes
y su historial de movimientos). Adminer queda en http://localhost:8080 (servidor `db`).

```bash
docker compose exec db psql -U tecnocel -d tecnocel   # consola SQL
docker compose down                                   # detener (los datos se conservan)
docker compose down -v                                # BORRA todos los datos locales
```
Los archivos de `db/` solo se ejecutan cuando el volumen está vacío. Si el esquema cambia,
hay que recrear la base (se pierde lo que tengas en ella) o migrarla a mano.

### 3. API
```bash
cd backend
npm ci
npm run dev          # http://localhost:3000  (estado: http://localhost:3000/health)
```

### 4. Frontend
En otra terminal, desde la raíz:
```bash
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```
Abre http://localhost:5500/admin/login.html. También sirve Live Server. Con `npx serve`
no funciona la recuperación de contraseña, porque su redirección quita el `?token=`.

- **La primera cuenta que se registre queda como administradora.** Las siguientes quedan
  pendientes hasta que el administrador las apruebe.
- Sin `EMAIL_USER` o `EMAIL_APP_PASSWORD`, el enlace de recuperación se imprime en la
  consola de la API (solo en local).

### 5. Bot de WhatsApp
```bash
cd backend
npm run bot          # escanear el QR desde WhatsApp → Dispositivos vinculados
```
**Usa un número dedicado a pruebas:** el bot puede responder a cualquier mensaje que reciba
esa cuenta, incluidos los de grupos. La sesión se guarda en `backend/auth_info/` (no se
sube a Git). Nunca escribe a los números ficticios `5210000000…` de las semillas.

### 6. Analytics
Desde la raíz, con un entorno virtual:
```bash
python -m venv .venv
.venv/bin/python -m pip install -r analytics/requirements.txt
.venv/bin/python analytics/analizar.py
```
En Windows:
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r analytics\requirements.txt
.\.venv\Scripts\python.exe analytics\analizar.py
```
Los resultados quedan en las tablas `predicciones_*` y en un PNG en `analytics/reportes/`.
El Excel se descarga desde el panel (**Descargar análisis de IA**). Las predicciones sobre
los datos de prueba no sirven para tomar decisiones.

Sin `DATABASE_URL`, el análisis lee los CSV que exporta el panel desde `analytics/datos/`.

> Si el Control de aplicaciones de Windows bloquea una librería de Python, no desactives
> la protección: guarda el mensaje y revisa qué archivo fue. Por ese motivo
> `requirements.txt` limita SQLAlchemy a la 2.0, que también funciona en Python puro.

## Variables de entorno (`backend/.env`)
La API, el bot y el análisis leen el mismo archivo. Una variable ya definida en la terminal
tiene prioridad sobre el archivo.

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | Sí (API y bot) | Conexión a PostgreSQL. `localhost:5432` en tu máquina; `db:5432` dentro de Compose |
| `SECRET_KEY` | Sí (API y bot) | Se exige al arrancar. Hoy ningún otro código la usa; las sesiones usan tokens aleatorios guardados en la base |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Solo Docker | Usuario y base que crea Compose. Deben coincidir con `DATABASE_URL` |
| `DATABASE_SSL` | No | `true` activa SSL (bases administradas). En local, sin definir |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | No | `false` cifra sin verificar el certificado. Por defecto se verifica |
| `PORT` | No | Puerto de la API (3000) |
| `FRONTEND_URL` | Recomendada | Orígenes permitidos por CORS, separados por comas. Sin definir, permite cualquiera |
| `FRONTEND_RESET_URL` | Para recuperar contraseña | Dirección de `admin/restablecer.html` |
| `EMAIL_USER`, `EMAIL_APP_PASSWORD` | En producción | Gmail y su contraseña de aplicación |
| `NODE_ENV` | En producción | `production` impide imprimir enlaces de recuperación |
| `OWNER_WHATSAPP_NUMBER` | No | Número que recibe aviso de cada cotización (`521XXXXXXXXXX`) |

Si el certificado lo firma una autoridad privada, puedes mantener la verificación indicando
su archivo: `NODE_EXTRA_CA_CERTS` (Node) y `PGSSLROOTCERT` (Python).

## Calidad
```bash
cd backend && npm run lint
```
El CI (`.github/workflows/deploy.yml`) ejecuta `npm ci` y el lint en cada Pull Request y
push a `master`. Todavía no hay pruebas automatizadas en el repositorio.
