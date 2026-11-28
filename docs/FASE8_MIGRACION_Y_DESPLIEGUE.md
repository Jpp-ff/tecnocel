# Fase 8 — Migración de Google Sheets a PostgreSQL y despliegue a producción

> **Para quién es este documento.** Lo leen tanto personas como Claude / Claude Code.
> Cada paso indica **quién lo hace**:
> - 🤖 **Claude Code**: puede hacerlo solo, dentro del repositorio y en la máquina local.
> - 🧑 **Persona**: requiere un panel web, una cuenta, una decisión o un dispositivo físico.
> - 🤝 **Juntos**: Claude Code prepara o ejecuta y una persona supervisa o aprueba.
>
> Complementa a [`DESPLIEGUE_POSTGRES.md`](DESPLIEGUE_POSTGRES.md), que describe la
> configuración de Railway, SSL, revertir y pruebas de humo. Aquí no se repite: se enlaza.

---

## 0. Contexto en una página

- La rama `feature/migracion-postgres` reemplaza Google Sheets por PostgreSQL (fases 1–7,
  ya con commits). **No se ha unido a `master`**; unirla despliega automáticamente
  (Railway → backend, Vercel → frontend).
- En producción los **datos reales siguen en Google Sheets**. Si la rama se despliega sin
  migrarlos, el panel queda vacío, los **QR impresos** dejan de funcionar (apuntan a IDs
  `TC-…` inexistentes) y los **folios** `ORD-…` de los clientes no aparecen.
- La fase 8 tiene dos partes:
  1. **Parte A (código):** un script que lee una descarga `.xlsx` del Google Sheets y carga
     los datos en PostgreSQL conservando los IDs.
  2. **Parte B (operación):** crear la base en Railway, ensayar, migrar en una ventana de
     mantenimiento, desplegar y probar.

### Por qué un `.xlsx` y no la API de Google
- No hace falta reinstalar `googleapis` ni conseguir credenciales de cuenta de servicio.
- Cualquier persona con acceso de lectura al Sheets puede descargarlo
  (**Archivo → Descargar → Microsoft Excel (.xlsx)**).
- El archivo queda como respaldo exacto de lo que se migró.
- `exceljs` ya es dependencia del backend.

---

## 1. Decisiones que el encargado debe tomar antes de empezar 🧑

Llenar esta tabla y pegarla en el PR o en `CLAUDE.md` antes de la Parte B.

| # | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| D1 | ¿Dónde vive PostgreSQL en producción? | Postgres de Railway / otro proveedor | Postgres de Railway, en el mismo proyecto que la API (red privada) |
| D2 | ¿Dónde corre el bot de WhatsApp hoy y dónde correrá? | Servicio de Railway con volumen / equipo local siempre encendido | Servicio aparte en Railway con volumen para `backend/auth_info/` |
| D3 | ¿Se migran los usuarios de `usuarios.json` del servidor? | Sí (si existe el archivo) / No, todos se registran de nuevo | Sí, si existe: los hashes bcrypt son compatibles y evita que un desconocido se registre primero como admin |
| D4 | ¿Qué hacer con órdenes en `listo` que nunca se avisaron? | Marcarlas como avisadas / dejar que el bot las avise al arrancar | Marcarlas como avisadas, salvo las de las últimas 48 h (el script las lista para decidir) |
| D5 | ¿Se limpian los asteriscos de los nombres? (ver §3.6) | Sí / No | Sí |
| D6 | Ventana de mantenimiento | Fecha, hora y duración | Fuera del horario del taller (L–V 10–20 h, S 10–18 h); reservar 90 min |
| D7 | ¿Quién ejecuta cada paso de la Parte B? | Nombres | Encargado: Railway, Vercel y unión del PR. Dueño: registro/validación y WhatsApp |

---

## 2. Qué se migra y qué no

| Origen (Google Sheets) | Destino | Se migra | Notas |
|---|---|---|---|
| Hoja `Inventario` | `inventario` | ✅ | Conservar `id` (QR impresos) |
| Hoja `Movimientos` | `movimientos` | ✅ | Conservar `id_movimiento`; si `id_pieza` no existe en inventario → `NULL` |
| Hoja `Ordenes_Servicio` | `ordenes_servicio` | ✅ | Conservar `id_orden` (folios) |
| `backend/data/usuarios.json` del servidor | `usuarios` | Opcional (D3) | Mismo hash bcrypt; `passwordHash` → `password_hash` |
| Hojas `Predicciones_*` | `predicciones_*` | ❌ | Se regeneran corriendo `analytics/analizar.py` después |
| Hoja `Cotizaciones` (si existe) | — | ❌ | Código muerto, ya eliminado. El script solo informa cuántas filas tiene |
| `reset_tokens.json`, sesiones | — | ❌ | Temporales; los usuarios inician sesión de nuevo |

---

## 3. Parte A — Especificación del script 🤖

### 3.1 Archivos

| Archivo | Contenido |
|---|---|
| `backend/scripts/migrar-desde-sheets.js` | Punto de entrada (CLI) |
| `backend/scripts/migracion/leer-xlsx.js` | Lectura del `.xlsx` y mapeo de encabezados |
| `backend/scripts/migracion/transformar.js` | Limpieza y validación por entidad (funciones puras, sin BD) |
| `backend/scripts/migracion/cargar.js` | Inserción en PostgreSQL en una transacción |
| `backend/scripts/migracion/__tests__/` | Pruebas con un `.xlsx` **sintético** (nunca datos reales) |
| `backend/package.json` | Script `"db:migrar-sheets": "node scripts/migrar-desde-sheets.js"` |

Reglas de `CLAUDE.md` vigentes: SQL parametrizado, comentarios en español con el estilo
`archivo.js — Responsabilidad ÚNICA: …`, sin ORM, sin dependencias nuevas salvo que sean
imprescindibles (preguntar antes).

### 3.2 Interfaz de línea de comandos

```
npm run db:migrar-sheets -- --archivo <ruta.xlsx> [opciones]

  --archivo <ruta>          Obligatorio. Descarga .xlsx del Google Sheets.
  --usuarios <ruta>         Opcional (D3). usuarios.json del servidor.
  --reporte <ruta>          Dónde escribir el reporte JSON. Por defecto: carpeta del .xlsx.
                            Nunca dentro del repositorio (contiene datos personales).
  --zona-horaria <IANA>     Zona del Google Sheets. Por defecto America/Mexico_City.
  --aviso-reciente-horas N  Órdenes "listo" no avisadas más recientes que N horas quedan
                            pendientes de aviso (D4). Por defecto 48. Con 0 se marcan todas.
  --limpiar-asteriscos      Quita "*" y espacios iniciales de textos de órdenes (D5).
  --omitir-invalidas        Importa las filas válidas aunque haya filas con error fatal.
                            Sin esta opción, cualquier error fatal aborta todo.
  --aplicar                 Escribe en la base. SIN esta opción es un ENSAYO (dry-run):
                            lee, transforma, valida y reporta, pero no escribe nada.
```

Comportamiento obligatorio:
1. Muestra **`Base de destino: host:puerto/base`** (sin usuario ni contraseña), igual que
   `aplicar-esquema.js`, y el modo (`ENSAYO` o `APLICAR`).
2. Usa `opcionesConexion()` de `src/config/ssl.js` (respeta `DATABASE_SSL`).
3. Toma `DATABASE_URL` del entorno; `backend/.env` solo como respaldo (igual que
   `aplicar-esquema.js`). Las variables de la terminal tienen prioridad.
4. Con `--aplicar`, exige que `inventario`, `movimientos` y `ordenes_servicio` (y `usuarios`
   si se pasa `--usuarios`) **existan y estén vacías**. Si alguna tiene filas, termina con
   error sin tocar nada. **Nunca borra ni actualiza filas existentes.**
5. Todo en **una sola transacción** con `pg_advisory_xact_lock(hashtext('tecnocel:migracion'))`.
   Si cualquier paso falla → `ROLLBACK` completo.
6. Código de salida 0 solo si terminó bien (ensayo sin errores fatales, o aplicación con
   `COMMIT`). En cualquier otro caso, 1.
7. No imprime en consola datos personales fila por fila (nombres, teléfonos, problemas):
   la consola muestra conteos; el detalle va al reporte JSON.

### 3.3 Lectura del `.xlsx`

- Busca las hojas por nombre exacto: `Inventario`, `Movimientos`, `Ordenes_Servicio`.
  Si falta una, error fatal con la lista de hojas encontradas. Si existe `Cotizaciones`,
  reporta su número de filas y la ignora.
- La **fila 1 es el encabezado**. Mapea columnas **por nombre** (sin distinguir mayúsculas,
  quitando espacios y acentos), no por posición. Encabezados obligatorios:

  | Hoja | Encabezados |
  |---|---|
  | Inventario | `id, marca, calidad, modelo, precio, stock, stock_minimo, fecha_alta` |
  | Movimientos | `id_movimiento, id_pieza, marca, modelo, tipo, cantidad, stock_resultante, fecha, motivo` |
  | Ordenes_Servicio | `id_orden, nombre_cliente, telefono, dispositivo, modelo_especifico, problema, estado, fecha_cotizacion, fecha_listo, fecha_entrega, notas_entrega, notificado` |

  Falta un encabezado obligatorio → error fatal. Columnas extra → aviso y se ignoran.
- Ignora filas completamente vacías. Recuerda el **número de fila de Excel** de cada
  registro para el reporte.
- Valor de celda: `exceljs` puede devolver `string`, `number`, `Date`, `boolean`, objetos
  de texto enriquecido (`{ richText }`), fórmulas (`{ formula, result }`) o hipervínculos
  (`{ text, hyperlink }`). Normaliza todo a un valor plano antes de transformar.

### 3.4 Conversión de tipos (común)

Las hojas se escribieron con `valueInputOption: 'USER_ENTERED'`, así que Google pudo
convertir textos en números o fechas. El script debe aceptar todas estas formas:

**Textos:** `trim()`. Celda vacía → `''`. Números en columnas de texto (por ejemplo un ID
convertido a número) → `String(n)` sin notación científica; si se detecta notación
científica o pérdida de dígitos, **error fatal** de esa fila.

**Enteros** (`stock`, `stock_minimo`, `cantidad`, `stock_resultante`): aceptar número o
texto numérico (`"3"`, `" 3 "`). Decimales no enteros → error. Vacío → valor por defecto
de la columna (ver cada entidad) o error si no tiene.

**Precio:** quitar `$`, `MXN`, espacios y separadores de miles (`,`). Aceptar `"1,280.50"`,
`"$280"`, `280`. Negativo o no numérico → error. Redondear a 2 decimales.

**Fechas** — el caso más delicado:

| Forma en el `.xlsx` | Interpretación |
|---|---|
| Texto ISO con zona (`2026-11-20T16:04:05.123Z`, `…-06:00`) | Tal cual |
| Celda de fecha (`Date` de exceljs) | **Hora local del Sheets**: exceljs entrega la fecha como si fuera UTC; reinterpretar sus componentes en `--zona-horaria` |
| Número de serie de Excel (ej. `46345.67`) | Días desde 1899-12-30, en `--zona-horaria` |
| Texto `dd/mm/aaaa`, `dd/mm/aaaa hh:mm`, `dd/mm/aaaa, hh:mm:ss a. m.` (formato `es-MX` de `toLocaleString`) | Día/mes/año (NUNCA mes/día), en `--zona-horaria` |
| Vacío | `NULL` si la columna lo admite; si no, ver cada entidad |
| Cualquier otra cosa | Error de la fila |

Implementar la conversión de zona horaria con `Intl.DateTimeFormat` (sin dependencias
nuevas). Las pruebas deben cubrir el cambio de horario de verano en fechas pasadas.

### 3.5 Reglas por entidad

**Inventario**
| Columna | Regla |
|---|---|
| `id` | Obligatorio. Formato esperado `TC-<dígitos>`; otro formato → aviso, se conserva tal cual. Duplicado → error fatal (QR ambiguo) |
| `marca`, `calidad`, `modelo` | Texto; vacío → aviso |
| `precio` | Ver §3.4; vacío → `0` con aviso |
| `stock` | Entero ≥ 0; vacío → `0`; negativo → error |
| `stock_minimo` | Entero ≥ 0; vacío → `3` |
| `fecha_alta` | Fecha; vacía o inválida → hora de la migración, con aviso |

**Movimientos**
| Columna | Regla |
|---|---|
| `id_movimiento` | Obligatorio y único; duplicado → se omite el segundo, con aviso |
| `id_pieza` | Si no existe en el inventario migrado → `NULL` con aviso (la pieza se borró); se conservan `marca` y `modelo` |
| `tipo` | `entrada`/`salida` sin importar mayúsculas. Vacío → se deduce del signo de `cantidad` |
| `cantidad` | Entero ≠ 0. Si `tipo = salida` y es positiva → se vuelve negativa (aviso); si `entrada` y negativa → error |
| `stock_resultante` | Entero ≥ 0 |
| `fecha` | Obligatoria; inválida → error de la fila |
| `motivo` | Texto; vacío → `reparacion` si es salida, `reabastecimiento` si es entrada |

**Ordenes_Servicio**
| Columna | Regla |
|---|---|
| `id_orden` | Obligatorio y único; duplicado → error fatal (folio ambiguo) |
| `nombre_cliente`, `dispositivo`, `problema` | Texto; vacío → `'(sin dato)'` con aviso (las columnas son `NOT NULL`) |
| `telefono` | Texto. Si no contiene `@` → aviso (el bot no podrá escribirle); no se modifica |
| `modelo_especifico`, `notas_entrega` | Texto; vacío → `''` |
| `estado` | Normalizar: minúsculas, sin acentos, espacios → `_`. Válidos: `pendiente`, `en_reparacion`, `listo`, `entregado`. Otro valor → error de la fila |
| `fecha_cotizacion` | Obligatoria; inválida → error de la fila |
| `fecha_listo` / `fecha_entrega` | `NULL` si están vacías. Si el estado es `listo`/`entregado` y falta la fecha → aviso, se deja `NULL` |
| `notificado` | `si`/`sí`/`true`/`1` → `true`. Si el estado es `entregado` → siempre `true`. Si es `listo` y no estaba avisada: `false` solo si `fecha_listo` es más reciente que `--aviso-reciente-horas`; si no, `true`. Todas las que queden `false` se listan en el reporte (el bot las avisará al arrancar) |

**Usuarios** (solo con `--usuarios`)
| Campo JSON | Columna | Regla |
|---|---|---|
| `id` | `id` | Obligatorio y único |
| `nombre` | `nombre` | |
| `email` | `email` | Minúsculas; duplicado sin importar mayúsculas → error fatal |
| `passwordHash` | `password_hash` | Debe empezar con `$2a$`, `$2b$` o `$2y$` (bcrypt); si no → error |
| `rol` | `rol` | `admin` o `tecnico` |
| `estado` | `estado` | Si falta → `aprobado` (compatibilidad con `listarUsuarios`) |
| `fechaRegistro` | `fecha_registro` | ISO; inválida → hora de la migración |

Validación final de usuarios: debe haber **al menos un `admin` aprobado**; si no, error
fatal: sin él nadie podría aprobar cuentas, y como la tabla ya no estaría vacía, ningún
registro nuevo podría quedar como admin.

### 3.6 Limpieza de asteriscos (con `--limpiar-asteriscos`)

El mensaje de la landing usa `*Nombre:*` (negritas de WhatsApp) y `landingParser.js` extrae
lo que sigue a `Nombre:`, así que las órdenes creadas desde la página pueden tener valores
como `"* Juan Pérez"`. Con la opción, en `nombre_cliente`, `dispositivo`,
`modelo_especifico` y `problema` se quita el prefijo `^\*\s*`. El reporte cuenta cuántos
valores se modificaron. *(El arreglo del parser queda fuera de esta fase; ver §7.)*

### 3.7 Inserción

Orden dentro de la transacción: `usuarios` (si aplica) → `inventario` → `movimientos` →
`ordenes_servicio`. Inserciones por lotes (por ejemplo 500 filas por `INSERT … VALUES`),
siempre con parámetros. Después de insertar, **verificaciones** (dentro de la misma
transacción, antes del `COMMIT`):
- Los conteos en la base coinciden con las filas válidas de cada entidad.
- La suma de `stock` coincide con la del archivo.
- Conteo de órdenes por estado coincide.
- Para cada pieza con movimientos: compara su `stock` con el `stock_resultante` de su
  movimiento más reciente. Las diferencias **no** son fatales (puede haber ajustes
  anteriores al registro de movimientos), pero se reportan.
Si una verificación obligatoria falla → `ROLLBACK`.

### 3.8 Reporte

Archivo JSON (`--reporte`) más un resumen en consola:

```json
{
  "fecha": "…", "modo": "ENSAYO|APLICAR", "destino": "host:puerto/base",
  "archivo": "nombre.xlsx", "sha256_archivo": "…",
  "entidades": {
    "inventario":  { "leidas": 0, "importadas": 0, "omitidas": 0, "errores": [], "avisos": [] },
    "movimientos": { … }, "ordenes": { … }, "usuarios": { … }
  },
  "ordenes_pendientes_de_aviso": [ { "id_orden": "…", "fecha_listo": "…" } ],
  "diferencias_stock": [ { "id": "…", "stock": 0, "ultimo_stock_resultante": 0 } ],
  "hoja_cotizaciones_filas": 0,
  "asteriscos_limpiados": 0
}
```
Cada error/aviso: `{ "hoja", "fila_excel", "columna", "valor", "mensaje" }`. Para no copiar
datos personales en exceso, `valor` se recorta a 40 caracteres.

### 3.9 Pruebas 🤖

Generar con `exceljs` un `.xlsx` **sintético** (nunca real) que cubra al menos:
precios con `$` y comas; IDs como número; fechas en las 4 formas de §3.4 (incluida una
de horario de verano); filas vacías intermedias; columnas en otro orden y una columna extra;
ID de inventario duplicado (fatal); movimiento huérfano; salida con cantidad positiva;
estados `"En Reparación"`, `"LISTO"`; `notificado` en `"si"`, `""`, `"TRUE"`;
una orden `listo` reciente y otra antigua sin avisar; nombres con `"* "`; teléfono sin `@`;
una hoja `Cotizaciones` con filas; `usuarios.json` con y sin `estado`, con correo repetido.

Casos a probar:
1. Funciones de `transformar.js` (unitarias, sin BD).
2. Ensayo (sin `--aplicar`) → no escribe nada.
3. `--aplicar` en una base vacía → conteos y verificaciones correctas.
4. `--aplicar` otra vez → falla porque las tablas no están vacías, sin cambios.
5. Error fatal sin `--omitir-invalidas` → no escribe nada; con la opción → importa las válidas.
6. Fallo provocado a mitad de la carga → `ROLLBACK` completo.
7. Tras migrar: la API local lista el inventario, el escáner (`POST /api/inventario/:id/usar`)
   encuentra una pieza por su ID original, el bot (socket falso) encuentra órdenes por
   teléfono, y un usuario migrado inicia sesión con su contraseña original.
8. `npm run lint` pasa.

Base de pruebas: **una base aparte** dentro del contenedor local, nunca la de desarrollo:
```bash
docker compose exec db createdb -U tecnocel tecnocel_ensayo
# DATABASE_URL=postgresql://tecnocel:<pass>@localhost:5432/tecnocel_ensayo
cd backend && npm run db:schema    # solo esquema, sin semillas
```
Al terminar las pruebas: `docker compose exec db dropdb -U tecnocel tecnocel_ensayo`.

### 3.10 Documentación 🤖
- Añadir a `docs/DESPLIEGUE_POSTGRES.md` §5 un enlace a este documento.
- `README.md`: sección breve "Migrar datos desde Google Sheets".
- `CLAUDE.md`: fase 8 en curso; la regla "no hacer commits hasta que el usuario lo pida"
  sigue vigente.
- `.gitignore`: añadir `*.xlsx` y `reporte-migracion*.json` para que nunca se suban datos
  reales por accidente.

---

## 4. Parte B — Preparación (días antes de la ventana)

| Paso | Quién | Qué |
|---|---|---|
| B1 | 🧑 Encargado | Responde las decisiones D1–D7 (§1). |
| B2 | 🧑 Encargado | En Railway, anota la configuración actual del servicio de la API (directorio raíz, comando de arranque, variables, último despliegue correcto). Guárdala en un lugar privado. Ver `DESPLIEGUE_POSTGRES.md` §0. |
| B3 | 🧑 Encargado | Averigua si existe `backend/data/usuarios.json` en el servidor de Railway y descárgalo (pestaña del servicio → shell/volumen, si lo hay). Si el servicio no tiene volumen, probablemente **no existe** (se pierde en cada despliegue): anótalo y usa D3 = No. |
| B4 | 🤖 Claude Code | Implementa la Parte A (§3) en `feature/migracion-postgres`, con pruebas. Presenta el plan antes de implementar. |
| B5 | 🧑 Persona con acceso al Sheets | **Archivo → Descargar → Microsoft Excel (.xlsx)**. Guarda el archivo **fuera del repositorio** (por ejemplo `C:\tecnocel-migracion\ensayo.xlsx`). Contiene datos personales de clientes: no lo subas a Git ni lo compartas por chat. |
| B6 | 🧑 | Revisa en Google Sheets **Archivo → Configuración → Zona horaria**. Si no es `(GMT-06:00) Ciudad de México`, anota la zona para `--zona-horaria`. |
| B7 | 🤝 | Ensayo con datos reales en local: Claude Code crea `tecnocel_ensayo` (§3.9), aplica el esquema y ejecuta `npm run db:migrar-sheets -- --archivo C:\tecnocel-migracion\ensayo.xlsx --reporte C:\tecnocel-migracion\ [opciones]` primero sin `--aplicar` y después con `--aplicar`. Luego levanta la API apuntando a esa base y verifica el panel. |
| B8 | 🧑 Dueño | Revisa el reporte del ensayo: filas con error, diferencias de stock y órdenes pendientes de aviso. Corrige en el **Google Sheets** lo que sea un error de captura (no en el `.xlsx`). Repite B5–B8 hasta que no haya errores fatales. |
| B9 | 🧑 Encargado | Crea PostgreSQL en Railway y activa sus copias de seguridad (`DESPLIEGUE_POSTGRES.md` §1). |
| B10 | 🧑 Encargado | Aplica el esquema en la base de Railway desde su computadora (`DESPLIEGUE_POSTGRES.md` §3). Debe decir "9 tablas creadas". |
| B11 | 🧑 Encargado | Decide dónde corre el bot nuevo (D2). Si es en Railway: crea el servicio con comando `npm run bot`, el volumen para `backend/auth_info/` y las variables; **no lo enciendas todavía**. |
| B12 | 🧑 Encargado | Desactiva las vistas previas de Vercel por PR o asegúrate de no usarlas: el frontend llama a la API de producción desde cualquier dominio que no sea `localhost`. |
| B13 | 🧑 Encargado | Revisa el PR, confirma que la CI pasa y márcalo como **listo para revisión** (todavía sin unir). |
| B14 | 🧑 Dueño | Avisa a los técnicos la ventana de mantenimiento: durante ella **no** se usa el panel, el escáner ni se registran equipos. Las cotizaciones de WhatsApp se atenderán a mano. |

---

## 5. Parte B — Día de la ventana de mantenimiento

Seguir **en orden**. Anotar la hora de cada paso. Si algo falla, ir a §6.

| Paso | Quién | Qué | Verificación |
|---|---|---|---|
| V1 | 🧑 Dueño | Inicio de la ventana. Nadie usa panel ni escáner. | — |
| V2 | 🧑 Encargado | **Detén el bot actual** (el de Sheets) donde esté corriendo. | El número de WhatsApp ya no responde al menú |
| V3 | 🧑 Persona con acceso | Descarga el `.xlsx` **final** (§4 B5) a `C:\tecnocel-migracion\final.xlsx`. A partir de aquí **nadie edita el Google Sheets**. Opcional: protege las hojas (Datos → Proteger hojas). | Archivo descargado con la hora actual |
| V4 | 🤝 | En una terminal **nueva y solo para esto**, con `DATABASE_URL` pública de Railway, `DATABASE_SSL=true` y `DATABASE_SSL_REJECT_UNAUTHORIZED=false` (como en `DESPLIEGUE_POSTGRES.md` §3), ejecuta la migración **sin** `--aplicar`. Puede hacerlo Claude Code si la persona le pega la ruta y define las variables en la terminal; la URL no se escribe en el chat. | `Base de destino:` es Railway; 0 errores fatales; conteos iguales al ensayo (más lo que se haya registrado desde entonces) |
| V5 | 🧑 Encargado | Repite el comando **con `--aplicar`**. | "COMMIT" y verificaciones correctas. Guarda el reporte junto al `.xlsx` |
| V6 | 🧑 Encargado | Cierra esa terminal. | — |
| V7 | 🧑 Encargado | En Railway, configura las variables del servicio de la API (`DESPLIEGUE_POSTGRES.md` §2). **No borres** las variables de Google: sirven para revertir. | Variables guardadas |
| V8 | 🧑 Encargado | Une el PR a `master`. Railway y Vercel despliegan. | En Railway el despliegue termina; `GET https://<api>/health` → `200` con `"db":"ok"` |
| V9 | 🧑 Dueño | Si **no** se migraron usuarios (D3 = No): regístrate de inmediato en `/admin/login.html` y verifica en SQL que eres el único admin (`DESPLIEGUE_POSTGRES.md` §4). Si se migraron: inicia sesión con tu contraseña de siempre. | Entras al panel |
| V10 | 🧑 Dueño | Abre el inventario y las órdenes. | Cantidades iguales a las del reporte |
| V11 | 🧑 Dueño | Escanea con el escáner el **QR impreso** de una pieza real con stock, y después súmale 1 en el panel para dejarla igual. | La encuentra y descuenta; el stock vuelve a su valor |
| V12 | 🧑 Encargado | Enciende el bot nuevo (D2). Si pide QR: en el teléfono del negocio, WhatsApp → Dispositivos vinculados → Vincular, y escanea. | El bot responde `hola` desde otro teléfono |
| V13 | 🧑 Dueño | Desde un teléfono personal: cotiza por WhatsApp, revisa que la orden aparezca, pásala a `listo` y espera 2 minutos. Después márcala como `entregado`. | Llega el folio; el aviso llega **una sola vez** |
| V14 | 🧑 Dueño | Desde ese mismo teléfono, opción `5`. | Muestra el estatus de la orden de prueba |
| V15 | 🤝 | Corre `analytics/analizar.py` contra producción (`DESPLIEGUE_POSTGRES.md` §6) y descarga el Excel desde el panel. | 3 pestañas con datos |
| V16 | 🧑 Encargado | Revisa los registros de la API y del bot en Railway. | Sin errores de conexión, SSL ni CORS |
| V17 | 🧑 Dueño | Recorre el resto de las pruebas de humo (`DESPLIEGUE_POSTGRES.md` §8). | Todas marcadas |
| V18 | 🧑 Dueño | Fin de la ventana: avisa al equipo. El Google Sheets queda como **archivo de solo lectura**; no se borra. | — |

**Criterio para revertir:** si V8–V14 no se pueden completar en 30 minutos, revertir (§6).

---

## 6. Revertir 🧑

Seguir `DESPLIEGUE_POSTGRES.md` §7. Puntos específicos de la fase 8:
- El Google Sheets no se modificó: la versión anterior vuelve a funcionar con él tal cual.
- **Lo registrado en PostgreSQL después de V8** (órdenes, movimientos) **no está en el
  Sheets**. Antes de revertir, exporta esas filas:
  ```sql
  SELECT * FROM ordenes_servicio WHERE fecha_cotizacion > '<hora de V8>';
  SELECT * FROM movimientos      WHERE fecha            > '<hora de V8>';
  ```
  y captúralas a mano en el Sheets.
- Para reintentar más tarde: vacía las tablas en Railway (`TRUNCATE movimientos,
  ordenes_servicio, inventario, sesiones, tokens_reset, usuarios CASCADE;`) **solo después
  de rescatar lo anterior**, y repite desde V1 con un `.xlsx` nuevo.

---

## 7. Fuera del alcance de la fase 8 (pendientes)

| Pendiente | Dónde |
|---|---|
| `landingParser.js` guarda `"* Nombre"` por las negritas del mensaje de la landing | `backend/src/bot/handlers/landingParser.js` |
| Frases como "ya no prende" cancelan la cotización del bot | `backend/src/bot/handlers/menu.handler.js` (`PALABRAS_CANCELAR`) |
| `WA_NUMBER = '521TUNUMERO'` en la landing | `frontend/js/services/whatsapp.js` |
| Programar `analizar.py` (hoy es manual) | GitHub Actions programado o un cron en Railway |
| `API_URL` escrito en 4 archivos HTML | Un `frontend/js/config.js` común |
| Pruebas automatizadas de la API en la CI | `.github/workflows/deploy.yml` |

---

## 8. Prompt para iniciar la Parte A en Claude Code

```
Lee CLAUDE.md y docs/FASE8_MIGRACION_Y_DESPLIEGUE.md completo. Vamos con la Parte A
(sección 3): el script de migración desde un .xlsx de Google Sheets. No hagas commits ni
push hasta que yo lo pida.

Usa solo datos sintéticos en las pruebas y una base aparte (tecnocel_ensayo), nunca la de
desarrollo ni producción. Las APIs de prueba solo en 127.0.0.1; al final muéstrame con
netstat que no quedó ningún proceso tuyo escuchando y borra tecnocel_ensayo.

Antes de implementar, muéstrame el plan e indícame cualquier punto de la especificación
que te parezca ambiguo o incorrecto después de revisar el código real (por ejemplo, cómo
exceljs devuelve las fechas de una descarga de Google Sheets).
```

Cuando la Parte A esté lista, el ensayo con datos reales (§4 B7) se pide así:

```
Tengo la descarga real en C:\tecnocel-migracion\ensayo.xlsx. Crea tecnocel_ensayo, aplica
el esquema y ejecuta la migración primero como ensayo y luego con --aplicar, con
--reporte C:\tecnocel-migracion\ y las opciones [--limpiar-asteriscos] [--usuarios …].
No muestres en la conversación nombres, teléfonos ni problemas de clientes: solo conteos,
números de fila y tipos de error. Luego levanta la API contra esa base en 127.0.0.1 y
comprueba el inventario, una búsqueda de pieza por ID y una de órdenes por teléfono.
```
