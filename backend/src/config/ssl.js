/**
 * ssl.js — Responsabilidad ÚNICA: decidir cómo conectar a PostgreSQL con SSL.
 *
 *   DATABASE_SSL=true                      activa SSL (bases administradas).
 *   DATABASE_SSL_REJECT_UNAUTHORIZED=false no verifica el certificado (solo para
 *                                          certificados autofirmados).
 *
 * Sin DATABASE_SSL=true, la conexión queda como indique DATABASE_URL.
 */
function opcionesConexion(env = process.env) {
  const es = (nombre, valor) => (env[nombre] || '').trim().toLowerCase() === valor;
  if (!es('DATABASE_SSL', 'true')) return { connectionString: env.DATABASE_URL };

  // pg da prioridad a "sslmode" de la URL sobre la opción ssl: se quita para que
  // manden las variables.
  const url = new URL(env.DATABASE_URL);
  url.searchParams.delete('sslmode');
  url.searchParams.delete('ssl');

  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: !es('DATABASE_SSL_REJECT_UNAUTHORIZED', 'false') },
  };
}

module.exports = { opcionesConexion };
