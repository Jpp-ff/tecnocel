/**
 * auth.service.js — Responsabilidad ÚNICA: lógica de negocio de autenticación.
 * Contiene registro, inicio de sesión, recuperación y restablecimiento de contraseña.
 * No sabe nada de HTTP (eso es trabajo del controlador) ni de dónde se guardan
 * los datos (eso es trabajo del repositorio).
 */
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const usuariosRepo = require('../repositories/usuarios.repository');
const sesionesRepo = require('../repositories/sesiones.repository');
const { enviarCorreoRecuperacion } = require('../config/mailer');
const { siguienteMs } = require('../utils/ids');
const { ErrorDeNegocio } = require('../utils/errores');

const RONDAS_BCRYPT = 12; // costo de encriptación recomendado para producción
const DURACION_TOKEN_RESET_MIN = 30;

// ── Protección básica contra fuerza bruta ─────────────────────────
// Registra intentos fallidos por correo en memoria; tras 5 intentos,
// bloquea temporalmente ese correo durante 10 minutos.
const intentosFallidos = new Map(); // email -> { conteo, bloqueadoHasta }
const MAX_INTENTOS = 5;
const BLOQUEO_MIN = 10;

function _verificarBloqueo(email) {
  const registro = intentosFallidos.get(email);
  if (registro && registro.bloqueadoHasta && Date.now() < registro.bloqueadoHasta) {
    const minutosRestantes = Math.ceil((registro.bloqueadoHasta - Date.now()) / 60000);
    throw new ErrorDeNegocio(`Demasiados intentos fallidos. Intenta de nuevo en ${minutosRestantes} minuto(s).`);
  }
}
function _registrarFallo(email) {
  const registro = intentosFallidos.get(email) || { conteo: 0 };
  registro.conteo++;
  if (registro.conteo >= MAX_INTENTOS) {
    registro.bloqueadoHasta = Date.now() + BLOQUEO_MIN * 60000;
    registro.conteo = 0;
  }
  intentosFallidos.set(email, registro);
}
function _limpiarFallos(email) {
  intentosFallidos.delete(email);
}

const _esTexto = valor => typeof valor === 'string' && valor !== '';

class AuthService {
  async registrar({ nombre, email, password }) {
    if (![nombre, email, password].every(_esTexto)) throw new ErrorDeNegocio('Nombre, correo y contraseña son requeridos.');
    if (password.length < 8) throw new ErrorDeNegocio('La contraseña debe tener al menos 8 caracteres.');
    if (await usuariosRepo.buscarPorEmail(email)) throw new ErrorDeNegocio('Ya existe una cuenta con ese correo.');

    const passwordHash = await bcrypt.hash(password, RONDAS_BCRYPT);
    // El primer usuario que se registra en todo el sistema queda como dueño/administrador,
    // aprobado automáticamente (alguien tiene que poder aprobar a los demás). Todos los
    // que se registren después quedan como técnicos, pendientes de aprobación del dueño.
    // El repositorio asigna rol y estado de forma atómica al guardar.
    let usuario;
    try {
      usuario = await usuariosRepo.crear({
        id: 'USR-' + siguienteMs(),
        nombre,
        email: email.toLowerCase(),
        passwordHash,
        fechaRegistro: new Date().toISOString(),
      });
    } catch (err) {
      // Dos registros simultáneos con el mismo correo: lo detiene el índice único.
      if (err.code === '23505' && err.constraint === 'uq_usuarios_email') {
        throw new ErrorDeNegocio('Ya existe una cuenta con ese correo.');
      }
      throw err;
    }

    return {
      id: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      estado: usuario.estado,
      mensaje: usuario.rol === 'admin'
        ? 'Cuenta de administrador creada correctamente.'
        : 'Cuenta creada. Un administrador debe aprobar tu acceso antes de que puedas iniciar sesión.',
    };
  }

  async iniciarSesion({ email, password }) {
    if (![email, password].every(_esTexto)) throw new ErrorDeNegocio('Correo y contraseña son requeridos.');
    _verificarBloqueo(email);

    const usuario = await usuariosRepo.buscarPorEmail(email);
    if (!usuario) { _registrarFallo(email); throw new ErrorDeNegocio('Correo o contraseña incorrectos.'); }

    const coincide = await bcrypt.compare(password, usuario.passwordHash);
    if (!coincide) { _registrarFallo(email); throw new ErrorDeNegocio('Correo o contraseña incorrectos.'); }

    if (usuario.estado === 'pendiente') {
      throw new ErrorDeNegocio('Tu cuenta está pendiente de aprobación por el administrador del taller.');
    }
    if (usuario.estado === 'denegado') {
      throw new ErrorDeNegocio('Tu acceso fue denegado. Habla con el administrador del taller si crees que es un error.');
    }

    _limpiarFallos(email);
    const token = crypto.randomBytes(32).toString('hex');
    await sesionesRepo.limpiarVencidas();
    const creada = await sesionesRepo.crear(token, { id: usuario.id, passwordHash: usuario.passwordHash });
    // false: la contraseña o el estado cambiaron mientras se comprobaban
    if (!creada) throw new ErrorDeNegocio('Correo o contraseña incorrectos.');
    return { token, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, id: usuario.id };
  }

  async cerrarSesion(token) {
    await sesionesRepo.eliminar(token);
  }

  async verificarSesion(token) {
    if (!token) return null;
    return await sesionesRepo.obtener(token);
  }

  async solicitarRecuperacion(email) {
    if (!_esTexto(email)) return;
    const usuario = await usuariosRepo.buscarPorEmail(email);
    // Por seguridad, no revelamos si el correo existe o no en la respuesta pública
    if (!usuario) return;

    const token = crypto.randomBytes(24).toString('hex');
    const expira = Date.now() + DURACION_TOKEN_RESET_MIN * 60000;
    await usuariosRepo.guardarTokenReset(usuario.email, token, expira);

    const enlace = `${process.env.FRONTEND_RESET_URL}?token=${token}`;
    await enviarCorreoRecuperacion(usuario.email, usuario.nombre, enlace);
  }

  async restablecerPassword(token, nuevaPassword) {
    if (!_esTexto(nuevaPassword) || nuevaPassword.length < 8) throw new ErrorDeNegocio('La nueva contraseña debe tener al menos 8 caracteres.');
    const registro = await usuariosRepo.buscarToken(token);
    if (!registro) throw new ErrorDeNegocio('El enlace de recuperación no es válido.');
    if (Date.now() > registro.expira) { await usuariosRepo.eliminarToken(token); throw new ErrorDeNegocio('El enlace de recuperación ha expirado. Solicita uno nuevo.'); }

    const nuevoHash = await bcrypt.hash(nuevaPassword, RONDAS_BCRYPT);
    const restablecida = await usuariosRepo.restablecerPassword(token, nuevoHash);
    // false: otra petición usó o reemplazó el token mientras tanto
    if (!restablecida) throw new ErrorDeNegocio('El enlace de recuperación no es válido.');
  }

  // ── Solo para administradores (verificado por requireAdmin en el controlador) ──
  async listarUsuarios() {
    const usuarios = await usuariosRepo.obtenerTodos();
    return usuarios.map(u => ({
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      rol: u.rol,
      estado: u.estado || 'aprobado', // usuarios creados antes de este cambio, por compatibilidad
      fechaRegistro: u.fechaRegistro,
    })); // nunca se incluye passwordHash
  }

  async cambiarEstadoUsuario(idObjetivo, nuevoEstado, idSolicitante) {
    if (!['aprobado', 'denegado', 'pendiente'].includes(nuevoEstado)) {
      throw new ErrorDeNegocio('Estado no válido.');
    }
    if (idObjetivo === idSolicitante) {
      throw new ErrorDeNegocio('No puedes cambiar el estado de tu propia cuenta.');
    }
    const actualizado = await usuariosRepo.actualizarEstado(idObjetivo, nuevoEstado);
    if (!actualizado) throw new ErrorDeNegocio('Usuario no encontrado.');
    return { id: actualizado.id, nombre: actualizado.nombre, estado: actualizado.estado };
  }
}

module.exports = new AuthService();