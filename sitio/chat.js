// Chat del tablero. Envía la pregunta al backend y muestra la respuesta con la consulta SQL y las filas que la sustentan.
(function () {
  if (!window.DATOS) return;
  const local = ["127.0.0.1", "localhost"].includes(location.hostname);
  const API = local ? "http://127.0.0.1:8000" : location.hostname === "datos.qoralabs.co" ? "" : "https://datos.qoralabs.co";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const panel = $("chat"), lista = $("chat-mensajes"), campo = $("chat-campo"), enviar = $("chat-enviar"), abrir = $("chat-abrir");
  const SUGERENCIAS = ["¿Cuándo hubo caídas y cuánto duraron?", "¿Los domingos hay menos tiendas visibles?", "¿Qué pasó el martes 10 de febrero?", "¿A qué hora hay más tiendas visibles?"];
  const historial = [];
  let ocupado = false;

  // Texto del modelo: se escapa todo y solo se permiten negritas y listas
  const formato = (t) => {
    const negrita = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    let html = "", enLista = false;
    t.split("\n").forEach((l) => {
      const item = l.match(/^\s*[-•]\s+(.*)/);
      if (item && !enLista) { html += "<ul>"; enLista = true; }
      if (!item && enLista) { html += "</ul>"; enLista = false; }
      if (item) html += `<li>${negrita(item[1])}</li>`;
      else if (l.trim()) html += `<p>${negrita(l)}</p>`;
    });
    return html + (enLista ? "</ul>" : "");
  };
  const celda = (v) => (v == null ? "Sin dato" : typeof v === "number" ? v.toLocaleString("es-CO", { maximumFractionDigits: 2 }) : esc(v));
  const evidencia = (cs) => cs.map((c, i) => `<details><summary>Ver el cálculo${cs.length > 1 ? " " + (i + 1) : ""}</summary><pre>${esc(c.sql)}</pre><div class="desliza"><table><thead><tr>${c.columnas.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${c.filas.map((f) => `<tr>${f.map((v) => `<td>${celda(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${c.total > c.filas.length ? `<small>Se muestran ${c.filas.length} de ${c.total} filas.</small>` : ""}</details>`).join("");

  const sello = (c) => !c || !c.total ? "" : c.comprobadas === c.total
    ? `<small class="sello">✓ ${c.total === 1 ? "La cifra coincide" : `Las ${c.total} cifras de tiendas coinciden`} con la base de datos</small>`
    : `<small class="sello revisar">${c.comprobadas} de ${c.total} cifras de tiendas coinciden con la base. Las demás las calculó o redondeó la IA: revíselas.</small>`;

  const burbuja = (clase, html) => {
    const d = document.createElement("div");
    d.className = "msj " + clase;
    d.innerHTML = html;
    lista.appendChild(d);
    d.scrollIntoView({ block: clase === "asistente" ? "start" : "end" });
    return d;
  };
  const sugerir = () => {
    const d = burbuja("sugerencias", SUGERENCIAS.map((s) => `<button type="button">${esc(s)}</button>`).join(""));
    d.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => preguntar(b.textContent)));
  };

  async function preguntar(texto) {
    texto = texto.trim();
    if (!texto || ocupado) return;
    ocupado = true; enviar.disabled = true; campo.value = "";
    lista.querySelector(".sugerencias")?.remove();
    burbuja("usuario", esc(texto));
    const espera = burbuja("espera", `Consultando los datos<span class="puntos" aria-hidden="true"><i></i><i></i><i></i></span>`);
    try {
      const r = await fetch(API + "/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pregunta: texto, historial: historial.slice(-6) }), signal: AbortSignal.timeout(90000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(typeof j.detail === "string" ? j.detail : "No se pudo responder. Intente de nuevo.");
      espera.remove();
      burbuja("asistente", formato(j.respuesta) + evidencia(j.consultas) + sello(j.cifras) + (j.de_memoria ? `<small class="mem">Respuesta guardada, con los mismos datos.</small>` : ""));
      historial.push({ rol: "usuario", texto }, { rol: "asistente", texto: j.respuesta.slice(0, 3000) });
    } catch (e) {
      espera.remove();
      const msj = e.name === "TimeoutError" ? "La respuesta tardó demasiado. Intente de nuevo." : e instanceof TypeError ? "No hay conexión con el asistente. El tablero sigue funcionando." : e.message;
      const d = burbuja("error", `<p>${esc(msj)}</p><button type="button">Reintentar</button>`);
      d.querySelector("button").addEventListener("click", () => { d.previousElementSibling?.remove(); d.remove(); preguntar(texto); });
    } finally {
      ocupado = false; enviar.disabled = false; campo.focus();
    }
  }

  const mostrar = (si) => {
    panel.hidden = !si; abrir.hidden = si; abrir.setAttribute("aria-expanded", si);
    document.body.classList.toggle("con-chat", si);
    (si ? campo : abrir).focus();
  };
  abrir.hidden = false;
  abrir.addEventListener("click", () => mostrar(true));
  $("chat-cerrar").addEventListener("click", () => mostrar(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) mostrar(false); });
  $("chat-forma").addEventListener("submit", (e) => { e.preventDefault(); preguntar(campo.value); });
  campo.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); preguntar(campo.value); } });
  const iniciar = () => {
    lista.innerHTML = ""; historial.length = 0;
    burbuja("asistente", "<p>Pregúnteme sobre la disponibilidad de tiendas del 1 al 11 de febrero de 2026. Cada respuesta incluye el cálculo que la sustenta.</p>");
    sugerir();
  };
  $("chat-nuevo").addEventListener("click", () => { if (!ocupado) { iniciar(); campo.focus(); } });
  iniciar();
})();
