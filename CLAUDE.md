# CLAUDE.md — Tecnocel Laboratorio Celular

Instrucciones para Claude Code en este repositorio. Léelas completas antes de cada tarea.

## Qué es el proyecto
Sistema de un laboratorio de reparación de celulares:
- `frontend/` — landing page, panel administrativo (`admin/`) y escáner QR (`scanner/`). HTML + JS sin build.
- `backend/` — API REST con Express (`src/app.js`) y bot de WhatsApp con Baileys (`src/bot/bot.js`, proceso aparte: `npm run bot`).
- `analytics/` — análisis en Python (pandas + scikit-learn), punto de entrada `analizar.py`.
- `db/schema/` — esquema de PostgreSQL. `db/seeds/` — datos de prueba, solo para local.
- `docs/DESPLIEGUE_POSTGRES.md` — pasos y riesgos para llevar la migración a producción.

Arquitectura en capas: controllers → services → repositories → config. Solo los repositorios hablan con el almacenamiento.

## Migración de Google Sheets a PostgreSQL (fases 1 a 7 completas; falta la 8)
Rama de trabajo: `feature/migracion-postgres`. La rama de producción es `master` (despliega automáticamente): nunca hacer commit directo en ella.

### Decisiones ya tomadas (no reabrir sin preguntar)
- PostgreSQL corre **solo en local** con Docker Compose. Producción (Railway) no se toca en esta etapa.
- **No** se migran los datos reales de Sheets ni `backend/data/usuarios.json`. La base arranca vacía.
- Las **sesiones de login pasan a la base** (tabla `sesiones`).
- **SQL directo con `pg`** (node-postgres). Sin ORM, sin query builders. Esquema en `db/schema/*.sql`.
- Python usa SQLAlchemy + psycopg para leer/escribir.

### Fases (una por sesión; no hacer commits hasta que el usuario lo pida)
1. Preparación: este archivo, `backend/.env.example`, rama nueva. ✅
2. Infraestructura: `docker-compose.yml`, esquema, `backend/src/config/db.js`, `env.js` con `DATABASE_URL`, `/health` con `SELECT 1`. ✅
3. Inventario y movimientos (repositorios + `inventario.service.js`, `ajustarStock` transaccional). ✅
4. Órdenes de servicio (repositorio + `ordenes.service.js`; `notificado` booleano). ✅
5. Usuarios, tokens de recuperación y sesiones (+ `await` en auth). ✅
6. Analytics Python y `analisis.service.js` leyendo tablas `predicciones_*`. ✅
7. Limpieza: Google Sheets eliminado, esquema separado de semillas, `db:schema`, SSL opcional, ESLint en CI y documentación. ✅
8. **Pendiente:** script de migración de los datos reales de Sheets (conservando los IDs). La rama no debe unirse a `master` sin resolver lo descrito en `docs/DESPLIEGUE_POSTGRES.md`.

Pendientes fuera de la migración: el panel no permite elegir los motivos `garantia` ni `merma_error`; falta decidir dónde corren el bot y el análisis en producción.

### Reglas obligatorias
1. **No cambiar el contrato de la API.** Mismas rutas, mismos códigos HTTP, misma forma `{ success, data | message }` y mismos nombres de campo en `snake_case` (`id`, `stock_minimo`, `fecha_alta`, `id_orden`, `nombre_cliente`, `id_movimiento`, `stock_resultante`, ...). El frontend no se modifica salvo `API_URL` en la fase 7.
2. **Conservar los IDs de texto** (`TC-<epoch ms>`, `MOV-...`, `ORD-...`, `USR-...`) como llave primaria `TEXT`. Los QR impresos y los folios de WhatsApp dependen de ellos.
3. **`await` en todo acceso a datos.** Al volver asíncrono un repositorio, revisar TODOS sus llamadores (`grep -rn "<nombreRepo>\." backend/src`). Un `if (repo.buscar(...))` sin `await` recibe una Promesa y siempre es verdadero.
4. **Consultas parametrizadas siempre** (`$1, $2`). Nunca concatenar valores en SQL.
5. **Operaciones de stock atómicas**: `UPDATE inventario SET stock = stock + $1 WHERE id = $2 AND stock + $1 >= 0 RETURNING *` y el `INSERT` en `movimientos` dentro de la misma transacción (`BEGIN`/`COMMIT`/`ROLLBACK` con un cliente del pool).
6. Tipos: registrar `pg.types.setTypeParser(1700, parseFloat)` para que `NUMERIC` llegue como número. Fechas vacías = `NULL`.
7. El repositorio traduce snake_case de la BD a lo que espera el servicio cuando difiera (ej. usuarios: `password_hash AS "passwordHash"`), para no reescribir la lógica de negocio.
8. Comentarios y mensajes en español, siguiendo el estilo existente (encabezado `archivo.js — Responsabilidad ÚNICA: ...`).
9. Nunca subir `.env`, `backend/auth_info/`, `backend/credenciales/` ni `backend/data/`.
10. No tocar el flujo conversacional del bot (`bot/handlers/*`) salvo lo estrictamente necesario por tipos (ej. `notificado`).

## Comandos
```bash
docker compose up -d            # levantar Postgres (desde la raíz)
docker compose down             # detener (los datos quedan en el volumen)
docker compose down -v          # BORRA los datos; al levantar se cargan db/schema y db/seeds
docker compose exec db psql -U tecnocel -d tecnocel   # consola SQL

cd backend && npm ci && npm run dev        # API en http://localhost:3000 (npm 10; ver README)
cd backend && npm run bot                  # bot de WhatsApp (escanear QR)
cd backend && npm run lint                 # lint
cd backend && npm run db:schema            # crea el esquema en una base VACÍA (sin semillas)
cd analytics && pip install -r requirements.txt && python analizar.py
```
Host de Postgres: `localhost:5432` si el backend corre en tu máquina; `db:5432` si corre dentro de Compose.

## Cómo trabajar cada fase
1. Leer este archivo y los archivos que la fase toca antes de proponer cambios.
2. Presentar un plan corto y esperar aprobación.
3. Implementar solo lo de la fase. Nada de refactors ajenos.
4. Al terminar: mostrar `git diff --stat`, correr la verificación de la fase y proponer el mensaje de commit (`feat(db): ...`).
