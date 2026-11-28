"""
reportes.py — Responsabilidad ÚNICA: tomar los resultados ya calculados por
los modelos y entregarlos de vuelta al sistema: a tres tablas separadas de
PostgreSQL ("predicciones_demanda", "predicciones_merma",
"predicciones_conversion"), o a CSV local si no hay DATABASE_URL, más un
resumen visual en PNG para revisión rápida.

Se usan tres tablas separadas (en vez de una sola con todo mezclado) para que
el backend de Node.js pueda leerlas de forma sencilla y generar el archivo
descargable de un clic desde el panel, sin tener que interpretar texto suelto.
"""
from pathlib import Path
from datetime import datetime, timezone
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from src.conexion import hay_base_de_datos, crear_motor

CARPETA_REPORTES = Path(__file__).resolve().parent.parent / 'reportes'
CARPETA_DATOS = Path(__file__).resolve().parent.parent / 'datos'

PINK = '#e91e8c'
DARK = '#111111'


# Por cada tabla: columnas que se toman del DataFrame y sus sentencias.
# No se usa to_sql(if_exists='replace'): borraría las restricciones del esquema.
TABLAS = [
    (['modelo', 'stock', 'unidades_predichas_proxima_semana', 'alerta'],
     'DELETE FROM predicciones_demanda',
     'INSERT INTO predicciones_demanda (generado, modelo, stock, unidades_predichas_proxima_semana, alerta) '
     'VALUES (:generado, :modelo, :stock, :unidades_predichas_proxima_semana, :alerta)'),
    (['modelo', 'total_salidas', 'total_perdidas', 'pct_merma'],
     'DELETE FROM predicciones_merma',
     'INSERT INTO predicciones_merma (generado, modelo, total_salidas, total_perdidas, pct_merma) '
     'VALUES (:generado, :modelo, :total_salidas, :total_perdidas, :pct_merma)'),
    (['id_orden', 'nombre_cliente', 'probabilidad_conversion'],
     'DELETE FROM predicciones_conversion',
     'INSERT INTO predicciones_conversion (generado, id_orden, nombre_cliente, probabilidad_conversion) '
     'VALUES (:generado, :id_orden, :nombre_cliente, :probabilidad_conversion)'),
]


def guardar_predicciones(df_alertas_demanda, df_merma, df_conversion):
    """Escribe los resultados en PostgreSQL o, sin DATABASE_URL, en CSV local."""
    if hay_base_de_datos():
        _guardar_en_base([df_alertas_demanda, df_merma, df_conversion])
    else:
        CARPETA_DATOS.mkdir(exist_ok=True)
        fecha = datetime.now().strftime('%Y%m%d_%H%M')
        if not df_alertas_demanda.empty:
            df_alertas_demanda.to_csv(CARPETA_DATOS / f'predicciones_demanda_{fecha}.csv', index=False)
        if not df_merma.empty:
            df_merma.to_csv(CARPETA_DATOS / f'predicciones_merma_{fecha}.csv', index=False)
        if not df_conversion.empty:
            df_conversion.to_csv(CARPETA_DATOS / f'predicciones_conversion_{fecha}.csv', index=False)
        print('\nResultados guardados en analytics/datos/ (modo local, sin base de datos).')


def _guardar_en_base(dataframes):
    """
    Reemplaza el contenido de las tres tablas en UNA transacción: o se actualizan
    todas o ninguna. Un DataFrame vacío deja su tabla vacía.
    """
    from sqlalchemy import text
    generado = datetime.now(timezone.utc)  # el mismo para las tres tablas
    motor = crear_motor()
    try:
        with motor.begin() as conexion:
            for df, (columnas, borrar, insertar) in zip(dataframes, TABLAS):
                conexion.execute(text(borrar))
                if not df.empty:
                    filas = [{**fila, 'generado': generado} for fila in df[columnas].to_dict(orient='records')]
                    conexion.execute(text(insertar), filas)
    finally:
        motor.dispose()

    print('Resultados guardados en las tablas predicciones_demanda, predicciones_merma y predicciones_conversion.')


def generar_resumen_visual(df_alertas_demanda, df_merma):
    """Genera un PNG de resumen para revisión rápida sin abrir el Excel."""
    CARPETA_REPORTES.mkdir(exist_ok=True)
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.5), facecolor='white')
    fig.suptitle('Tecnocel — Resumen de análisis de inventario', fontsize=14, fontweight='bold', color=DARK)

    if not df_alertas_demanda.empty:
        top = df_alertas_demanda.nlargest(8, 'unidades_predichas_proxima_semana')
        axes[0].barh(top['modelo'], top['unidades_predichas_proxima_semana'], color=PINK)
        axes[0].set_title('Demanda esperada — próxima semana', fontsize=11)
        axes[0].invert_yaxis()
    else:
        axes[0].text(0.5, 0.5, 'Sin datos suficientes\ntodavía', ha='center', va='center', fontsize=11)
        axes[0].axis('off')

    if not df_merma.empty:
        top_merma = df_merma.nlargest(8, 'pct_merma')
        axes[1].barh(top_merma['modelo'], top_merma['pct_merma'], color='#7c3aed')
        axes[1].set_title('% de merma por modelo (garantía + error humano)', fontsize=11)
        axes[1].invert_yaxis()
    else:
        axes[1].text(0.5, 0.5, 'Sin datos suficientes\ntodavía', ha='center', va='center', fontsize=11)
        axes[1].axis('off')

    plt.tight_layout()
    ruta = CARPETA_REPORTES / f'resumen_{datetime.now().strftime("%Y%m%d_%H%M")}.png'
    plt.savefig(ruta, dpi=150, bbox_inches='tight')
    plt.close()
    print(f'Resumen visual guardado en: {ruta}')