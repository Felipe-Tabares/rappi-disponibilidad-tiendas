"""Ejecuta el SQL que escribe el modelo, con seguridad por capas.

1. La base se abre en modo solo lectura.
2. DuckDB queda sin acceso a archivos ni a internet, y esa configuración se bloquea.
3. Solo se acepta UNA instrucción y debe ser SELECT (lo decide el analizador de DuckDB, no una búsqueda de palabras).
4. Límite de tiempo, de memoria y de filas.
"""
import os
import threading
from datetime import date, datetime, time
from decimal import Decimal

import duckdb

BASE = os.environ.get("BASE_DATOS", "/app/datos/disponibilidad.duckdb")
MAX_FILAS = 100
MAX_SEGUNDOS = 5


class ConsultaRechazada(Exception):
    pass


_candado = threading.Lock()
_base = {"con": None, "version": None}


def _conexion():
    """Una sola base abierta y bloqueada; cada consulta usa su propio cursor. Se reabre si cambia el archivo."""
    with _candado:
        version = os.stat(BASE).st_mtime_ns
        if _base["version"] != version:
            if _base["con"]:
                _base["con"].close()
            con = duckdb.connect(BASE, read_only=True)
            for ajuste in ("SET enable_external_access=false", "SET memory_limit='256MB'", "SET threads=2", "SET lock_configuration=true"):
                con.execute(ajuste)
            _base.update(con=con, version=version)
        return _base["con"].cursor()


def _simple(v):
    if isinstance(v, (datetime, date, time)):
        return str(v)
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, float):
        return None if v != v or v in (float("inf"), float("-inf")) else round(v, 4)
    return v if v is None or isinstance(v, (int, str, bool)) else str(v)


def ejecutar(sql: str) -> dict:
    if len(sql) > 4000:
        raise ConsultaRechazada("La consulta es demasiado larga")
    con = _conexion()
    try:
        try:
            instrucciones = con.extract_statements(sql)
        except duckdb.Error as e:
            raise ConsultaRechazada(f"SQL inválido: {e}") from e
        if len(instrucciones) != 1 or instrucciones[0].type != duckdb.StatementType.SELECT:
            raise ConsultaRechazada("Solo se permite una consulta SELECT")
        reloj = threading.Timer(MAX_SEGUNDOS, con.interrupt)
        reloj.start()
        try:
            res = con.execute(instrucciones[0])
            columnas = [d[0] for d in res.description]
            filas = res.fetchmany(MAX_FILAS + 1)
        except duckdb.InterruptException as e:
            raise ConsultaRechazada("La consulta tardó demasiado") from e
        except duckdb.Error as e:
            raise ConsultaRechazada(f"Error de SQL: {e}") from e
        finally:
            reloj.cancel()
        return {"columnas": columnas, "filas": [[_simple(v) for v in f] for f in filas[:MAX_FILAS]], "recortada": len(filas) > MAX_FILAS}
    finally:
        con.close()
