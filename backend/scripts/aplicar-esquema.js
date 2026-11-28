/**
 * aplicar-esquema.js — Responsabilidad ÚNICA: crear las tablas de db/schema/*.sql
 * en la base de DATABASE_URL (así se prepara la base de producción).
 *
 * Uso, desde backend/:  npm run db:schema
 *
 * Nunca aplica db/seeds/ (son datos de prueba) ni borra o modifica nada: si alguna
 * de las tablas ya existe, termina con error. Todo va en una sola transacción.
 *
 * Necesita el repositorio completo, porque lee db/schema/ desde la raíz.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
// Las variables definidas en la terminal tienen prioridad sobre backend/.env
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { opcionesConexion } = require('../src/config/ssl');

const CARPETA_ESQUEMA = path.join(__dirname, '../../db/schema');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Falta la variable DATABASE_URL.');

  const archivos = fs.readdirSync(CARPETA_ESQUEMA).filter(f => f.endsWith('.sql')).sort();
  const esquema = archivos.map(f => fs.readFileSync(path.join(CARPETA_ESQUEMA, f), 'utf8'));
  const tablas = esquema.flatMap(sql =>
    [...sql.matchAll(/^\s*CREATE TABLE\s+(?:IF NOT EXISTS\s+)?([a-z_0-9]+)/gim)].map(m => m[1]));
  if (tablas.length === 0) throw new Error(`No se encontraron tablas en ${CARPETA_ESQUEMA}.`);

  // Se muestra el destino (sin usuario ni contraseña) para no equivocarse de base.
  const destino = new URL(process.env.DATABASE_URL);
  console.log(`Base de destino: ${destino.hostname}:${destino.port || 5432}${destino.pathname}`);

  const cliente = new Client({ ...opcionesConexion(), connectionTimeoutMillis: 10000 });
  await cliente.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['tecnocel:esquema']);

    const { rows } = await cliente.query(
      'SELECT nombre FROM unnest($1::text[]) AS nombre WHERE to_regclass(nombre) IS NOT NULL', [tablas]);
    if (rows.length > 0) {
      throw new Error(`Ya existen estas tablas: ${rows.map(r => r.nombre).join(', ')}. No se modificó nada.`);
    }

    for (const sql of esquema) await cliente.query(sql);
    await cliente.query('COMMIT');
    console.log(`✅ Esquema aplicado (${archivos.join(', ')}): ${tablas.length} tablas creadas, sin datos.`);
  } catch (err) {
    await cliente.query('ROLLBACK').catch(() => {}); // se conserva el error original
    throw err;
  } finally {
    await cliente.end();
  }
}

main().catch(err => {
  console.error('❌ No se aplicó el esquema:', err.message || err.code);
  process.exitCode = 1;
});
