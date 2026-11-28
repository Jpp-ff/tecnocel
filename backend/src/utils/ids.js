/**
 * ids.js — Responsabilidad ÚNICA: generar la parte numérica de los IDs
 * (TC-, MOV-, ORD-).
 */

// Epoch en ms que nunca se repite dentro de este proceso: dos operaciones en el
// mismo milisegundo no deben generar el mismo ID (es llave primaria).
// No coordina procesos distintos (la API y el bot).
let ultimoMs = 0;
function siguienteMs() {
  ultimoMs = Math.max(Date.now(), ultimoMs + 1);
  return ultimoMs;
}

module.exports = { siguienteMs };
