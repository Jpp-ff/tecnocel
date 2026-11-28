/**
 * ordenes.service.js — Responsabilidad ÚNICA: lógica de negocio de las
 * órdenes de servicio (cotizaciones). No sabe nada de WhatsApp ni de HTTP
 * — el bot y los controladores del panel consumen este servicio por igual.
 */
const ordenesRepo = require('../repositories/ordenes.repository');
const { siguienteMs } = require('../utils/ids');

const TRANSICIONES_VALIDAS = {
  pendiente: ['en_reparacion'],
  en_reparacion: ['listo'],
  listo: ['entregado'],
  entregado: [],
};

function _error(mensaje, status) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

const _esIdRepetido = err => err.code === '23505' && err.constraint === 'ordenes_servicio_pkey';

class OrdenesService {
  async crear({ nombreCliente, telefono, dispositivo, modeloEspecifico, problema }) {
    const guardar = () => {
      const ms = siguienteMs();
      return ordenesRepo.crear({
        id_orden: 'ORD-' + ms,
        nombre_cliente: nombreCliente,
        telefono,
        dispositivo,
        modelo_especifico: modeloEspecifico || '',
        problema,
        estado: 'pendiente',
        fecha_cotizacion: new Date(ms).toISOString(),
      });
    };

    try {
      return await guardar();
    } catch (err) {
      // El bot y la API son procesos distintos: podrían generar el mismo ID. Un solo reintento.
      if (!_esIdRepetido(err)) throw err;
      return await guardar();
    }
  }

  async listar() {
    return ordenesRepo.listar();
  }

  async cambiarEstado(idOrden, nuevoEstado, notas) {
    // Cada estado de destino tiene un único estado anterior permitido
    const estadoAnterior = Object.keys(TRANSICIONES_VALIDAS)
      .find(estado => TRANSICIONES_VALIDAS[estado].includes(nuevoEstado));

    if (estadoAnterior) {
      const orden = await ordenesRepo.cambiarEstado(
        idOrden, estadoAnterior, nuevoEstado, new Date().toISOString(), notas || null,
      );
      if (orden) return { id_orden: idOrden, estado: nuevoEstado };
    }

    const estadoActual = await ordenesRepo.obtenerEstado(idOrden);
    if (estadoActual === null) throw _error('Orden no encontrada.', 404);
    throw _error(`No se puede pasar de "${estadoActual}" a "${nuevoEstado}".`, 400);
  }

  /** Usado por la opción "Consultar estatus" del bot: busca las órdenes de ese cliente por su número. */
  async buscarPorTelefono(telefono) {
    return ordenesRepo.buscarPorTelefono(telefono);
  }

  /** Usado por el bot: órdenes que ya están "listo" pero aún no se avisó al cliente. */
  async listarPendientesDeNotificar() {
    return ordenesRepo.listarPendientesDeNotificar();
  }

  /** Usado por el bot antes de enviar: devuelve la orden, o null si otro ciclo ya la tomó. */
  async reclamarNotificacion(idOrden) {
    return ordenesRepo.reclamarNotificacion(idOrden);
  }

  /** Usado por el bot si el envío falla, para que se reintente. */
  async liberarNotificacion(idOrden) {
    await ordenesRepo.cambiarNotificado(idOrden, false);
  }

  async marcarComoNotificada(idOrden) {
    await ordenesRepo.cambiarNotificado(idOrden, true);
  }
}

module.exports = new OrdenesService();
