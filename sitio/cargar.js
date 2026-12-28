// Vista previa de otro mes: lee los CSV en el navegador y aplica las mismas reglas del ETL. No envía ni guarda nada.
(function () {
  if (!window.DATOS) return;
  const $ = (id) => document.getElementById(id);
  const MESES = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const ENCABEZADO = /^\w{3} (\w{3}) (\d\d) (\d{4}) (\d\d):(\d\d):(\d\d) GMT([+-]\d{4})/;
  const num = (v) => Math.round(v).toLocaleString("es-CO");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fecha = (t, o) => new Date(t).toLocaleString("es-CO", { timeZone: "UTC", ...o }); // la hora del archivo se guarda como UTC para no moverla
  const mediana = (a) => { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const CINCO = 3e5, DIA = 864e5;
  let grafico = null;

  function leer(texto) {
    const [cab, fila] = texto.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")));
    if (!fila || cab[1] !== "metric (sf_metric)" || fila[1] !== "synthetic_monitoring_visible_stores") throw new Error("no tiene el formato del monitoreo");
    return cab.slice(4).map((c, i) => {
      const m = c.match(ENCABEZADO), v = fila[i + 4];
      if (!m || !/^\d+$/.test(v)) throw new Error("tiene una fecha o un valor que no se puede leer");
      if (m[7] !== "-0500") throw new Error("no está en hora de Colombia");
      return [Date.UTC(m[3], MESES[m[1]], m[2], m[4], m[5], m[6]), +v];
    });
  }

  function analizar(val) {
    const T = [...val.keys()].sort((a, b) => a - b), tramos = new Map(), ultimo = new Map();
    T.forEach((t) => {
      ultimo.set(Math.floor(t / DIA), t);
      if (!val.get(t)) return; // ceros: arranque o apagado del monitoreo
      const k = Math.floor(t / CINCO) * CINCO, x = tramos.get(k) || [0, 0];
      x[0] += val.get(t); x[1]++; tramos.set(k, x);
    });
    const completo = (t) => new Date(ultimo.get(Math.floor(t / DIA))).getUTCHours() >= 23;
    const tipo = (t) => { const d = new Date(t).getUTCDay(); return d === 0 ? "dom" : d === 6 ? "sab" : "sem"; };
    const serie = [...tramos].map(([t, [s, n]]) => ({ t, v: s / n })), grupos = {};
    serie.forEach((p) => { p.k = tipo(p.t) + (p.t % DIA); if (completo(p.t)) (grupos[p.k] ||= []).push(p.v); });
    const caidas = []; let act = null;
    serie.forEach((p) => {
      const g = grupos[p.k]; p.e = g && g.length >= 2 ? mediana(g) : null;
      const d = p.e >= 5e5 ? p.v / p.e - 1 : null;
      if (d !== null && d < -0.3) { if (act) { act.fin = p.t + CINCO; act.n++; act.min = Math.min(act.min, d); } else act = { ini: p.t, fin: p.t + CINCO, n: 1, min: d }; }
      else { if (act && act.n >= 2) caidas.push(act); act = null; }
    });
    if (act && act.n >= 2) caidas.push(act);
    return { T, serie, caidas, dias: ultimo.size, completos: [...ultimo.values()].filter(completo).length };
  }

  async function procesar(lista) {
    const archivos = [...lista].filter((f) => /\.csv$/i.test(f.name)), previa = $("previa");
    if (grafico) { grafico.destroy(); grafico = null; }
    if (!archivos.length) { previa.innerHTML = `<p class="aviso">Elija archivos que terminen en .csv. Si tiene un ZIP, descomprímalo primero.</p>`; return; }
    if (archivos.length > 1000 || archivos.reduce((a, f) => a + f.size, 0) > 6e7) { previa.innerHTML = `<p class="aviso">Son demasiados archivos. Cargue un mes a la vez (máximo 1.000 archivos o 60 MB).</p>`; return; }
    previa.innerHTML = `<p>Revisando ${num(archivos.length)} archivos…</p>`;
    const val = new Map(), malos = []; let repetidas = 0, conflictos = 0;
    for (const f of archivos) {
      try { for (const [t, v] of leer(await f.text())) { if (val.has(t)) { repetidas++; if (val.get(t) !== v) conflictos++; } else val.set(t, v); } }
      catch (e) { malos.push(`${f.name}: ${e.message}`); }
    }
    const avisoMalos = malos.length ? `<div class="aviso"><strong>${malos.length === 1 ? "Un archivo no se pudo usar." : num(malos.length) + " archivos no se pudieron usar."}</strong><br>${malos.slice(0, 3).map(esc).join("<br>")}${malos.length > 3 ? "<br>y otros más." : ""}</div>` : "";
    if (!val.size) { previa.innerHTML = avisoMalos; return; }
    const r = analizar(val), fmt = { day: "numeric", month: "long" }, hora = { hour: "numeric", minute: "2-digit" };
    const meses = [...new Set(r.T.map((t) => new Date(t).toISOString().slice(0, 7)))];
    const cargados = window.DATOS.general.filas.map((f) => f[0]), ya = meses.filter((m) => cargados.includes(m));
    const dato = (n, v, d) => `<div class="kpi"><div class="n">${n}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
    previa.innerHTML = avisoMalos +
      (ya.length ? `<p class="aviso">Estos datos incluyen un mes que ya está en el tablero.</p>` : "") +
      (conflictos ? `<p class="aviso"><strong>${num(conflictos)} mediciones repetidas tienen valores distintos.</strong> Se usó la primera; revise la exportación.</p>` : "") +
      `<h3>Vista previa: ${fecha(r.T[0], fmt)} a ${fecha(r.T[r.T.length - 1], { ...fmt, year: "numeric" })}</h3><div class="kpis">` +
      dato("Mediciones", num(val.size), `${num(repetidas)} repetidas quitadas`) + dato("Días", r.dias, `${r.completos} completos`) +
      dato("Pico", num(r.T.reduce((a, t) => Math.max(a, val.get(t)), 0)), "tiendas visibles") + dato("Caídas prolongadas", r.caidas.length, "misma regla del tablero") + `</div>` +
      (r.caidas.length ? `<div class="tarjeta"><table><thead><tr><th scope="col">Día</th><th scope="col">Desde</th><th scope="col">Hasta</th><th scope="col">Minutos</th><th scope="col">Caída máxima</th></tr></thead><tbody>${r.caidas.map((c) => `<tr><td>${fecha(c.ini, fmt)}</td><td>${fecha(c.ini, hora)}</td><td>${fecha(c.fin, hora)}</td><td>${c.n * 5}</td><td>${(c.min * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %</td></tr>`).join("")}</tbody></table></div>` : "") +
      `<div class="grafica"><h4>Tiendas visibles frente a lo esperado</h4><div class="lienzo"><canvas role="img" aria-label="Vista previa de tiendas visibles frente a lo esperado"></canvas></div><p class="nota">Para publicar este mes de forma permanente se ejecuta el ETL con sus archivos y se revisan los hallazgos.</p></div>`;
    const et = [], a = [], b = [];
    r.serie.forEach((p, i) => { if (i && p.t - r.serie[i - 1].t > 6e5) { et.push(""); a.push(null); b.push(null); } et.push(fecha(p.t, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })); a.push(p.v); b.push(p.e); });
    grafico = new Chart(previa.querySelector("canvas"), { type: "line", data: { labels: et, datasets: [
      { label: "Tiendas visibles", data: a, borderColor: "#1f3a5f", borderWidth: 2, pointRadius: 0 },
      { label: "Esperado", data: b, borderColor: "#777", borderDash: [6, 4], borderWidth: 2, pointRadius: 0 }] },
      options: { animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, plugins: { legend: { position: "bottom" } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } }, y: { beginAtZero: true, ticks: { callback: (v) => (v / 1e6).toLocaleString("es-CO") + " M" } } } } });
  }
  window.procesarCSV = procesar;
  $("archivos").addEventListener("change", (e) => { procesar(e.target.files); });
  const zona = $("zona");
  ["dragenter", "dragover"].forEach((x) => zona.addEventListener(x, (e) => { e.preventDefault(); zona.classList.add("encima"); }));
  ["dragleave", "drop"].forEach((x) => zona.addEventListener(x, (e) => { e.preventDefault(); zona.classList.remove("encima"); }));
  zona.addEventListener("drop", (e) => procesar(e.dataTransfer.files));
})();
