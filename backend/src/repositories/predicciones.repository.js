/**
 * predicciones.repository.js — Responsabilidad ÚNICA: leer los resultados del
 * análisis de Python (tablas predicciones_*). El backend nunca los modifica.
 *
 * El orden de las columnas es el del Excel ("generado" primero). Como una tabla
 * no garantiza el orden de las filas, cada consulta lo indica.
 */
const { query } = require('../config/db');

async function _filas(consulta) {
  const { rows } = await query(consulta);
  return rows;
}

class PrediccionesRepository {
  async listarDemanda() {
    return _filas(`SELECT generado, modelo, stock, unidades_predichas_proxima_semana, alerta
                     FROM predicciones_demanda
                    ORDER BY unidades_predichas_proxima_semana DESC, modelo`);
  }

  async listarMerma() {
    return _filas(`SELECT generado, modelo, total_salidas, total_perdidas, pct_merma
                     FROM predicciones_merma
                    ORDER BY pct_merma DESC, modelo`);
  }

  async listarConversion() {
    return _filas(`SELECT generado, id_orden, nombre_cliente, probabilidad_conversion
                     FROM predicciones_conversion
                    ORDER BY probabilidad_conversion DESC, id_orden`);
  }
}

module.exports = new PrediccionesRepository();
