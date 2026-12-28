"""Piezas del ETL: registro de limpieza y gráficas que guardan su SQL."""


class Registro:
    """Cada paso de limpieza queda con cuántas filas tocó y por qué (se muestra en el tablero)."""

    def __init__(self, df):
        self.df = df
        self.pasos = []
        self.filas_crudas = len(df)

    def paso(self, nombre, razon, funcion, contar=None):
        """contar(df_antes) -> filas que el paso corrige. Si no se da, se cuentan las filas quitadas."""
        antes = self.df
        afectadas = contar(antes) if contar else None
        self.df = funcion(antes)
        if afectadas is None:
            afectadas = len(antes) - len(self.df)
        self.pasos.append({"paso": nombre, "filas_afectadas": int(afectadas), "razon": razon})
        return self


def q(con, sql):
    return con.execute(sql).fetchall()


def grafica(con, id_, titulo, tipo, sql, formato="num", nota="", series_nombres=None):
    """Toda gráfica nace de una consulta: primera columna = etiqueta, demás columnas = series."""
    res = con.execute(sql)
    cols = [d[0] for d in res.description]
    filas = res.fetchall()
    etiquetas = [str(f[0]) for f in filas]
    series = []
    for j, c in enumerate(cols[1:], start=1):
        series.append({"nombre": (series_nombres or cols[1:])[j - 1], "datos": [None if f[j] is None else float(f[j]) for f in filas]})
    return {"id": id_, "titulo": titulo, "tipo": tipo, "etiquetas": etiquetas, "series": series,
            "formato": formato, "nota": nota, "sql": " ".join(sql.split())}
