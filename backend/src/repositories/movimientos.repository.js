/**
 * movimientos.repository.js — Responsabilidad ÚNICA: acceso a datos de la
 * tabla "movimientos" en PostgreSQL. No contiene lógica de negocio.
 */
const db = require('../config/db');

class MovimientosRepository {
  /** `cliente` permite registrar el movimiento dentro de la misma transacción que el ajuste. */
  async crear(m, cliente = db) {
    await cliente.query(
      `INSERT INTO movimientos
         (id_movimiento, id_pieza, marca, modelo, tipo, cantidad, stock_resultante, fecha, motivo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [m.id_movimiento, m.id_pieza, m.marca, m.modelo, m.tipo,
       m.cantidad, m.stock_resultante, m.fecha, m.motivo],
    );
  }

  /** Los más recientes primero. id_pieza es '' si la pieza ya se eliminó. */
  async listarRecientes(limite) {
    const { rows } = await db.query(
      `SELECT id_movimiento, COALESCE(id_pieza, '') AS id_pieza, marca, modelo, tipo,
              cantidad, stock_resultante, fecha, motivo
       FROM movimientos
       ORDER BY fecha DESC, id_movimiento DESC
       LIMIT $1`,
      [limite],
    );
    return rows;
  }
}

module.exports = new MovimientosRepository();
