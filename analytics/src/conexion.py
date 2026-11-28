"""
conexion.py — Responsabilidad ÚNICA: crear la conexión a PostgreSQL que usan
la carga de datos y el guardado de resultados.

La dirección sale de DATABASE_URL (la misma de backend/.env). Si no está
definida o está vacía, el análisis trabaja en modo local con archivos CSV.
"""
import os
import re

ZONA_HORARIA = 'America/Mexico_City'


def _url():
    return os.getenv('DATABASE_URL', '').strip()


def hay_base_de_datos():
    return bool(_url())


def crear_motor():
    # El backend usa postgresql://; SQLAlchemy necesita que se le indique el driver psycopg (v3).
    from sqlalchemy import create_engine
    url = re.sub(r'^postgres(ql)?://', 'postgresql+psycopg://', _url())
    return create_engine(url, connect_args={'connect_timeout': 10})
