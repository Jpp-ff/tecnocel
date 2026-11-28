"""
conexion.py — Responsabilidad ÚNICA: crear la conexión a PostgreSQL que usan
la carga de datos y el guardado de resultados.

La dirección sale de DATABASE_URL (la misma de backend/.env). Si no está
definida o está vacía, el análisis trabaja en modo local con archivos CSV.

SSL (bases administradas), con las mismas variables que el backend:
  DATABASE_SSL=true                       activa SSL y verifica el certificado.
  DATABASE_SSL_REJECT_UNAUTHORIZED=false  cifra sin verificar el certificado.
Sin DATABASE_SSL=true, la conexión queda como indique DATABASE_URL.
"""
import os
import re

ZONA_HORARIA = 'America/Mexico_City'


def _url():
    return os.getenv('DATABASE_URL', '').strip()


def hay_base_de_datos():
    return bool(_url())


def _es(nombre, valor):
    return os.getenv(nombre, '').strip().lower() == valor


def _argumentos_ssl():
    # Tienen prioridad sobre un "sslmode" escrito en DATABASE_URL.
    if not _es('DATABASE_SSL', 'true'):
        return {}
    if _es('DATABASE_SSL_REJECT_UNAUTHORIZED', 'false'):
        return {'sslmode': 'require', 'sslrootcert': ''}
    # Verifica certificado y nombre del servidor con los certificados del sistema.
    return {'sslmode': 'verify-full', 'sslrootcert': os.getenv('PGSSLROOTCERT') or 'system'}


def crear_motor():
    # El backend usa postgresql://; SQLAlchemy necesita que se le indique el driver psycopg (v3).
    from sqlalchemy import create_engine
    url = re.sub(r'^postgres(ql)?://', 'postgresql+psycopg://', _url())
    return create_engine(url, connect_args={'connect_timeout': 10, **_argumentos_ssl()})
