/**
 * hash.js — Responsabilidad ÚNICA: calcular la huella SHA-256 de los tokens.
 * En la base solo se guarda la huella: quien la lea no puede usarla como token.
 * (Sirve para tokens aleatorios largos; las contraseñas usan bcrypt.)
 */
const crypto = require('crypto');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = { hashToken };
