"""ETL del caso Rappi: disponibilidad (visibilidad) de tiendas.

Entrada: carpeta con los CSV exportados del monitoreo sintético (formato ancho: una fila, una columna por cada 10 s).
Salida:
  - datos/publicar/disponibilidad.duckdb  -> base de solo lectura para el chatbot (backend)
  - sitio/datos.js                        -> datos del tablero (frontend)

Regla de oro: toda cifra del tablero sale de una consulta SQL sobre la base, y la gráfica guarda su SQL.
Uso: python3 etl/etl_disponibilidad.py datos/crudo/csv
"""
import glob
import json
import sys
from datetime import datetime
from pathlib import Path

import duckdb
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from piezas import Registro, grafica, q


def miles(n):
    return f"{n:,}".replace(",", ".")


def tabla(con, id_, titulo, sql, columnas, nota=""):
    """Tabla que nace de una consulta; guarda el SQL igual que las gráficas."""
    filas = [[v if isinstance(v, (int, float)) or v is None else str(v) for v in f] for f in con.execute(sql).fetchall()]
    return {"id": id_, "titulo": titulo, "tipo": "tabla", "columnas": columnas, "filas": filas, "nota": nota, "sql": " ".join(sql.split())}

RAIZ = Path(__file__).resolve().parent.parent
BASE = RAIZ / "datos" / "publicar" / "disponibilidad.duckdb"
SALIDA = RAIZ / "sitio" / "datos.js"
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
UMBRAL_CAIDA = -0.30      # alerta si cae más del 30 % frente a lo esperado
MIN_ESPERADO = 500_000    # no se evalúan las rampas de madrugada y noche (valores bajos por naturaleza)


# ---------------------------------------------------------------- extraer
def extraer(carpeta: Path):
    archivos = sorted(glob.glob(str(carpeta / "*.csv")))
    partes = []
    for f in archivos:
        x = pd.read_csv(f)
        m = x.melt(id_vars=list(x.columns[:4]), var_name="momento_texto", value_name="tiendas_visibles")
        m["archivo"] = Path(f).name
        partes.append(m)
    df = pd.concat(partes, ignore_index=True)
    df = df.rename(columns={"Plot name": "grafica", "metric (sf_metric)": "metrica"})
    return df[["momento_texto", "tiendas_visibles", "metrica", "grafica", "archivo"]], len(archivos)


# ---------------------------------------------------------------- limpiar
def limpiar(df: pd.DataFrame) -> Registro:
    r = Registro(df)
    r.paso("Convertir el encabezado en fecha y hora",
           "Cada columna era un momento escrito como texto ('Sun Feb 01 2026 06:59:40 GMT-0500 ...'); se lee en hora de Colombia",
           lambda d: d.assign(momento=pd.to_datetime(d["momento_texto"].str.replace(r" GMT.*$", "", regex=True),
                                                     format="%a %b %d %Y %H:%M:%S")),
           contar=lambda d: len(d))
    r.paso("Quitar momentos repetidos por traslape de archivos",
           "Hay 4 archivos idénticos a otros y los demás se traslapan en los bordes; el momento repetido siempre traía el MISMO valor (verificado, 0 conflictos)",
           lambda d: d.sort_values("momento").drop_duplicates("momento"))
    r.paso("Marcar arranque y apagado del robot",
           "Los únicos ceros caen a las 6:11:20 a. m. y 12:06:30 a. m.: son el inicio y fin del monitoreo, no caídas de tiendas",
           lambda d: d.assign(artefacto_robot=(d["tiendas_visibles"] == 0)),
           contar=lambda d: int((d["tiendas_visibles"] == 0).sum()))
    r.paso("Declarar vacíos de medición durante el día",
           "Faltan lecturas en estos tramos; el mayor es el domingo 8-feb de 7:00 a 7:59 p. m. No se rellenan ni se cuentan como caída (la cifra son las lecturas que faltan)",
           lambda d: d,
           contar=lambda d: int(sum((s / 10 - 1) for s, a in zip(d["momento"].diff().dt.total_seconds(), d["momento"].shift())
                                    if s > 10 and a.hour >= 6)))
    r.paso("Marcar días incompletos",
           "El 11-feb solo llega hasta las 3:00 p. m.; se excluye de las comparaciones entre días",
           lambda d: d.assign(dia_completo=d.groupby(d["momento"].dt.date)["momento"].transform("max").dt.hour >= 23),
           contar=lambda d: int((d["momento"].dt.date == d["momento"].dt.date.max()).sum()))
    return r


# ---------------------------------------------------------------- cargar
def cargar(df: pd.DataFrame, con):
    df = df.copy()
    df["fecha"] = df["momento"].dt.date
    df["hora"] = df["momento"].dt.hour
    df["dia_semana"] = df["momento"].dt.dayofweek
    df["nombre_dia"] = df["dia_semana"].map(lambda i: DIAS[i])
    df["tipo_dia"] = df["dia_semana"].map(lambda i: "domingo" if i == 6 else ("sábado" if i == 5 else "entre semana"))
    df["tiendas_visibles"] = df["tiendas_visibles"].astype("int64")
    con.execute("DROP TABLE IF EXISTS mediciones")
    con.register("m", df[["momento", "fecha", "hora", "dia_semana", "nombre_dia", "tipo_dia", "tiendas_visibles",
                          "artefacto_robot", "dia_completo", "archivo"]])
    con.execute("CREATE TABLE mediciones AS SELECT * FROM m ORDER BY momento")

    # Serie cada 5 minutos con lo ESPERADO: mediana del mismo tramo de 5 min en los días completos del mismo tipo
    con.execute("""
        CREATE OR REPLACE TABLE serie_5min AS
        WITH base AS (
            SELECT time_bucket(INTERVAL 5 MINUTE, momento) AS momento, any_value(tipo_dia) AS tipo_dia,
                   any_value(nombre_dia) AS nombre_dia, bool_and(dia_completo) AS dia_completo,
                   avg(tiendas_visibles) AS tiendas_visibles
            FROM mediciones WHERE NOT artefacto_robot GROUP BY 1),
        esperado AS (
            SELECT tipo_dia, strftime(momento, '%H:%M') AS tramo, median(tiendas_visibles) AS esperado
            FROM base WHERE dia_completo GROUP BY 1, 2
            HAVING count(*) >= 2)  -- con un solo día (sábado) no hay con qué comparar: queda vacío
        SELECT b.momento, b.nombre_dia, b.tipo_dia, b.dia_completo, round(b.tiendas_visibles) AS tiendas_visibles,
               round(e.esperado) AS esperado,
               CASE WHEN e.esperado >= {MIN} THEN b.tiendas_visibles / e.esperado - 1 END AS desviacion
        FROM base b LEFT JOIN esperado e ON e.tipo_dia = b.tipo_dia AND e.tramo = strftime(b.momento, '%H:%M')
        ORDER BY b.momento""".replace("{MIN}", str(MIN_ESPERADO)))

    # Caídas reales: tramos consecutivos de 5 min por debajo del umbral, de al menos 10 minutos
    con.execute(f"""
        CREATE OR REPLACE TABLE caidas AS
        WITH marcas AS (
            SELECT *, desviacion < {UMBRAL_CAIDA} AS en_caida FROM serie_5min),
        grupos AS (
            SELECT *, sum(CASE WHEN en_caida THEN 0 ELSE 1 END) OVER (ORDER BY momento) AS grupo FROM marcas)
        SELECT min(momento) AS inicio, max(momento) + INTERVAL 5 MINUTE AS fin,
               count(*) * 5 AS duracion_min, any_value(nombre_dia) AS dia,
               round(min(desviacion) * 100, 1) AS caida_max_pct,
               min(tiendas_visibles)::BIGINT AS tiendas_minimo, round(avg(esperado))::BIGINT AS tiendas_esperadas
        FROM grupos WHERE en_caida GROUP BY grupo HAVING count(*) >= 2 ORDER BY inicio""")

    # Vacíos de medición dentro del horario del monitoreo (6:11 a 0:06): no hay dato, no es una caída
    con.execute("""
        CREATE OR REPLACE TABLE vacios AS
        WITH p AS (SELECT lag(momento) OVER (ORDER BY momento) AS desde, momento AS hasta FROM mediciones)
        SELECT desde, hasta, round(date_diff('second', desde, hasta) / 60.0, 1) AS minutos_sin_dato
        FROM p WHERE date_diff('second', desde, hasta) > 10 AND desde::DATE = hasta::DATE AND hour(desde) >= 6 ORDER BY desde""")

    # Bajas breves: más de 20 % bajo la mediana de los 30 min vecinos (antes y después), 3 min o más, fuera de las caídas prolongadas
    con.execute("""
        CREATE OR REPLACE TABLE bajas_breves AS
        WITH minuto AS (
            SELECT date_trunc('minute', momento) AS momento, any_value(nombre_dia) AS dia, avg(tiendas_visibles) AS v
            FROM mediciones WHERE NOT artefacto_robot GROUP BY 1),
        vecinos AS (
            SELECT *, median(v) OVER (ORDER BY momento RANGE BETWEEN INTERVAL 30 MINUTE PRECEDING AND INTERVAL 30 MINUTE FOLLOWING) AS ref
            FROM minuto),
        marcas AS (
            SELECT *, (ref >= {MIN} AND hour(momento) BETWEEN 9 AND 22 AND v / ref - 1 < -0.20
                       AND NOT EXISTS (SELECT 1 FROM caidas c WHERE momento >= c.inicio AND momento < c.fin)) AS baja FROM vecinos),
        grupos AS (SELECT *, sum(CASE WHEN baja THEN 0 ELSE 1 END) OVER (ORDER BY momento) AS grupo FROM marcas)
        SELECT min(momento) AS inicio, max(momento) + INTERVAL 1 MINUTE AS fin, count(*) AS duracion_min, any_value(dia) AS dia,
               round(min(v / ref - 1) * 100, 1) AS caida_max_pct, round(min(v))::BIGINT AS tiendas_minimo, round(avg(ref))::BIGINT AS tiendas_referencia
        FROM grupos WHERE baja GROUP BY grupo HAVING count(*) >= 3 ORDER BY inicio""".replace("{MIN}", str(MIN_ESPERADO)))

    con.execute("""
        CREATE OR REPLACE TABLE resumen_dia AS
        SELECT fecha, any_value(nombre_dia) AS nombre_dia, any_value(tipo_dia) AS tipo_dia, bool_and(dia_completo) AS completo,
               max(tiendas_visibles) AS pico, round(avg(tiendas_visibles)) AS promedio,
               round(avg(tiendas_visibles) FILTER (WHERE hora BETWEEN 15 AND 16)) AS promedio_15_17,
               min(momento) AS primera_medicion, max(momento) AS ultima_medicion, count(*) AS mediciones
        FROM mediciones WHERE NOT artefacto_robot GROUP BY fecha ORDER BY fecha""")


# ---------------------------------------------------------------- indicadores
def indicadores(con):
    sem, dom = q(con, """
        SELECT median(promedio_15_17) FILTER (WHERE tipo_dia='entre semana' AND completo),
               median(promedio_15_17) FILTER (WHERE tipo_dia='domingo' AND completo) FROM resumen_dia""")[0]
    lun9 = q(con, "SELECT promedio_15_17 FROM resumen_dia WHERE fecha = DATE '2026-02-09'")[0][0]
    lun2 = q(con, "SELECT promedio_15_17 FROM resumen_dia WHERE fecha = DATE '2026-02-02'")[0][0]
    # Estado de cada día (franja de la portada). Día bajo: mediana de la desviación por debajo de -15 %
    estados = [dict(zip(("fecha", "dia", "estado", "detalle"), f)) for f in q(con, """
        WITH d AS (SELECT momento::DATE AS fecha, median(desviacion) AS desv FROM serie_5min GROUP BY 1)
        SELECT r.fecha::VARCHAR, r.nombre_dia,
               CASE WHEN EXISTS (SELECT 1 FROM caidas c WHERE c.inicio::DATE = r.fecha) THEN 'Caída prolongada'
                    WHEN EXISTS (SELECT 1 FROM bajas_breves b WHERE b.inicio::DATE = r.fecha) THEN 'Baja breve'
                    WHEN d.desv < -0.15 THEN 'Día bajo' WHEN NOT r.completo THEN 'Incompleto'
                    WHEN d.desv IS NULL THEN 'Sin comparación' ELSE 'Normal' END,
               coalesce((SELECT max(duracion_min)::VARCHAR || ' min' FROM caidas c WHERE c.inicio::DATE = r.fecha),
                        (SELECT max(duracion_min)::VARCHAR || ' min' FROM bajas_breves b WHERE b.inicio::DATE = r.fecha),
                        CASE WHEN NOT r.completo THEN 'hasta las 3 p. m.' WHEN d.desv IS NULL THEN 'solo un sábado'
                             ELSE replace(printf('%+.1f', d.desv * 100), '.', ',') || ' %' END)
        FROM resumen_dia r JOIN d USING (fecha) ORDER BY 1""")]
    n_breves = q(con, "SELECT count(*) FROM bajas_breves")[0][0]
    n_caidas, min_caida = q(con, "SELECT count(*), min(caida_max_pct) FROM caidas")[0]
    pico, pico_cuando = q(con, "SELECT tiendas_visibles, strftime(momento, '%d-%m %H:%M') FROM mediciones ORDER BY tiendas_visibles DESC LIMIT 1")[0]
    kpis = [
        {"nombre": "Caídas prolongadas", "valor": n_caidas, "formato": "num",
         "detalle": f"Más de 30 % por debajo de lo esperado por 10 min o más"},
        {"nombre": "Bajas breves", "valor": n_breves, "formato": "num",
         "detalle": "Más de 20 % bajo los minutos vecinos, 3 min o más"},
        {"nombre": "Peor caída", "valor": min_caida, "formato": "pct", "detalle": "Frente a lo esperado para ese día y hora"},
        {"nombre": "Nivel normal de la tarde", "valor": sem, "formato": "num", "detalle": "Mediana entre semana, 3 a 5 p. m."},
    ]
    graficas = [
        grafica(con, "serie", "Tiendas visibles frente a lo esperado (cada 5 min)", "line", """
            SELECT strftime(s.momento, '%Y-%m-%d %H:%M') AS etiqueta, s.tiendas_visibles, s.esperado,
                   CASE WHEN c.inicio IS NOT NULL THEN s.tiendas_visibles END AS en_caida,
                   CASE WHEN EXISTS (SELECT 1 FROM bajas_breves b WHERE s.momento < b.fin AND s.momento + INTERVAL 5 MINUTE > b.inicio) THEN s.tiendas_visibles END AS baja_breve
            FROM serie_5min s LEFT JOIN caidas c ON s.momento >= c.inicio AND s.momento < c.fin
            ORDER BY s.momento""", series_nombres=["Tiendas visibles", "Esperado (mediana del mismo tipo de día)", "Caída prolongada", "Baja breve"],
                nota="Use el filtro de día. 'Esperado' es la mediana del mismo tramo de 5 minutos en los días completos del mismo tipo de día. El sábado no tiene línea esperada porque solo se midió uno. Donde la línea se corta no hubo medición. Mueva los controles de abajo para acercar."),
        tabla(con, "mapa", "Dónde se sale de lo normal: día y hora", """
            SELECT strftime(momento, '%Y-%m-%d') AS dia, hour(momento) AS hora, round(avg(desviacion) * 100, 1) AS diferencia_pct
            FROM serie_5min WHERE hour(momento) BETWEEN 9 AND 22 GROUP BY 1, 2 ORDER BY 1, 2""", ["Día", "Hora", "Diferencia %"],
              nota="Rojo: menos tiendas de lo esperado. Azul: más. El sábado 7 está vacío porque solo se midió uno. Toque una celda para ver ese día."),
        grafica(con, "patron", "Patrón por hora del día", "line", """
            SELECT lpad(hora::VARCHAR, 2, '0') || ':00' AS hora,
                   round(avg(tiendas_visibles) FILTER (WHERE tipo_dia='entre semana')) AS entre_semana,
                   round(avg(tiendas_visibles) FILTER (WHERE tipo_dia='sábado')) AS sabado,
                   round(avg(tiendas_visibles) FILTER (WHERE tipo_dia='domingo')) AS domingo
            FROM mediciones m WHERE NOT artefacto_robot AND dia_completo
              AND NOT EXISTS (SELECT 1 FROM caidas c WHERE m.momento >= c.inicio AND m.momento < c.fin)
            GROUP BY hora ORDER BY hora""",
                series_nombres=["Entre semana", "Sábado", "Domingo"],
                nota="El robot mide de 6:11 a. m. a 12:06 a. m.; de madrugada no hay datos. Se excluyen los minutos de la caída del 10-feb para no deformar el patrón."),
        grafica(con, "dias", "Tiendas visibles por día (promedio de 3 a 5 p. m.)", "bar", """
            SELECT strftime(fecha, '%d-%m') || ' ' || nombre_dia AS dia, promedio_15_17
            FROM resumen_dia WHERE completo ORDER BY fecha""", series_nombres=["Promedio 3 a 5 p. m."],
                nota="En rojo, el día de la caída prolongada. Los domingos y los dos lunes quedan por debajo del resto."),
        tabla(con, "caidas", "Caídas y bajas detectadas", """
            SELECT 'Prolongada' AS tipo, strftime(inicio, '%d-%m-%Y %H:%M') AS inicio, strftime(fin, '%H:%M') AS fin, duracion_min,
                   dia, caida_max_pct, tiendas_minimo, tiendas_esperadas FROM caidas
            UNION ALL
            SELECT 'Breve', strftime(inicio, '%d-%m-%Y %H:%M'), strftime(fin, '%H:%M'), duracion_min,
                   dia, caida_max_pct, tiendas_minimo, tiendas_referencia FROM bajas_breves ORDER BY 2""",
              ["Tipo", "Inicio", "Fin", "Minutos", "Día", "Caída máxima %", "Mínimo (promedio del tramo)", "Tiendas esperadas"],
              nota="Prolongada: más de 30 % por debajo de lo esperado durante 10 minutos o más. Breve: más de 20 % por debajo de los minutos vecinos durante 3 minutos o más. El tramo es de 5 minutos en la prolongada y de 1 minuto en las breves. Los datos muestran cuándo ocurrió, no la causa."),
    ]
    caida = q(con, "SELECT strftime(inicio, '%d-%m %H:%M'), strftime(fin, '%H:%M'), duracion_min, caida_max_pct, tiendas_minimo, tiendas_esperadas FROM caidas ORDER BY caida_max_pct LIMIT 1")
    hallazgos = []
    if caida:
        i, f, dur, pct, tmin, tesp = caida[0]
        hallazgos.append({"titulo": "Caída anormal el martes 10-feb por la tarde",
                          "cifra": f"{pct:.1f} % durante {dur} min".replace(".", ","),
                          "texto": f"Del {i} a las {f} las tiendas visibles bajaron a {miles(tmin)} cuando lo esperado era {miles(tesp)}. Bajó de golpe y volvió a su nivel normal: parece una falla (de la plataforma o del propio monitoreo), no un cierre de tiendas. Los datos no traen la causa."})
    hallazgos.append({"titulo": "Los domingos hay menos tiendas visibles, y parece su patrón normal",
                      "cifra": f"{(dom / sem - 1) * 100:.1f} % frente a entre semana".replace(".", ","),
                      "texto": "Los 2 domingos medidos quedaron por debajo, con una curva gradual y no una baja de golpe. Por eso cada día se compara con lo esperado para su tipo de día."})
    hallazgos.append({"titulo": "El lunes 2-feb tuvo menos tiendas visibles que un domingo",
                      "cifra": f"{(lun2 / sem - 1) * 100:.1f} % frente a un día entre semana normal".replace(".", ","),
                      "texto": "Hipótesis por confirmar: coincide con el festivo de la Constitución en México. Pero el lunes 9-feb también estuvo bajo (" + f"{(lun9 / sem - 1) * 100:.1f}".replace(".", ",") + " %), así que puede ser un efecto de los lunes. Con solo 2 lunes no se puede separar."})
    plan = [
        {"accion": "Alertar cuando la visibilidad caiga más de 30 % frente a lo esperado por 10 minutos", "responsable": "Equipo de monitoreo",
         "plazo": "48 horas", "cifra": hallazgos[0]["cifra"] if caida else "", "indicador": "Minutos desde la caída hasta la alerta"},
        {"accion": "Usar umbrales distintos para domingos y festivos, para no confundir el patrón normal con una falla", "responsable": "Equipo de monitoreo",
         "plazo": "30 días", "cifra": hallazgos[-1]["cifra"], "indicador": "Alertas falsas por semana"},
        {"accion": "Guardar tienda, ciudad y motivo en cada medición para saber qué tiendas caen y por qué", "responsable": "Datos y plataforma",
         "plazo": "30 días", "cifra": "Hoy solo hay un total por momento", "indicador": "% de caídas con causa identificada"},
    ]
    general = tabla(con, "meses", "Comparación por mes", """
        SELECT strftime(r.fecha, '%Y-%m') AS mes, count(*) AS dias_medidos, count(*) FILTER (WHERE completo) AS dias_completos,
               median(promedio_15_17) FILTER (WHERE completo AND tipo_dia = 'entre semana')::BIGINT AS nivel_normal, max(pico) AS pico,
               (SELECT count(*) FROM caidas c WHERE strftime(c.inicio, '%Y-%m') = strftime(r.fecha, '%Y-%m')) AS caidas_prolongadas,
               (SELECT count(*) FROM bajas_breves b WHERE strftime(b.inicio, '%Y-%m') = strftime(r.fecha, '%Y-%m')) AS bajas_breves
        FROM resumen_dia r GROUP BY strftime(r.fecha, '%Y-%m') ORDER BY 1""",
        ["Mes", "Días medidos", "Días completos", "Nivel normal de la tarde", "Pico", "Caídas prolongadas", "Bajas breves"])
    periodo = " a ".join(q(con, "SELECT strftime(min(momento), '%d-%m-%Y %H:%M'), strftime(max(momento), '%d-%m-%Y %H:%M') FROM mediciones")[0])
    respuesta = (f"En 11 días hubo {n_caidas} caída prolongada y {n_breves} bajas breves que se salen de lo normal. "
                 "Las bajas de cada noche y de los domingos son graduales y parecen parte del patrón normal.")
    return kpis, graficas, hallazgos, plan, periodo, respuesta, estados, general


# ---------------------------------------------------------------- principal
def main():
    carpeta = Path(sys.argv[1] if len(sys.argv) > 1 else RAIZ / "datos" / "crudo" / "csv")
    crudo, n_archivos = extraer(carpeta)
    perfil = [{"columna": "Archivos CSV", "tipo": "formato ancho", "nulos_pct": 0, "unicos": n_archivos, "ejemplo": "una fila, una columna cada 10 s"},
              {"columna": "metric (sf_metric)", "tipo": "texto", "nulos_pct": 0, "unicos": int(crudo["metrica"].nunique()), "ejemplo": crudo["metrica"].iloc[0]},
              {"columna": "Plot name", "tipo": "texto", "nulos_pct": 0, "unicos": int(crudo["grafica"].nunique()), "ejemplo": crudo["grafica"].iloc[0]},
              {"columna": "Valor (tiendas visibles)", "tipo": "entero", "nulos_pct": round(float(crudo["tiendas_visibles"].isna().mean() * 100), 2),
               "unicos": int(crudo["tiendas_visibles"].nunique()), "ejemplo": str(int(crudo["tiendas_visibles"].iloc[0]))}]
    reg = limpiar(crudo)
    BASE.parent.mkdir(parents=True, exist_ok=True)
    if BASE.exists():
        BASE.unlink()
    con = duckdb.connect(str(BASE))
    cargar(reg.df, con)
    kpis, graficas, hallazgos, plan, periodo, respuesta, estados, general = indicadores(con)
    datos = {
        "titulo": "Disponibilidad de tiendas: ¿patrón normal o posible falla?",
        "subtitulo": "Monitoreo sintético de tiendas visibles en la app (métrica synthetic_monitoring_visible_stores), cada 10 segundos",
        "fuente": f"{n_archivos} archivos CSV del monitoreo", "periodo": periodo,
        "generado": datetime.now().strftime("%d-%m-%Y %H:%M"),
        "general": general, "respuesta": respuesta, "estados": estados, "kpis": kpis, "graficas": graficas, "hallazgos": hallazgos, "plan": plan,
        "calidad": {"filas_crudas": reg.filas_crudas, "filas_finales": len(reg.df), "pasos": reg.pasos, "columnas": perfil},
        "construccion": {
            "arquitectura": [
                f"Extracción: {n_archivos} CSV exportados del monitoreo (formato ancho) pasados a formato largo, una fila por medición.",
                "Limpieza con registro: cada paso dice cuántas filas tocó y por qué (pestaña Calidad de datos).",
                "Carga a DuckDB: tablas mediciones, serie_5min, resumen_dia, caidas, bajas_breves y vacios.",
                "Lo esperado: mediana del mismo tramo de 5 minutos en los días completos del mismo tipo (entre semana, sábado, domingo).",
                "Caída prolongada: más de 30 % por debajo de lo esperado durante 10 minutos o más. Baja breve: más de 20 % bajo los minutos vecinos durante 3 minutos o más.",
                "Prueba de sensibilidad: con umbrales de 20, 25, 30 y 40 %, la caída del 10-feb aparece siempre. Con 25 % o menos también se marcaría casi todo el lunes 2-feb, que fue un día bajo de forma gradual.",
                "Limitación: solo hay 1 sábado (sin comparación posible) y 2 domingos; lo esperado mejora con más semanas de datos.",
                "Pregunta abierta para el equipo: la métrica llega a 6,2 millones; falta confirmar si cuenta tiendas únicas o combinaciones de tienda y zona.",
                "Tablero y backend del chatbot en un servidor de AWS creado con Terraform, con HTTPS e intercambio de claves poscuántico.",
            ],
            "ia": [
                "Claude Code como copiloto: exploración de los datos, código del ETL, del tablero y del chatbot, y revisión de cifras.",
                "Chatbot: el modelo traduce la pregunta a SQL de solo lectura sobre la base; el código ejecuta la consulta y la respuesta muestra el SQL usado.",
                "Regla de trabajo: la IA propone, el código calcula y yo verifico cada cifra contra su consulta.",
            ],
        },
    }
    SALIDA.write_text("window.DATOS = " + json.dumps(datos, ensure_ascii=False, default=str) + ";\n", encoding="utf-8")
    con.close()
    print(f"{reg.filas_crudas} filas crudas -> {len(reg.df)} mediciones · {len(graficas)} gráficas")
    for p in reg.pasos:
        print(f"  - {p['paso']}: {p['filas_afectadas']}")


if __name__ == "__main__":
    main()
