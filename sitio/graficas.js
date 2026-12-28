// Gráficas del tablero con Apache ECharts. Reciben los datos ya calculados; aquí solo se dibujan.
(function () {
  const AZUL = "#1f4e8c", GRIS = "#8792a2", ROJO = "#cf3a2f", AMBAR = "#c77700", LINEA = "#e8ecf0", TEXTO = "#4a5361";
  const num = (v) => Math.round(v).toLocaleString("es-CO");
  const mill = (v) => (v === 0 ? "0" : (v / 1e6).toLocaleString("es-CO") + " M");
  const fecha = (t, o) => new Date(t).toLocaleString("es-CO", { timeZone: "UTC", ...o }); // las horas del archivo se tratan como UTC para no moverlas
  const hora = (t) => fecha(t, { hour: "numeric", minute: "2-digit" });
  const base = { animationDuration: 500, useUTC: true, textStyle: { fontFamily: "-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif", color: TEXTO } };
  const globo = { backgroundColor: "#fff", borderColor: "#d5dbe2", padding: [10, 12], textStyle: { color: "#111", fontSize: 13 }, extraCssText: "box-shadow:0 6px 20px rgba(20,35,60,.12);border-radius:8px" };
  const punto = (c) => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c};margin-right:7px"></span>`;
  const degradado = (c, a) => new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: c + a }, { offset: 1, color: c + "05" }]);

  function crear(el, titulo) {
    const g = echarts.init(el, null, { renderer: "canvas" });
    el.setAttribute("role", "img"); el.setAttribute("aria-label", titulo);
    new ResizeObserver(() => el.clientWidth && g.resize()).observe(el);
    return g;
  }

  // puntos: [{t, v, e}] cada 5 min · eventos: [{ini, fin, tipo, pct, min}]
  function serie(g, puntos, eventos, unDia) {
    const real = [], esp = [];
    puntos.forEach((p, i) => {
      if (i && p.t - puntos[i - 1].t > 6e5) { real.push([puntos[i - 1].t + 3e5, null]); esp.push([puntos[i - 1].t + 3e5, null]); } // sin medición, sin línea
      real.push([p.t, p.v]); esp.push([p.t, p.e]);
    });
    const ini = puntos.length ? puntos[0].t : 0, fin = puntos.length ? puntos[puntos.length - 1].t : 1;
    const enVista = eventos.filter((x) => x.fin > ini && x.ini < fin);
    const largas = enVista.filter((x) => x.tipo === "Prolongada"), breves = enVista.filter((x) => x.tipo === "Breve");
    const pct = (x) => x.pct.toLocaleString("es-CO") + " %";
    g.setOption({
      ...base,
      grid: { left: 52, right: 20, top: 58, bottom: 74 },
      legend: { top: 0, left: 0, icon: "roundRect", itemWidth: 16, itemHeight: 4, itemGap: 20, textStyle: { color: TEXTO }, data: ["Tiendas visibles", "Esperado"] },
      tooltip: { ...globo, trigger: "axis", axisPointer: { lineStyle: { color: "#b6c0cc" } }, formatter: (ps) => {
        const t = ps[0].axisValue, v = ps.find((p) => p.seriesIndex === 0)?.value[1], e = ps.find((p) => p.seriesIndex === 1)?.value[1];
        if (v == null) return `${fecha(t, { weekday: "long", day: "numeric", month: "short" })}, ${hora(t)}<br>Sin medición`;
        const d = e ? (v / e - 1) * 100 : null;
        return `<div style="color:${TEXTO};margin-bottom:4px">${fecha(t, { weekday: "long", day: "numeric", month: "short" })}, ${hora(t)}</div>${punto(AZUL)}Visibles: <b>${num(v)}</b>${e ? `<br>${punto(GRIS)}Esperado: <b>${num(e)}</b><br>Diferencia: <b style="color:${d < -20 ? ROJO : "#111"}">${d > 0 ? "+" : ""}${d.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %</b>` : ""}`;
      } },
      xAxis: { type: "time", min: ini, max: fin, minInterval: unDia ? 36e5 : 864e5, ...(!unDia && fin - ini < 14 * 864e5 ? { maxInterval: 864e5 } : {}), axisLine: { lineStyle: { color: "#cfd6de" } }, axisTick: { show: false }, splitLine: { show: !unDia, lineStyle: { color: LINEA } },
        axisLabel: { color: TEXTO, hideOverlap: true, formatter: (t) => (new Date(t).getUTCHours() + new Date(t).getUTCMinutes() ? hora(t) : fecha(t, { weekday: "short", day: "numeric" }).replace(",", "")) } },
      yAxis: { type: "value", min: 0, splitNumber: 4, axisLabel: { color: TEXTO, formatter: mill }, splitLine: { lineStyle: { color: LINEA } } },
      dataZoom: [{ type: "slider", height: 22, bottom: 14, borderColor: "transparent", backgroundColor: "#f1f4f7", fillerColor: "rgba(31,78,140,.10)", handleStyle: { color: "#fff", borderColor: AZUL }, moveHandleSize: 0, dataBackground: { lineStyle: { color: "#a9b8ca" }, areaStyle: { color: "#d8e0ea" } }, selectedDataBackground: { lineStyle: { color: AZUL }, areaStyle: { color: "#b9cbe2" } }, labelFormatter: (t) => fecha(t, { day: "numeric", month: "short", hour: "numeric" }), brushSelect: false }],
      series: [
        { name: "Tiendas visibles", type: "line", showSymbol: false, data: real, z: 3, lineStyle: { width: 2, color: AZUL }, itemStyle: { color: AZUL }, areaStyle: { color: degradado(AZUL, "40") }, emphasis: { disabled: true },
          markArea: { silent: true, itemStyle: { color: "rgba(207,58,47,.13)" }, label: { show: true, position: "top", distance: 8, color: ROJO, fontWeight: 600, fontSize: 12 },
            data: largas.map((x) => [{ xAxis: x.ini, name: unDia ? `Caída de ${x.min} min (${pct(x)})` : pct(x) }, { xAxis: x.fin }]) },
          markPoint: { symbol: "circle", symbolSize: 11, itemStyle: { color: "#fff", borderColor: AMBAR, borderWidth: 3 }, label: { show: true, position: unDia ? "right" : "bottom", distance: 7, color: "#8a5200", fontWeight: 600, fontSize: 12, formatter: (p) => p.name },
            data: breves.map((x) => { const c = puntos.filter((p) => p.t + 3e5 > x.ini && p.t < x.fin).reduce((a, b) => (b.v < a.v ? b : a)); return { name: unDia ? `Baja de ${x.min} min (${pct(x)})` : pct(x), coord: [c.t, c.v] }; }) } },
        { name: "Esperado", type: "line", showSymbol: false, data: esp, z: 2, lineStyle: { width: 1.5, type: [5, 4], color: GRIS }, itemStyle: { color: GRIS }, emphasis: { disabled: true } },
      ],
    }, true);
  }

  // Mapa de calor: un renglón por día, una columna por hora
  function mapa(g, filas, alElegir) {
    const dias = [...new Set(filas.map((f) => f[0]))].sort().reverse(), horas = [...new Set(filas.map((f) => f[1]))].sort((a, b) => a - b);
    const nom = (d) => fecha(Date.parse(d + "T00:00Z"), { weekday: "short", day: "numeric" }).replace(",", "");
    const nomH = (h) => (h % 12 || 12) + (h < 12 ? " a. m." : " p. m.");
    g.setOption({
      ...base, grid: { left: 58, right: 12, top: 8, bottom: 82 },
      tooltip: { ...globo, formatter: (p) => `${nom(dias[p.value[1]])}, ${nomH(horas[p.value[0]])}<br>${p.value[2] == null ? "Sin comparación" : `<b>${p.value[2] > 0 ? "+" : ""}${p.value[2].toLocaleString("es-CO")} %</b> frente a lo esperado`}` },
      xAxis: { type: "category", data: horas.map(nomH), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: TEXTO, fontSize: 11 } },
      yAxis: { type: "category", data: dias.map(nom), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: TEXTO } },
      visualMap: { min: -40, max: 40, calculable: false, orient: "horizontal", left: "center", bottom: 4, itemWidth: 12, itemHeight: 190, text: ["40 % más", "40 % menos"], textStyle: { color: TEXTO }, inRange: { color: ["#b3261e", "#e58a7c", "#f6ddd7", "#eef1f4", "#d3e0ef", "#8fb0d6", "#1f4e8c"] }, outOfRange: { color: "#dcdfe3" } },
      series: [{ type: "heatmap", data: filas.filter((f) => f[2] != null).map((f) => [horas.indexOf(f[1]), dias.indexOf(f[0]), f[2]]), itemStyle: { borderColor: "#fff", borderWidth: 3, borderRadius: 5 },
        label: { show: true, fontSize: 11, color: "#111", formatter: (p) => (p.value[2] <= -20 ? Math.round(p.value[2]) + " %" : "") }, emphasis: { itemStyle: { borderColor: "#111", borderWidth: 1 } } }],
    });
    // texto blanco sobre las celdas más oscuras
    const s = g.getOption().series[0]; g.setOption({ series: [{ data: s.data.map((v) => ({ value: v, label: v[2] <= -35 ? { color: "#fff", fontWeight: 700 } : {} })) }] });
    if (alElegir) g.on("click", (p) => p.value && alElegir(dias[p.value[1]]));
  }

  function lineas(g, etiquetas, series) {
    const col = [AZUL, "#7a5ea8", "#2f8f7f"];
    g.setOption({ ...base, color: col, grid: { left: 52, right: 18, top: 40, bottom: 30 },
      legend: { top: 0, left: 0, icon: "roundRect", itemWidth: 16, itemHeight: 4, itemGap: 20, textStyle: { color: TEXTO } },
      tooltip: { ...globo, trigger: "axis", formatter: (ps) => `<div style="color:${TEXTO};margin-bottom:4px">${ps[0].axisValue}</div>` + ps.filter((p) => p.value != null).map((p) => `${punto(p.color)}${p.seriesName}: <b>${num(p.value)}</b>`).join("<br>") },
      xAxis: { type: "category", boundaryGap: false, data: etiquetas, axisLine: { lineStyle: { color: "#cfd6de" } }, axisTick: { show: false }, axisLabel: { color: TEXTO, hideOverlap: true } },
      yAxis: { type: "value", splitNumber: 4, axisLabel: { color: TEXTO, formatter: mill }, splitLine: { lineStyle: { color: LINEA } } },
      series: series.map((s, i) => ({ name: s.nombre, type: "line", data: s.datos, showSymbol: false, smooth: 0.25, lineStyle: { width: 2.5 }, areaStyle: i ? undefined : { color: degradado(AZUL, "26") }, emphasis: { focus: "series" } })) });
  }

  function barras(g, etiquetas, datos, nombre, graves) {
    g.setOption({ ...base, grid: { left: 12, right: 12, top: 28, bottom: 44 },
      tooltip: { ...globo, trigger: "item", formatter: (p) => `${p.name.replace("\n", " ")}<br>${nombre}: <b>${num(p.value)}</b>` },
      xAxis: { type: "category", data: etiquetas.map((e) => e.slice(6, 9) + "\n" + +e.slice(0, 2)), axisLine: { lineStyle: { color: "#cfd6de" } }, axisTick: { show: false }, axisLabel: { color: TEXTO, interval: 0, lineHeight: 16 } },
      yAxis: { type: "value", show: false, min: 0 },
      series: [{ type: "bar", barMaxWidth: 38, data: datos.map((v, i) => ({ value: v, itemStyle: { color: graves.includes(etiquetas[i].slice(0, 2)) ? ROJO : "#8fb0d6", borderRadius: [5, 5, 0, 0] } })), label: { show: true, position: "top", color: "#111", fontSize: 12, formatter: (p) => (p.value / 1e6).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " M" } }] });
  }
  window.Graficas = { crear, serie, mapa, lineas, barras };
})();
