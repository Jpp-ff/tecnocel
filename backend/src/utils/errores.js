/**
 * errores.js — Responsabilidad ÚNICA: distinguir los errores esperados del negocio.
 * El mensaje de un ErrorDeNegocio se puede mostrar al usuario; cualquier otro
 * error (base de datos, fallo interno) no debe llegar a la respuesta.
 */
class ErrorDeNegocio extends Error {}

module.exports = { ErrorDeNegocio };
