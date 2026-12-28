// Dibuja el tablero a partir de window.DATOS (lo genera etl/etl_disponibilidad.py). No tiene cifras propias.
(function () {
  const D = window.DATOS;
  const $ = (id) => document.getElementById(id);
  if (!D) {
    document.title = "Prueba técnica";
    $("titulo").textContent = "Prueba técnica";
    $("subtitulo").textContent = "El tablero se publicará aquí.";
    document.querySelector("nav").style.display = "none";
    document.querySelectorAll(".vista").forEach((v) => (v.style.display = "none"));
    return;
  }
  const num = (v, d = 0) => (v == null ? "Sin dato" : Number(v).toLocaleString("es-CO", { maximumFractionDigits: d, minimumFractionDigits: d }));
  const fmt = (v, f) => {
    if (v == null) return "Sin dato";
    if (f === "pct") return num(v, 1) + " %";
    if (f === "cop") return Math.abs(v) >= 1e6 ? num(v / 1e6, 1) + " M pesos" : num(v) + " pesos";
    if (f === "min") return num(v, 1) + " min";
    return num(v);
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  document.title = D.titulo;
  $("titulo").textContent = D.titulo;
  $("subtitulo").textContent = D.subtitulo || "";
  $("meta").textContent = `Fuente: ${D.fuente} · Período: ${D.periodo} · Actualizado: ${D.generado}`;
  $("pie").textContent = "Cada cifra sale de una consulta SQL sobre el almacén; la consulta se puede ver debajo de cada gráfica.";

  const G = D.general;
  $("tabla-meses").innerHTML = `<table><thead><tr>${G.columnas.map((c, i) => `<th scope="col"${i ? ' class="num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${G.filas.map((f) => `<tr>${f.map((v, i) => (i ? `<td class="num">${num(v)}</td>` : `<th scope="row">${esc(new Date(v + "-15T12:00:00").toLocaleDateString("es-CO", { month: "long", year: "numeric" }))}</th>`)).join("")}</tr>`).join("")}</tbody></table><details><summary>Ver la consulta SQL</summary><pre>${esc(G.sql)}</pre></details>`;
  $("respuesta").textContent = D.respuesta || "";
  const CLASE = { "Caída prolongada": "grave", "Baja breve": "breve", "Día bajo": "bajo", Normal: "normal" };
  $("franja").innerHTML = (D.estados || []).map((e) => `<button type="button" class="dia ${CLASE[e.estado] || "neutro"}" data-dia="${e.fecha}" aria-pressed="false"><b>${esc(e.dia.slice(0, 3))} ${+e.fecha.slice(8)}</b><span>${esc(e.estado)}</span><small>${esc(e.detalle)}</small></button>`).join("");
  $("kpis").innerHTML = D.kpis.map((k) => `<div class="kpi"><div class="n">${esc(k.nombre)}</div><div class="v">${fmt(k.valor, k.formato)}</div><div class="d">${esc(k.detalle)}</div></div>`).join("");
  $("hallazgos").innerHTML = (D.hallazgos || []).map((h) => `<div class="hallazgo"><h3>${esc(h.titulo)}</h3><span class="c">${esc(h.cifra)}</span><div>${esc(h.texto)}</div></div>`).join("");

  const tabla = (cols, filas) => `<table><thead><tr>${cols.map((c) => `<th>${esc(c[1])}</th>`).join("")}</tr></thead><tbody>${filas.map((f) => `<tr>${cols.map((c) => `<td class="${c[2] || ""}">${c[3] ? c[3](f[c[0]]) : esc(f[c[0]])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  $("tabla-plan").innerHTML = tabla([["accion", "Acción"], ["responsable", "Responsable"], ["plazo", "Plazo"], ["cifra", "Cifra que la respalda"], ["indicador", "Cómo se mide"]], D.plan || []);
  const C = D.calidad;
  $("resumen-calidad").textContent = `Se recibieron ${num(C.filas_crudas)} filas y quedaron ${num(C.filas_finales)} después de la limpieza (${num(C.filas_crudas - C.filas_finales)} quitadas). Ninguna cifra se inventó: lo que no se pudo corregir con certeza se quitó o se marcó como "Sin dato".`;
  $("tabla-pasos").innerHTML = tabla([["paso", "Paso"], ["filas_afectadas", "Filas", "num", (v) => num(v)], ["razon", "Por qué"]], C.pasos);
  $("tabla-columnas").innerHTML = tabla([["columna", "Columna"], ["tipo", "Tipo"], ["nulos_pct", "% vacíos", "num", (v) => num(v, 2)], ["unicos", "Valores únicos", "num", (v) => num(v)], ["ejemplo", "Ejemplo"]], C.columnas);
  $("arquitectura").innerHTML = D.construccion.arquitectura.map((p) => `<li>${esc(p)}</li>`).join("");
  $("ia").innerHTML = D.construccion.ia.map((p) => `<li>${esc(p)}</li>`).join("");

  // Gráficas
  const nodo = {};
  D.graficas.forEach((g) => {
    const caja = document.createElement("div");
    const esTabla = g.id === "caidas";
    caja.className = "grafica" + (["serie", "mapa", "caidas"].includes(g.id) ? " ancha" : "");
    const celda = (v) => (typeof v === "number" ? `<td class="num">${num(v, Number.isInteger(v) ? 0 : 1)}</td>` : `<td>${esc(v)}</td>`);
    const cuerpo = esTabla
      ? `<div class="desliza"><table><thead><tr>${g.columnas.map((c, i) => `<th scope="col"${typeof g.filas[0]?.[i] === "number" ? ' class="num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${g.filas.map((f) => `<tr>${f.map(celda).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<div class="lienzo l-${g.id}"></div>`;
    caja.innerHTML = `<h3>${esc(g.titulo)}</h3>${cuerpo}${g.nota ? `<p class="nota">${esc(g.nota)}</p>` : ""}<details><summary>Ver la consulta SQL</summary><pre>${esc(g.sql)}</pre></details>`;
    (["serie", "mapa"].includes(g.id) ? $("principal") : $("graficas")).appendChild(caja);
    if (!esTabla) nodo[g.id] = { g, chart: Graficas.crear(caja.querySelector(".lienzo"), `${g.titulo}. ${g.nota || ""}`) };
  });
  const aTiempo = (e) => Date.parse(e.replace(" ", "T") + "Z");
  const eventos = D.graficas.find((g) => g.id === "caidas").filas.map((f) => {
    const dia = f[1].slice(6, 10) + "-" + f[1].slice(3, 5) + "-" + f[1].slice(0, 2);
    return { tipo: f[0], ini: aTiempo(dia + " " + f[1].slice(11)), fin: aTiempo(dia + " " + f[2]), min: f[3], pct: f[5] };
  });
  const graves = (D.estados || []).filter((e) => e.estado === "Caída prolongada").map((e) => e.fecha.slice(8));
  Graficas.lineas(nodo.patron.chart, nodo.patron.g.etiquetas, nodo.patron.g.series);
  Graficas.barras(nodo.dias.chart, nodo.dias.g.etiquetas, nodo.dias.g.series[0].datos, "Promedio de 3 a 5 p. m.", graves);
  Graficas.mapa(nodo.mapa.chart, nodo.mapa.g.filas, (dia) => { $("f-dia").value = dia; $("f-dia").dispatchEvent(new Event("change")); $("franja").scrollIntoView({ behavior: "smooth" }); });

  // Filtros: recalculan la serie y las métricas de la selección con los datos de 5 minutos
  {
    const { g, chart } = nodo.serie;
    const puntos = g.etiquetas.map((e, i) => ({ dia: e.slice(0, 10), hora: +e.slice(11, 13), etiqueta: e, v: g.series.map((s) => s.datos[i]) }));
    const dias = [...new Set(puntos.map((p) => p.dia))];
    const nombreDia = (d) => new Date(d + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "short" });
    $("f-dia").innerHTML = `<option value="">Todos los días</option>` + dias.map((d) => `<option value="${d}">${nombreDia(d)}</option>`).join("");
    $("f-desde").innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${String(h).padStart(2, "0")}:00</option>`).join("");
    $("f-hasta").innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h + 1}">${String(h + 1).padStart(2, "0")}:00</option>`).join("");
    const cuando = (e) => new Date(e.replace(" ", "T")).toLocaleString("es-CO", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const limpiar = () => { $("f-dia").value = ""; $("f-desde").value = "0"; $("f-hasta").value = "24"; };
    const aplicar = () => {
      const dia = $("f-dia").value, desde = +$("f-desde").value, hasta = +$("f-hasta").value;
      const sel = puntos.filter((p) => (!dia || p.dia === dia) && p.hora >= desde && p.hora < hasta);
      Graficas.serie(chart, sel.map((p) => ({ t: aTiempo(p.etiqueta), v: p.v[0], e: p.v[1] })), eventos, !!dia);
      document.querySelectorAll(".dia").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dia === dia)));
      if (!sel.length) { $("seleccion").textContent = "No hay mediciones en esa selección. El monitoreo no mide de 12:06 a 6:11 a. m."; return; }
      const max = sel.reduce((a, b) => (b.v[0] > a.v[0] ? b : a)), min = sel.reduce((a, b) => (b.v[0] < a.v[0] ? b : a));
      const suma = (j, f = sel) => f.reduce((a, p) => a + (p.v[j] || 0), 0);
      const comparables = sel.filter((p) => p.v[1] != null);
      const caida = sel.filter((p) => p.v[2] != null).length * 5;
      const dato = (n, v, d) => `<div><span>${n}</span><b>${v}</b><small>${d}</small></div>`;
      $("seleccion").innerHTML =
        dato("Promedio de la selección", num(suma(0) / sel.length), "tiendas visibles") +
        dato("Máximo", num(max.v[0]), cuando(max.etiqueta)) + dato("Mínimo", num(min.v[0]), cuando(min.etiqueta)) +
        dato("Frente a lo esperado", comparables.length ? num((suma(0, comparables) / suma(1, comparables) - 1) * 100, 1) + " %" : "Sin comparación", comparables.length ? "mismo tipo de día y hora" : "solo se midió un sábado") +
        dato("Tiempo en caída prolongada", caida + " min", caida ? "revisar con soporte" : "sin caídas prolongadas");
    };
    ["f-dia", "f-desde", "f-hasta"].forEach((id) => $(id).addEventListener("change", aplicar));
    document.querySelectorAll(".dia").forEach((b) => b.addEventListener("click", () => { $("f-dia").value = $("f-dia").value === b.dataset.dia ? "" : b.dataset.dia; aplicar(); }));
    $("f-limpiar").addEventListener("click", () => { limpiar(); aplicar(); });
    limpiar(); aplicar();
  }

  // Pestañas: clic, flechas del teclado y enlace directo (#plan)
  const pests = [...document.querySelectorAll(".pest")];
  const ver = (id, foco) => {
    pests.forEach((x) => { const si = x.dataset.v === id; x.classList.toggle("activa", si); x.setAttribute("aria-selected", si); x.tabIndex = si ? 0 : -1; if (si && foco) x.focus(); });
    document.querySelectorAll(".vista").forEach((v) => v.classList.toggle("activa", v.id === id));
  };
  pests.forEach((b, i) => {
    b.id = "p-" + b.dataset.v; b.setAttribute("aria-controls", b.dataset.v);
    const v = $(b.dataset.v); v.setAttribute("role", "tabpanel"); v.setAttribute("aria-labelledby", b.id);
    const ir = (x, f) => { ver(x.dataset.v, f); history.replaceState(null, "", "#" + x.dataset.v); window.scrollTo({ top: 0 }); };
    b.addEventListener("click", () => ir(b));
    b.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); ir(pests[(i + d + pests.length) % pests.length], true); } });
  });
  ver(pests.some((x) => "#" + x.dataset.v === location.hash) ? location.hash.slice(1) : "resumen");
  if (location.hash) window.addEventListener("load", () => setTimeout(() => window.scrollTo(0, 0)));
})();
