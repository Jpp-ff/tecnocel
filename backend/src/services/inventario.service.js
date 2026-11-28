/**
 * inventario.service.js — Responsabilidad ÚNICA: lógica de negocio del
 * inventario de pantallas. No sabe nada de HTTP (eso es del controlador)
 * ni de cómo se guardan los datos (eso es de los repositorios).
 */
const { withTransaction } = require('../config/db');
const inventarioRepo = require('../repositories/inventario.repository');
const movimientosRepo = require('../repositories/movimientos.repository');
const { siguienteMs } = require('../utils/ids');

const LIMITE_MOVIMIENTOS = 80;
const MAX_ENTERO = 2147483647;   // límite de INTEGER en PostgreSQL
const MAX_PRECIO = 99999999.99;  // límite de NUMERIC(10,2)

function _error(mensaje, status) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}
const _noEncontrada = () => _error('Referencia no encontrada en el inventario.', 404);

function _numero(valor) {
  if (typeof valor === 'number') return valor;
  if (typeof valor === 'string' && valor.trim() !== '') return Number(valor);
  return NaN;
}
function _validarEntero(valor, campo) {
  const n = _numero(valor);
  if (!Number.isInteger(n) || Math.abs(n) > MAX_ENTERO) {
    throw _error(`El campo "${campo}" debe ser un número entero.`, 400);
  }
  return n;
}
function _validarPrecio(valor) {
  const n = _numero(valor);
  if (!Number.isFinite(n) || Math.abs(n) > MAX_PRECIO) {
    throw _error('El campo "precio" debe ser un número válido.', 400);
  }
  return n;
}

class InventarioService {
  async listar() {
    return inventarioRepo.listar();
  }

  async agregar(datos) {
    const stock = _validarEntero(datos.stock || 0, 'stock');
    if (stock < 0) throw _error('El stock no puede ser negativo.', 400);

    const ms = siguienteMs();
    return inventarioRepo.crear({
      id: 'TC-' + ms,
      marca: datos.marca ?? '',
      calidad: datos.calidad ?? '',
      modelo: datos.modelo ?? '',
      precio: _validarPrecio(datos.precio || 0),
      stock,
      stock_minimo: _validarEntero(datos.stockMinimo || datos.stock_minimo || 3, 'stock_minimo'),
      fecha_alta: new Date(ms).toISOString(),
    });
  }

  /** El stock no se edita aquí: solo cambia con ajustarStock, para que quede registrado. */
  async actualizar(id, datos) {
    const { marca, calidad, modelo } = datos;
    let { precio, stock_minimo } = datos;
    // null o ausente = no cambiar; '' en un campo numérico toma su valor por defecto
    if (precio != null) precio = _validarPrecio(precio === '' ? 0 : precio);
    if (stock_minimo != null) stock_minimo = _validarEntero(stock_minimo === '' ? 3 : stock_minimo, 'stock_minimo');

    const actualizada = await inventarioRepo.actualizar(id, { marca, calidad, modelo, precio, stock_minimo });
    if (!actualizada) throw _noEncontrada();
    return { id, actualizado: true };
  }

  async eliminar(id) {
    const eliminada = await inventarioRepo.eliminar(id);
    if (!eliminada) throw _noEncontrada();
    return { id, eliminado: true };
  }

  /** El cambio de stock y su movimiento se guardan juntos o no se guarda ninguno. */
  async ajustarStock(id, cantidad, motivo) {
    const delta = _validarEntero(cantidad, 'cantidad');

    return withTransaction(async cliente => {
      const pieza = await inventarioRepo.ajustarStock(id, delta, cliente);
      if (!pieza) {
        if (!(await inventarioRepo.existe(id, cliente))) throw _noEncontrada();
        throw _error('No hay suficiente stock disponible para esta operación.', 400);
      }

      // La fecha se toma después del UPDATE (no now(), que es el inicio de la transacción)
      const ms = siguienteMs();
      await movimientosRepo.crear({
        id_movimiento: 'MOV-' + ms,
        id_pieza: pieza.id,
        marca: pieza.marca,
        modelo: pieza.modelo,
        tipo: delta < 0 ? 'salida' : 'entrada',
        cantidad: delta,
        stock_resultante: pieza.stock,
        fecha: new Date(ms).toISOString(),
        motivo: motivo || (delta < 0 ? 'reparacion' : 'reabastecimiento'),
      }, cliente);

      return { id: pieza.id, modelo: pieza.modelo, stock: pieza.stock };
    });
  }

  /** Descuenta 1 unidad — usado por el escáner PWA al leer un código QR. */
  async descontarStock(id, motivo) {
    return this.ajustarStock(id, -1, motivo || 'reparacion');
  }

  async listarMovimientos() {
    return movimientosRepo.listarRecientes(LIMITE_MOVIMIENTOS); // los más recientes primero
  }
}

module.exports = new InventarioService();
