/**
 * sesiones.repository.js — Responsabilidad ÚNICA: gestionar tokens de sesión activos.
 * Se guardan en PostgreSQL (tabla sesiones), así sobreviven a un reinicio del
 * servidor. Solo se almacena el hash SHA-256 de cada token.
 *
 * Las sesiones expiran solas después de un tiempo, para que un token robado
 * (por ejemplo, si alguien deja su celular desbloqueado y otra persona copia
 * el token desde las herramientas del navegador) no sirva para siempre.
 */
const { query } = require('../config/db');
const { hashToken } = require('../utils/hash');

const DURACION_SESION = '7 days';

class SesionesRepository {
  /**
   * Crea la sesión solo si el usuario sigue aprobado y con la misma contraseña
   * que se acaba de comprobar: un login que se cruce con un restablecimiento o
   * una denegación no deja una sesión viva. FOR SHARE espera a que esos cambios
   * terminen. Devuelve true si se creó.
   */
  async crear(token, datos) {
    const { rowCount } = await query(
      `INSERT INTO sesiones (token_hash, usuario_id)
       SELECT $1, id FROM usuarios
        WHERE id = $2 AND password_hash = $3 AND estado = 'aprobado'
          FOR SHARE`,
      [hashToken(token), datos.id, datos.passwordHash]);
    return rowCount === 1;
  }

  /** Devuelve { email, nombre, id, rol, creada } con los datos actuales del usuario, o null. */
  async obtener(token) {
    const huella = hashToken(token);
    const { rows } = await query(
      `SELECT u.email, u.nombre, u.id, u.rol, u.estado, s.creada,
              s.creada < now() - $2::interval AS vencida
         FROM sesiones s
         JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1`,
      [huella, DURACION_SESION]);
    const fila = rows[0];
    if (!fila) return null;

    if (fila.vencida) {
      await query('DELETE FROM sesiones WHERE token_hash = $1', [huella]); // se limpia sola
      return null;
    }
    if (fila.estado !== 'aprobado') return null;

    const { email, nombre, id, rol, creada } = fila;
    return { email, nombre, id, rol, creada: creada.getTime() };
  }

  async eliminar(token) {
    await query('DELETE FROM sesiones WHERE token_hash = $1', [hashToken(token)]);
  }

  async limpiarVencidas() {
    await query('DELETE FROM sesiones WHERE creada < now() - $1::interval', [DURACION_SESION]);
  }
}

module.exports = new SesionesRepository();
