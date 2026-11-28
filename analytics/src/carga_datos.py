"""
carga_datos.py — Responsabilidad ÚNICA: obtener los datos crudos del sistema,
sin importar de dónde vengan.

Funciona en dos modos, de forma automática:
  1) MODO BASE DE DATOS: si DATABASE_URL está definida, lee las tablas
     inventario, movimientos y ordenes_servicio de PostgreSQL. Si la base no
     responde, el análisis termina con error: no se usan CSV viejos sin avisar.
  2) MODO LOCAL (respaldo): si DATABASE_URL no está definida, busca los
     archivos CSV que el panel administrativo ya sabe exportar dentro de
     analytics/datos/.

En modo base de datos, las fechas se entregan en hora de México y sin zona
horaria (así las semanas son las del taller, no las de UTC), los NUMERIC como
float y los textos vacíos como ''.
"""
import pandas as pd
from pathlib import Path

from src.conexion import ZONA_HORARIA, hay_base_de_datos, crear_motor

CARPETA_DATOS_LOCAL = Path(__file__).resolve().parent.parent / 'datos'

COLUMNAS_INVENTARIO = ['id', 'marca', 'calidad', 'modelo', 'precio', 'stock', 'stock_minimo', 'fecha_alta']
COLUMNAS_MOVIMIENTOS = ['id_movimiento', 'id_pieza', 'marca', 'modelo', 'tipo', 'cantidad',
                        'stock_resultante', 'fecha', 'motivo']
COLUMNAS_ORDENES = ['id_orden', 'nombre_cliente', 'telefono', 'dispositivo', 'modelo_especifico',
                    'problema', 'estado', 'fecha_cotizacion', 'fecha_listo', 'fecha_entrega', 'notas_entrega']


def _leer_tabla(tabla, columnas, orden, fechas=(), decimales=(), textos_opcionales=()):
    # tabla, columnas y orden son constantes de este archivo, nunca datos de un usuario.
    from sqlalchemy import text
    motor = crear_motor()
    try:
        with motor.connect() as conexion:
            df = pd.read_sql_query(text(f'SELECT {", ".join(columnas)} FROM {tabla} ORDER BY {orden}'), conexion)
    finally:
        motor.dispose()

    for columna in fechas:
        df[columna] = (pd.to_datetime(df[columna], utc=True)
                       .dt.tz_convert(ZONA_HORARIA)
                       .dt.tz_localize(None))
    for columna in decimales:
        df[columna] = df[columna].astype(float)
    for columna in textos_opcionales:
        df[columna] = df[columna].fillna('')
    return df


def _leer_csv_local(nombre_archivo, columnas_esperadas):
    ruta = CARPETA_DATOS_LOCAL / nombre_archivo
    if not ruta.exists():
        print(f'  Aviso: no se encontró {ruta.name}. Exporta el CSV desde el panel y colócalo en analytics/datos/.')
        return pd.DataFrame(columns=columnas_esperadas)
    return pd.read_csv(ruta)


def cargar_inventario():
    if hay_base_de_datos():
        print('Leyendo de PostgreSQL — tabla "inventario"...')
        return _leer_tabla('inventario', COLUMNAS_INVENTARIO, 'fecha_alta, id',
                           fechas=['fecha_alta'], decimales=['precio'])
    print('Sin DATABASE_URL — usando CSV local (analytics/datos/inventario_tecnocel.csv)')
    return _leer_csv_local('inventario_tecnocel.csv', COLUMNAS_INVENTARIO)


def cargar_movimientos():
    if hay_base_de_datos():
        print('Leyendo de PostgreSQL — tabla "movimientos"...')
        return _leer_tabla('movimientos', COLUMNAS_MOVIMIENTOS, 'fecha, id_movimiento',
                           fechas=['fecha'], textos_opcionales=['id_pieza', 'marca', 'modelo', 'motivo'])
    print('Sin DATABASE_URL — usando CSV local (analytics/datos/movimientos_tecnocel.csv)')
    return _leer_csv_local('movimientos_tecnocel.csv', COLUMNAS_MOVIMIENTOS)


def cargar_ordenes():
    if hay_base_de_datos():
        print('Leyendo de PostgreSQL — tabla "ordenes_servicio"...')
        return _leer_tabla('ordenes_servicio', COLUMNAS_ORDENES, 'fecha_cotizacion, id_orden',
                           fechas=['fecha_cotizacion', 'fecha_listo', 'fecha_entrega'])
    print('Sin DATABASE_URL — usando CSV local (analytics/datos/ordenes_tecnocel.csv), si existe')
    return _leer_csv_local('ordenes_tecnocel.csv', COLUMNAS_ORDENES)
