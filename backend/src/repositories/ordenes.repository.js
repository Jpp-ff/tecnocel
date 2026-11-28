/**
 * ordenes.repository.js — Responsabilidad ÚNICA: acceso a datos de la tabla
 * "ordenes_servicio" en PostgreSQL. No contiene lógica de negocio.
 *
 * Traduce los tipos de la base al formato que ya usan la API y el bot:
 * fechas como texto ISO ('' si no hay) y notificado como 'si' o ''.
 */
const db = require('../config/db');

const COLUMNAS = `id_orden, nombre_cliente, telefono, dispositivo, modelo_especifico, problema,
  estado, fecha_cotizacion, fecha_listo, fecha_entrega, notas_entrega, notificado`;

// Números ficticios de db/seeds/003_seed_ordenes.sql: el bot nunca debe escribirles,
// aunque desde el panel se avance una de esas órdenes a "listo".
const TELEFONOS_FICTICIOS = '5210000000%';

const _fecha = valor => (valor ? valor.toISOString() : '');

function _aOrden(fila) {
  return {
    ...fila,
    fecha_cotizacion: _fecha(fila.fecha_cotizacion),
    fecha_listo: _fecha(fila.fecha_listo),
    fecha_entrega: _fecha(fila.fecha_entrega),
    notificado: fila.notificado ? 'si' : '',
  };
}
const _unaONull = filas => (filas[0] ? _aOrden(filas[0]) : null);

class OrdenesRepository {
  /** Una orden nueva no tiene fechas de listo o entrega, ni notas, ni aviso. */
  async crear(o) {
    const { rows } = await db.query(
      `INSERT INTO ordenes_servicio
         (id_orden, nombre_cliente, telefono, dispositivo, modelo_especifico, problema, estado, fecha_cotizacion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${COLUMNAS}`,
      [o.id_orden, o.nombre_cliente, o.telefono, o.dispositivo,
       o.modelo_especifico, o.problema, o.estado, o.fecha_cotizacion],
    );
    return _aOrden(rows[0]);
  }

  /** De la más antigua a la más reciente. */
  async listar() {
    const { rows } = await db.query(
      `SELECT ${COLUMNAS} FROM ordenes_servicio ORDER BY fecha_cotizacion, id_orden`,
    );
    return rows.map(_aOrden);
  }

  async buscarPorTelefono(telefono) {
    const { rows } = await db.query(
      `SELECT ${COLUMNAS} FROM ordenes_servicio
       WHERE telefono = $1
       ORDER BY fecha_cotizacion DESC, id_orden DESC`,
      [telefono],
    );
    return rows.map(_aOrden);
  }

  /** Devuelve null si la orden no existe. */
  async obtenerEstado(idOrden) {
    const { rows } = await db.query('SELECT estado FROM ordenes_servicio WHERE id_orden = $1', [idOrden]);
    return rows[0] ? rows[0].estado : null;
  }

  /**
   * Cambio atómico: solo se aplica si la orden sigue en `estadoAnterior`.
   * Devuelve null si no se actualizó ninguna fila.
   */
  async cambiarEstado(idOrden, estadoAnterior, nuevoEstado, fecha, notas) {
    const { rows } = await db.query(
      `UPDATE ordenes_servicio SET
         estado        = $3::text,
         fecha_listo   = CASE WHEN $3::text = 'listo' THEN $4::timestamptz ELSE fecha_listo END,
         notificado    = CASE WHEN $3::text = 'listo' THEN FALSE ELSE notificado END,
         fecha_entrega = CASE WHEN $3::text = 'entregado' THEN $4::timestamptz ELSE fecha_entrega END,
         notas_entrega = CASE WHEN $3::text = 'entregado' THEN COALESCE($5::text, notas_entrega) ELSE notas_entrega END
       WHERE id_orden = $1 AND estado = $2
       RETURNING ${COLUMNAS}`,
      [idOrden, estadoAnterior, nuevoEstado, fecha, notas],
    );
    return _unaONull(rows);
  }

  async listarPendientesDeNotificar() {
    const { rows } = await db.query(
      `SELECT ${COLUMNAS} FROM ordenes_servicio
       WHERE estado = 'listo' AND NOT notificado AND telefono NOT LIKE $1
       ORDER BY fecha_listo, id_orden`,
      [TELEFONOS_FICTICIOS],
    );
    return rows.map(_aOrden);
  }

  /** Marca la orden solo si nadie lo hizo antes. Devuelve null si no se pudo reclamar. */
  async reclamarNotificacion(idOrden) {
    const { rows } = await db.query(
      `UPDATE ordenes_servicio SET notificado = TRUE
       WHERE id_orden = $1 AND NOT notificado AND estado = 'listo' AND telefono NOT LIKE $2
       RETURNING ${COLUMNAS}`,
      [idOrden, TELEFONOS_FICTICIOS],
    );
    return _unaONull(rows);
  }

  async cambiarNotificado(idOrden, notificado) {
    await db.query('UPDATE ordenes_servicio SET notificado = $2 WHERE id_orden = $1', [idOrden, notificado]);
  }
}

module.exports = new OrdenesRepository();
