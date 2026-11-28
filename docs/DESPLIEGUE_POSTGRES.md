# Despliegue con PostgreSQL

> ## ⚠️ No unir a `master` todavía
> Unir a `master` **despliega automáticamente**. Esta versión ya no usa Google Sheets:
> - sin PostgreSQL y sin `DATABASE_URL`, **la API no arranca**;
> - con una base nueva, el panel aparece **sin inventario, órdenes ni usuarios**;
> - los **QR impresos** apuntan a IDs de piezas que no existirán, así que el escáner no
>   las encontrará, y los **folios** que ya tienen los clientes no aparecerán.
>
> Los datos reales **no se migran en esta rama**. Lo recomendable es no unirla hasta
> terminar la **fase 8** (script de migración) y ensayarla.

Esta guía no se ha ejecutado contra Railway ni Vercel. El repositorio no contiene su
configuración (directorio raíz, comando de arranque, servicios ni dominios): **revísala en
cada panel antes de empezar** y anota los valores actuales.

## 0. Antes de tocar nada
1. En Railway, anota el despliegue activo, el directorio raíz, el comando de arranque y las
   variables actuales. Guarda una copia en un lugar privado.
2. Haz una copia del Google Sheets y de `usuarios.json` del servidor, si existe. Contienen
   datos personales: no los subas a Git.
3. **No borres** las variables ni las credenciales de Google hasta dar por estable la nueva
   versión: la versión anterior las necesita para revertir.
4. En Railway, revisa la opción **Wait for CI** (Settings del servicio). Sin ella, el
   despliegue no espera al lint de GitHub.
5. Si Vercel tiene vistas previas por Pull Request, ten presente que el frontend usa la API
   de **producción** en cualquier dominio que no sea localhost: probar una vista previa
   puede **modificar datos reales**.

## 1. Crear PostgreSQL en Railway
En el proyecto del backend: **New → Database → PostgreSQL**. Usa la versión 16 o superior
(en local se usa la 16). Configura sus **copias de seguridad** en el servicio de la base.

## 2. Variables del servicio de la API
| Variable | Valor |
|---|---|
| `DATABASE_URL` | Referencia a la base por la red privada, por ejemplo `${{Postgres.DATABASE_URL}}` (el nombre depende del servicio) |
| `DATABASE_SSL` | `true` (ver la nota de SSL) |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | `false` (ver la nota de SSL) |
| `SECRET_KEY` | Valor aleatorio nuevo, distinto del de local |
| `FRONTEND_URL` | La URL **real** de Vercel, copiada de su panel (con `https://`). Varios dominios, separados por comas |
| `FRONTEND_RESET_URL` | La misma URL + `/admin/restablecer.html` (comprueba la ruta publicada) |
| `EMAIL_USER` | Cuenta de Gmail que envía los correos |
| `EMAIL_APP_PASSWORD` | Contraseña de aplicación de esa cuenta (no la contraseña normal). Sin ella, la recuperación falla |
| `NODE_ENV` | `production` |
| `OWNER_WHATSAPP_NUMBER` | Número del dueño, `521XXXXXXXXXX` (lo usa el bot) |

`PORT` lo asigna Railway. Comprueba también que la dirección de la API escrita en
`frontend/admin/*.html` y `frontend/scanner/index.html` siga siendo la del servicio.

### Nota sobre SSL
Según reportes en el [foro de Railway](https://station.railway.com/questions/postgre-sql-ssl-connection-self-signed-33f0d3b6),
su PostgreSQL usa un certificado **autofirmado**, y con verificación la conexión se rechaza.
No encontré documentación oficial que explique cómo verificarlo
([consulta relacionada](https://station.railway.com/questions/postgres-ssl-supported-verify-full-setu-51093c64)),
y no se ha probado contra Railway.

Con `DATABASE_SSL_REJECT_UNAUTHORIZED=false` la conexión va **cifrada, pero no se
comprueba la identidad del servidor**, así que no protege de un intermediario. Por eso:
- la API y el bot deben usar la **red privada** (`*.railway.internal`);
- la conexión pública se usa solo para tareas puntuales desde una red de confianza;
- si consigues el certificado de la autoridad, deja la verificación activa
  (`NODE_EXTRA_CA_CERTS` en Node, `PGSSLROOTCERT` en Python).

Si por la red privada la base responde que no admite SSL, quita `DATABASE_SSL` en ese
servicio y confirma en la documentación de Railway cómo protege ese tráfico.

## 3. Aplicar el esquema
Se hace **una vez, desde tu computadora**, con el repositorio completo: el script lee
`db/schema/`, que está fuera de `backend/` (si Railway solo despliega `backend/`, allí no
existe). Solo crea las tablas; **nunca** carga `db/seeds/`. Si alguna tabla ya existe,
termina con error sin modificar nada.

Abre una terminal **nueva y solo para esto**. En PowerShell 7:
```powershell
cd backend
npm ci
# URL pública (DATABASE_PUBLIC_URL). Así no queda guardada en el historial de comandos.
$env:DATABASE_URL = Read-Host -MaskInput 'DATABASE_PUBLIC_URL'
$env:DATABASE_SSL = 'true'
$env:DATABASE_SSL_REJECT_UNAUTHORIZED = 'false'
npm run db:schema
```
Comprueba la línea **`Base de destino:`**: debe ser la de Railway, no `localhost`. Al
terminar debe decir que creó **9 tablas**. Después **cierra esa terminal**: mientras siga
abierta, cualquier comando (`npm run dev`, el bot o el análisis) usaría producción.

**No ejecutes nunca los archivos de `db/seeds/` ni `docker compose` contra producción.**

## 4. El primer usuario es administrador
**Cualquiera** que se registre primero queda como administrador aprobado, y el registro es
público. En cuanto la API responda:
1. Registra la cuenta del dueño **inmediatamente**, antes de compartir la dirección.
2. Compruébalo en la consola SQL de la base:
   ```sql
   SELECT email, rol, estado, fecha_registro FROM usuarios ORDER BY fecha_registro;
   ```
   Debe haber un solo `admin`: la cuenta del dueño.
3. Si el administrador es otra persona, no uses el sistema: con la base aún sin datos,
   ejecuta `DELETE FROM usuarios;` (también cierra todas las sesiones) y vuelve al paso 1.

## 5. Datos de Google Sheets: pendiente (fase 8)
Esta rama **no migra** inventario, movimientos, órdenes ni usuarios. Falta una fase 8 con un
script de migración que, como mínimo:
- conserve los IDs de texto (`TC-…`, `MOV-…`, `ORD-…`), de los que dependen los QR y folios;
- marque como `notificado` las órdenes ya avisadas, para que el bot no repita mensajes;
- convierta fechas y números y reporte las filas que no pueda importar;
- se ensaye en local antes de ejecutarse en producción.

Las contraseñas de `usuarios.json` tampoco se migran: cada persona deberá registrarse, salvo
que la fase 8 lo incluya.

## 6. Dónde corren el bot y Python
**Bot de WhatsApp.** Es un proceso aparte de la API (`npm run bot`). El repositorio no
indica dónde se ejecuta hoy: **hay que decidirlo antes de desplegar**. Necesita:
- ejecutarse de forma permanente (otro servicio de Railway con comando `npm run bot`, o un
  equipo siempre encendido);
- las mismas variables de base de datos, `SECRET_KEY` y `OWNER_WHATSAPP_NUMBER`;
- **almacenamiento persistente** para `backend/auth_info/` (en Railway, un volumen); sin él
  habrá que escanear el QR tras cada despliegue. Esa carpeta da acceso a la cuenta de
  WhatsApp;
- **una sola instancia** activa. Detén el bot anterior antes de encender el nuevo.

Si el bot anterior sigue encendido con la versión de Sheets, sus cotizaciones no
aparecerán en el panel nuevo. Al arrancar, el bot nuevo envía los avisos de todas las
órdenes `listo` sin notificar.

**Análisis en Python.** No hay ninguna tarea programada en el repositorio. Por ahora se
ejecuta a mano desde una computadora, en una terminal nueva con las mismas tres variables
del paso 3:
```powershell
.\.venv\Scripts\python.exe analytics\analizar.py
```
Reemplaza las tablas `predicciones_*` de producción. La consola y el Excel incluyen nombres
de clientes. Programarlo queda pendiente.

## 7. Cómo revertir
1. **Backend:** en Railway, pestaña **Deployments**, elige el último despliegue correcto y
   usa [**Rollback**](https://docs.railway.com/guides/roll-back-bad-deploy). Solo está
   disponible dentro de la retención de tu plan. Comprueba que las variables de Google estén.
2. **Frontend:** en Vercel, vuelve a poner en producción el despliegue anterior.
3. **Bot:** deténlo y vuelve a ejecutar la versión anterior.
4. **Git:** revierte la unión en `master` con un Pull Request (`git revert`); si no, el
   siguiente push volvería a desplegar la versión nueva.
5. **No borres la base de PostgreSQL.** Lo registrado en ella después del despliegue **no
   está en Sheets**: hay que pasarlo a mano o conservarlo para el siguiente intento.

## 8. Pruebas de humo después del despliegue
Usa una pieza, una cuenta y un número **de prueba**, y bórralos o anótalos al terminar.

- [ ] `GET /health` responde 200 con `"db":"ok"`.
- [ ] El registro del dueño queda como administrador y es el único (paso 4).
- [ ] Inicio y cierre de sesión desde la URL real de Vercel, sin errores de CORS.
- [ ] Un segundo usuario queda pendiente; se aprueba, entra; se deniega y pierde la sesión.
- [ ] La sesión sigue activa después de reiniciar la API.
- [ ] La recuperación de contraseña **envía el correo**, el enlace abre la URL real y
      funciona una sola vez. En los registros no aparece el enlace.
- [ ] Sin sesión, `/api/inventario`, `/api/ordenes` y `/api/analisis/descargar` responden 401.
- [ ] Crear una pieza, ajustar su stock y ver el movimiento; no permite stock negativo.
- [ ] Escanear con el celular el QR de la pieza de prueba descuenta una unidad.
- [ ] Cotización por WhatsApp: llega el folio y la orden aparece en el panel.
- [ ] Al pasarla a `listo`, el aviso llega **una sola vez** (espera 2 minutos).
- [ ] `analizar.py` termina sin errores y el Excel descarga con sus 3 pestañas (con pocos
      datos, algunas dirán que aún no hay datos).
- [ ] Revisa los registros de la API y del bot: sin errores de conexión ni de SSL.
- [ ] Hay una copia de seguridad de la base y sabes cómo restaurarla.

## Referencias
- [Autodespliegues de GitHub y Wait for CI](https://docs.railway.com/deployments/github-autodeploys)
- [Revertir un despliegue](https://docs.railway.com/guides/roll-back-bad-deploy)
- [PostgreSQL en Railway](https://docs.railway.com/databases/postgresql)
