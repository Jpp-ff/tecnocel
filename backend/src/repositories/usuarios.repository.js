/**
 * usuarios.repository.js — Responsabilidad ÚNICA: acceso a datos de usuarios
 * y de sus tokens de recuperación de contraseña (PostgreSQL).
 *
 * Devuelve los usuarios como { id, nombre, email, passwordHash, rol, estado,
 * fechaRegistro }. De los tokens solo se guarda su hash SHA-256.
 */
const { query, withTransaction } = require('../config/db');
const { hashToken } = require('../utils/hash');

const COLUMNAS = `id, nombre, email, password_hash AS "passwordHash",
  rol, estado, fecha_registro AS "fechaRegistro"`;

function _aUsuario(fila) {
  return fila ? { ...fila, fechaRegistro: fila.fechaRegistro.toISOString() } : null;
}

class UsuariosRepository {
  async obtenerTodos() {
    const { rows } = await query(`SELECT ${COLUMNAS} FROM usuarios ORDER BY fecha_registro, id`);
    return rows.map(_aUsuario);
  }

  async buscarPorEmail(email) {
    const { rows } = await query(`SELECT ${COLUMNAS} FROM usuarios WHERE lower(email) = lower($1)`, [email]);
    return _aUsuario(rows[0]);
  }

  async buscarPorId(id) {
    const { rows } = await query(`SELECT ${COLUMNAS} FROM usuarios WHERE id = $1`, [id]);
    return _aUsuario(rows[0]);
  }

  /**
   * Inserta el usuario y le asigna rol y estado: el primero del sistema queda
   * admin/aprobado y los demás tecnico/pendiente. El candado pone en fila los
   * registros simultáneos, para que nunca haya dos "primeros".
   * (Un INSERT con NOT EXISTS no basta: ambos verían la tabla vacía.)
   */
  async crear(usuario) {
    return withTransaction(async cliente => {
      await cliente.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['tecnocel:registro']);
      const { rows: [{ hayUsuarios }] } = await cliente.query(
        'SELECT EXISTS (SELECT 1 FROM usuarios) AS "hayUsuarios"');
      const { rows } = await cliente.query(
        `INSERT INTO usuarios (id, nombre, email, password_hash, fecha_registro, rol, estado)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${COLUMNAS}`,
        [usuario.id, usuario.nombre, usuario.email, usuario.passwordHash, usuario.fechaRegistro,
          hayUsuarios ? 'tecnico' : 'admin', hayUsuarios ? 'pendiente' : 'aprobado']);
      return _aUsuario(rows[0]);
    });
  }

  /** Si el usuario deja de estar aprobado, sus sesiones se cierran en la misma transacción. */
  async actualizarEstado(id, nuevoEstado) {
    return withTransaction(async cliente => {
      const { rows } = await cliente.query(
        `UPDATE usuarios SET estado = $2 WHERE id = $1 RETURNING ${COLUMNAS}`, [id, nuevoEstado]);
      if (rows[0] && nuevoEstado !== 'aprobado') {
        await cliente.query('DELETE FROM sesiones WHERE usuario_id = $1', [id]);
      }
      return _aUsuario(rows[0]);
    });
  }

  async actualizarPassword(email, nuevoHash) {
    const { rowCount } = await query(
      'UPDATE usuarios SET password_hash = $2 WHERE lower(email) = lower($1)', [email, nuevoHash]);
    return rowCount > 0;
  }

  // ── Tokens de recuperación de contraseña ──────────────────────
  // `expira` se maneja en milisegundos (como Date.now()).
  async guardarTokenReset(email, token, expira) {
    await query(
      `INSERT INTO tokens_reset (token_hash, email, expira) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET token_hash = EXCLUDED.token_hash, expira = EXCLUDED.expira`,
      [hashToken(token), email, new Date(expira)]);
  }

  async buscarToken(token) {
    if (typeof token !== 'string') return null;
    const { rows } = await query(
      'SELECT email, expira FROM tokens_reset WHERE token_hash = $1', [hashToken(token)]);
    return rows[0] ? { email: rows[0].email, token, expira: rows[0].expira.getTime() } : null;
  }

  async eliminarToken(token) {
    await query('DELETE FROM tokens_reset WHERE token_hash = $1', [hashToken(token)]);
  }

  /**
   * Todo o nada: consume el token, cambia la contraseña y cierra las sesiones.
   * Borrar primero el token garantiza que solo se pueda usar una vez, aunque
   * lleguen dos peticiones a la vez. Devuelve false si ya no era válido.
   */
  async restablecerPassword(token, nuevoHash) {
    return withTransaction(async cliente => {
      const consumido = await cliente.query(
        'DELETE FROM tokens_reset WHERE token_hash = $1 AND expira >= $2 RETURNING email',
        [hashToken(token), new Date()]);
      if (!consumido.rows[0]) return false;

      const { rows } = await cliente.query(
        'UPDATE usuarios SET password_hash = $2 WHERE lower(email) = lower($1) RETURNING id',
        [consumido.rows[0].email, nuevoHash]);
      if (!rows[0]) return false;

      await cliente.query('DELETE FROM sesiones WHERE usuario_id = $1', [rows[0].id]);
      return true;
    });
  }
}

module.exports = new UsuariosRepository();
