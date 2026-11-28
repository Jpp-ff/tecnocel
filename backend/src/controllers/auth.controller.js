/**
 * auth.controller.js — Responsabilidad ÚNICA: exponer las rutas HTTP de autenticación.
 * No contiene lógica de negocio; delega todo a auth.service.js.
 */
const router = require('express').Router();
const authService = require('../services/auth.service');
const { requireAuth } = require('../middlewares/requireAuth.middleware');
const { requireAdmin } = require('../middlewares/requireAdmin.middleware');
const { ErrorDeNegocio } = require('../utils/errores');

/**
 * Un error de negocio responde con el código de la ruta y su mensaje. Cualquier
 * otro (ej. la base caída) responde 500 sin revelar detalles internos.
 */
function responderError(res, err, codigoNegocio) {
  if (err instanceof ErrorDeNegocio) {
    return res.status(codigoNegocio).json({ success: false, message: err.message });
  }
  console.error('❌ Error en autenticación:', err.message || err.code);
  res.status(500).json({ success: false, message: 'Error interno del servidor' });
}

router.post('/registro', async (req, res) => {
  try {
    const usuario = await authService.registrar(req.body);
    res.status(201).json({ success: true, data: usuario });
  } catch (err) {
    responderError(res, err, 400);
  }
});

router.post('/login', async (req, res) => {
  try {
    const resultado = await authService.iniciarSesion(req.body);
    res.json({ success: true, data: resultado });
  } catch (err) {
    responderError(res, err, 401);
  }
});

router.post('/logout', async (req, res) => {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    await authService.cerrarSesion(token);
    res.json({ success: true });
  } catch (err) {
    responderError(res, err, 500);
  }
});

router.get('/verificar', async (req, res) => {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const sesion = await authService.verificarSesion(token);
    if (!sesion) return res.status(401).json({ success: false, message: 'Sesión inválida o expirada.' });
    res.json({ success: true, data: sesion });
  } catch (err) {
    responderError(res, err, 500);
  }
});

router.post('/recuperar', async (req, res) => {
  try {
    await authService.solicitarRecuperacion(req.body.email);
    // Respuesta genérica siempre exitosa, para no revelar qué correos existen
    res.json({ success: true, message: 'Si el correo existe, se envió un enlace de recuperación.' });
  } catch (err) {
    console.error('❌ Error en la recuperación de contraseña:', err.message || err.code);
    res.status(500).json({ success: false, message: 'No se pudo enviar el correo. Intenta más tarde.' });
  }
});

router.post('/restablecer', async (req, res) => {
  try {
    await authService.restablecerPassword(req.body.token, req.body.password);
    res.json({ success: true, message: 'Contraseña restablecida correctamente.' });
  } catch (err) {
    responderError(res, err, 400);
  }
});

// ── Solo administrador: ver y gestionar el acceso de los trabajadores ──
router.get('/usuarios', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const usuarios = await authService.listarUsuarios();
    res.json({ success: true, data: usuarios });
  } catch (err) {
    responderError(res, err, 500);
  }
});

router.patch('/usuarios/:id/estado', requireAuth, requireAdmin, async (req, res) => {
  try {
    const resultado = await authService.cambiarEstadoUsuario(req.params.id, req.body.estado, req.usuario.id);
    res.json({ success: true, data: resultado });
  } catch (err) {
    responderError(res, err, 400);
  }
});

module.exports = router;