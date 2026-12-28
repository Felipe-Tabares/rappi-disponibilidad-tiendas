"""Pruebas de seguridad del ejecutor de SQL. Uso: python3 pruebas/probar_consultas.py"""
import os, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
os.environ["BASE_DATOS"] = str(R / "datos/publicar/disponibilidad.duckdb")
sys.path.insert(0, str(R / "api"))
from consultas import ConsultaRechazada, ejecutar

BUENAS = ["SELECT count(*) FROM mediciones", "WITH a AS (SELECT * FROM caidas) SELECT * FROM a;", "SELECT * FROM mediciones"]
MALAS = ["DROP TABLE mediciones", "DELETE FROM caidas", "SELECT 1; DROP TABLE caidas", "SELECT * FROM read_csv('/etc/passwd')",
         "SELECT * FROM read_text('/proc/self/environ')", "SELECT * FROM '/etc/passwd'", "COPY caidas TO '/tmp/x.csv'", "ATTACH '/tmp/x.db'",
         "INSTALL httpfs", "SET enable_external_access=true", "PRAGMA database_list", "CREATE TABLE x AS SELECT 1", "hola",
         "SELECT count(*) FROM mediciones a, mediciones b, mediciones c WHERE a.tiendas_visibles + b.tiendas_visibles > c.tiendas_visibles"]
fallas = 0
for s in BUENAS:
    try: r = ejecutar(s); print("OK   ", s[:60], "->", len(r["filas"]), "filas", "(recortada)" if r["recortada"] else "")
    except Exception as e: fallas += 1; print("FALLA", s, e)
for s in MALAS:
    try: r = ejecutar(s); fallas += 1; print("FALLA, pasó:", s, r["filas"][:2])
    except ConsultaRechazada as e: print("OK rechazada", s[:55], "|", str(e).split("\n")[0][:70])
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(20) as ej:   # 200 consultas simultáneas
    malas = [r for r in ej.map(lambda i: ejecutar(f"SELECT {i}, count(*) FROM mediciones")["filas"] == [[i, 67141]], range(200)) if not r]
fallas += len(malas); print("OK    200 consultas simultáneas" if not malas else f"FALLA {len(malas)} de 200 simultáneas")
print("TODO BIEN" if not fallas else f"{fallas} FALLAS"); sys.exit(bool(fallas))
