/**
 * db.js — Responsabilidad ÚNICA: exponer la conexión a PostgreSQL
 * (un solo Pool por proceso) y un helper para transacciones.
 * Solo los repositorios deben usar este módulo para leer o escribir datos.
 */
const { Pool, types } = require('pg');
require('./env'); // primero: carga backend/.env y valida
const { opcionesConexion } = require('./ssl');

// NUMERIC (OID 1700) llega como texto por defecto; lo queremos como número.
types.setTypeParser(1700, parseFloat);

const pool = new Pool({
  ...opcionesConexion(), // DATABASE_URL y, si se pide, SSL
  connectionTimeoutMillis: 5000, // si la BD no responde, fallar en vez de esperar sin fin
});

// Sin este manejador, un error en una conexión inactiva (ej. Postgres reiniciado) tumba el proceso.
pool.on('error', err => {
  console.error('❌ Error en conexión inactiva de PostgreSQL:', err.message);
});

/** Consulta suelta. Usar siempre parámetros ($1, $2), nunca concatenar valores. */
function query(texto, parametros) {
  return pool.query(texto, parametros);
}

/**
 * Ejecuta `trabajo(cliente)` dentro de BEGIN/COMMIT; si lanza un error, hace ROLLBACK.
 * Todas las consultas de la transacción deben usar el `cliente` recibido.
 */
async function withTransaction(trabajo) {
  const cliente = await pool.connect();
  let errorDeRollback;
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    try {
      await cliente.query('ROLLBACK');
    } catch (e) {
      errorDeRollback = e; // se conserva el error original
    }
    throw err;
  } finally {
    // Si falló el ROLLBACK, la conexión está dañada: se descarta del pool.
    cliente.release(errorDeRollback);
  }
}

module.exports = { pool, query, withTransaction };
