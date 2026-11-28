/**
 * analisis.service.js — Responsabilidad ÚNICA: leer los resultados que el
 * análisis de Python ya dejó guardados en PostgreSQL (tablas
 * predicciones_demanda, predicciones_merma y predicciones_conversion)
 * y empaquetarlos en un único archivo Excel descargable.
 *
 * Este servicio NO ejecuta Python ni entrena ningún modelo — solo lee lo
 * que el script analytics/analizar.py ya calculó (manualmente o vía la
 * tarea programada de GitHub Actions) y lo entrega en un formato que
 * cualquier persona del negocio puede abrir con un clic, sin tocar código.
 */
const ExcelJS = require('exceljs');
const prediccionesRepo = require('../repositories/predicciones.repository');

const PESTANAS = [
  { tituloExcel: 'Demanda de pantallas', leer: () => prediccionesRepo.listarDemanda() },
  { tituloExcel: 'Merma por modelo', leer: () => prediccionesRepo.listarMerma() },
  { tituloExcel: 'Conversión de cotizaciones', leer: () => prediccionesRepo.listarConversion() },
];

const FORMATO_GENERADO = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** dd/mm/aaaa hh:mm en hora de México. Se arma por partes para no depender del formato regional. */
function _formatearGenerado(fecha) {
  const p = Object.fromEntries(FORMATO_GENERADO.formatToParts(fecha).map(parte => [parte.type, parte.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

class AnalisisService {
  /** Devuelve un buffer de Excel (.xlsx) listo para descargar, con una pestaña por cada tipo de análisis. */
  async generarExcelDescargable() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Tecnocel — Panel de Inventario';
    workbook.created = new Date();

    for (const { tituloExcel, leer } of PESTANAS) {
      const hojaExcel = workbook.addWorksheet(tituloExcel);
      let datos;
      try {
        datos = await leer();
      } catch (err) {
        // Un fallo de la base no es "no hay datos": se avisa sin revelar detalles internos.
        console.error('❌ No se pudo leer el análisis:', err.message || err.code);
        throw new Error('No se pudo leer el análisis. Intenta más tarde.');
      }

      if (datos.length === 0) {
        hojaExcel.addRow(['Aún no hay datos de este análisis. Corre analytics/analizar.py al menos una vez.']);
        continue;
      }

      const columnas = Object.keys(datos[0]);
      hojaExcel.addRow(columnas).font = { bold: true };
      hojaExcel.getRow(1).eachCell(celda => {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE91E8C' } };
        celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      });
      datos.forEach(fila => hojaExcel.addRow(
        columnas.map(c => (c === 'generado' ? _formatearGenerado(fila[c]) : fila[c]))));
      hojaExcel.columns.forEach(columna => { columna.width = 22; });
    }

    return workbook.xlsx.writeBuffer();
  }
}

module.exports = new AnalisisService();
