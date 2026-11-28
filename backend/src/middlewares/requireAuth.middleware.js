/**
 * requireAuth.middleware.js — Responsabilidad ÚNICA: proteger rutas que requieren sesión activa.
 * Se usa en las rutas de inventario, movimientos, órdenes, análisis y usuarios.
 */
const authService = require('../services/auth.service');

async function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  let sesion;
  try {
    sesion = await authService.verificarSesion(token);
  } catch (err) {
    // 500 y no 401: el panel borra la sesión al recibir 401, y una caída breve
    // de la base sacaría a todos.
    console.error('❌ No se pudo verificar la sesión:', err.message || err.code);
    return res.status(500).json({ success: false, message: 'Error interno del servidor' });
  }
  if (!sesion) return res.status(401).json({ success: false, message: 'Debes iniciar sesión.' });
  req.usuario = sesion;
  next();
}

module.exports = { requireAuth };
