/**
 * env.js — Responsabilidad ÚNICA: centralizar y validar variables de entorno
 * Si falta alguna variable crítica, el servidor no arranca
 */
const path = require('path');
// Ruta fija a backend/.env: la API y el bot lo cargan sin importar desde dónde se ejecuten
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const REQUIRED = ['DATABASE_URL', 'SECRET_KEY'];

REQUIRED.forEach(key => {
  if (!process.env[key]) {
    console.error(`❌ Variable de entorno faltante: ${key}`);
    process.exit(1);
  }
});

// Temporal (hasta la fase 7): lo que aún no se migra sigue usando Sheets.
// Las credenciales de Google las valida config/sheets.js al usarlas.
if (!process.env.SHEETS_ID) {
  console.warn('⚠️  SHEETS_ID no configurada: fallarán las funciones que todavía usan Google Sheets.');
}

module.exports = {
  port:        process.env.PORT || 3000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5500',
  databaseUrl: process.env.DATABASE_URL,
  sheetsId:    process.env.SHEETS_ID,
  secretKey:   process.env.SECRET_KEY,
  adminHash:   process.env.ADMIN_PASSWORD_HASH,
};
