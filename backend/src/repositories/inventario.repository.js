/**
 * inventario.repository.js — Responsabilidad ÚNICA: acceso a datos de la
 * tabla "inventario" en PostgreSQL. No contiene lógica de negocio.
 *
 * Las funciones que aceptan `cliente` pueden participar en una transacción;
 * si no se les pasa, consultan directo contra el pool.
 */
const db = require('../config/db');

const COLUMNAS = 'id, marca, calidad, modelo, precio, stock, stock_minimo, fecha_alta';

class InventarioRepository {
  async listar() {
    const { rows } = await db.query(`SELECT ${COLUMNAS} FROM inventario ORDER BY fecha_alta, id`);
    return rows;
  }

  async crear(pieza) {
    const { rows } = await db.query(
      `INSERT INTO inventario (${COLUMNAS})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${COLUMNAS}`,
      [pieza.id, pieza.marca, pieza.calidad, pieza.modelo,
       pieza.precio, pieza.stock, pieza.stock_minimo, pieza.fecha_alta],
    );
    return rows[0];
  }

  /** Los campos null o undefined conservan su valor actual. Devuelve null si el id no existe. */
  async actualizar(id, { marca, calidad, modelo, precio, stock_minimo }) {
    const { rows } = await db.query(
      `UPDATE inventario SET
         marca        = COALESCE($2, marca),
         calidad      = COALESCE($3, calidad),
         modelo       = COALESCE($4, modelo),
         precio       = COALESCE($5, precio),
         stock_minimo = COALESCE($6, stock_minimo)
       WHERE id = $1
       RETURNING ${COLUMNAS}`,
      [id, marca, calidad, modelo, precio, stock_minimo],
    );
    return rows[0] || null;
  }

  /** Devuelve false si el id no existe. */
  async eliminar(id) {
    const { rowCount } = await db.query('DELETE FROM inventario WHERE id = $1 RETURNING id', [id]);
    return rowCount > 0;
  }

  /**
   * Suma `cantidad` (negativa para descontar) en una sola sentencia atómica.
   * Devuelve null si la pieza no existe O si el stock quedaría negativo.
   */
  async ajustarStock(id, cantidad, cliente = db) {
    const { rows } = await cliente.query(
      `UPDATE inventario SET stock = stock + $1
       WHERE id = $2 AND stock + $1 >= 0
       RETURNING ${COLUMNAS}`,
      [cantidad, id],
    );
    return rows[0] || null;
  }

  async existe(id, cliente = db) {
    const { rowCount } = await cliente.query('SELECT 1 FROM inventario WHERE id = $1', [id]);
    return rowCount > 0;
  }
}

module.exports = new InventarioRepository();
