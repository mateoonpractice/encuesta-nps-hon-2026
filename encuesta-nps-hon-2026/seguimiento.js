(() => {
  "use strict";
  const C = window.CONFIG, { BANCOS_CUOTA, metaDe } = window.Exportar;
  const $ = (id) => document.getElementById(id);
  const PRUEBA = new URLSearchParams(location.search).get("prueba") === "1";
  const GUARDADA = C.PREFIJO + "clave_seguimiento";
  const CADA_MS = 5 * 60 * 1000;
  let clave = "", datos = null, cuest = null, ultimaCarga = 0, cargando = false;

  const n = (x) => x.toLocaleString("en-US");   // coma de miles, como se usa en Honduras
  const dia = (d) => new Intl.DateTimeFormat("sv-SE", { timeZone: C.ZONA }).format(d);
  const haceDias = (k) => dia(new Date(Date.now() - k * 864e5));
  const hora = (iso) => new Intl.DateTimeFormat("es-HN", { timeZone: C.ZONA, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const el = (tag, txt, clase) => { const e = document.createElement(tag); if (txt !== undefined) e.textContent = txt; if (clase) e.className = clase; return e; };
  const suma = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const banco = (c) => cuest.preguntas.find((q) => q.codigo === "P4").opciones.find((o) => o.codigo === c).etiqueta;
  const corto = (c) => banco(c).split(" - ")[0].replace(/^Banco (de )?/, "");

  async function pedir(p_clave) {
    let r;
    try {
      r = await fetch(C.SUPABASE_URL + "/rest/v1/rpc/" + C.RPC_SEGUIMIENTO, {
        method: "POST", headers: { apikey: C.SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_clave }) });
    } catch { throw new Error("Sin conexión."); }
    const d = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(d && d.message === "clave_incorrecta" ? "Clave incorrecta." : "No se pudo cargar el avance. Intente de nuevo."),
      { clave: !!d && d.message === "clave_incorrecta" });
    return d;
  }

  function medidor(caja, valor, meta) {
    const relleno = caja.firstElementChild || caja.appendChild(el("div"));
    relleno.style.width = Math.min(100, meta ? (valor / meta) * 100 : 0) + "%";
    return caja;
  }
  function fila(celdas, titulo = "td") {
    const tr = el("tr");
    celdas.forEach((c, i) => {
      if (c instanceof Node) return tr.append(c);
      const e = el(i ? titulo : "th", typeof c === "number" ? n(c) : c, c === 0 ? "cero" : "");
      if (!i || titulo === "th") e.scope = titulo === "th" ? "col" : "row";
      tr.append(e);
    });
    return tr;
  }
  function tabla(id, encabezado, filas, pie) {
    const h = el("thead"), b = el("tbody"), f = el("tfoot");
    h.append(fila(encabezado, "th"));
    if (filas.length) b.append(...filas);
    else { const td = el("td", "Todavía no hay entrevistas con este filtro.", "vacio"); td.colSpan = encabezado.length; const tr = el("tr"); tr.append(td); b.append(tr); }
    if (pie && filas.length) f.append(pie);
    $(id).replaceChildren(h, b, f);
  }

  function pintar() {
    const per = $("periodo").value, mun = $("municipio").value;
    const [desde, hasta] = { todo: ["", ""], hoy: [haceDias(0), haceDias(0)], ayer: [haceDias(1), haceDias(1)], 7: [haceDias(6), haceDias(0)] }[per];
    const r = window.Avance.resumir(datos.filas, { prueba: PRUEBA, desde, hasta, municipio: mun }, BANCOS_CUOTA);
    const conMeta = per === "todo";   // la meta es de todo el campo, no de un día
    const muns = cuest.listas.MUNICIPIOS.filter((m) => !mun || m.codigo === mun);
    const metaBanco = muns.reduce((t, m) => t + metaDe(m.codigo), 0), metaTotal = metaBanco * BANCOS_CUOTA.length;
    const total = r.estados.completa;

    $("completas").textContent = n(total);
    const pct = (total / metaTotal) * 100;
    $("de-meta").textContent = conMeta ? `de ${n(metaTotal)} (${total && pct < 1 ? "menos de 1" : Math.floor(pct)}%)` : "";
    $("medidor").hidden = !conMeta;
    medidor($("medidor"), total, metaTotal);
    $("otros").replaceChildren(...[["incompleta", "incompletas"], ["rechazo", "rechazos"], ["filtrada", "filtradas"]].map(([k, t]) => {
      const d = el("div"); d.append(el("dt", t), el("dd", n(r.estados[k]))); return d; }));

    const mayor = Math.max(1, ...Object.values(r.porBanco));
    tabla("t-banco", ["Banco principal", el("th", undefined, "barra-celda"), "Completas", ...(conMeta ? ["Meta", "Faltan"] : [])],
      BANCOS_CUOTA.map((b) => {
        const v = r.porBanco[b], td = el("td", undefined, "barra-celda");
        td.append(medidor(el("div", undefined, "medidor"), v, conMeta ? metaBanco : mayor));
        return fila([banco(b), td, el("td", n(v), "fuerte"), ...(conMeta ? [metaBanco, Math.max(0, metaBanco - v)] : [])]);
      }),
      fila(["Total", el("td", undefined, "barra-celda"), total, ...(conMeta ? [metaTotal, BANCOS_CUOTA.reduce((t, b) => t + Math.max(0, metaBanco - r.porBanco[b]), 0)] : [])]));

    const cols = BANCOS_CUOTA.map(corto);
    tabla("t-persona", ["Encuestador", "Total", ...cols],
      r.porPersona.map((p) => fila([p.nombre, el("td", n(p.total), "fuerte"), ...BANCOS_CUOTA.map((b) => p.bancos[b])])),
      fila(["Total", total, ...BANCOS_CUOTA.map((b) => r.porBanco[b])]));

    const celda = (v, meta) => (conMeta ? `${n(v)} / ${n(meta)}` : v);
    tabla("t-municipio", ["Municipio", "Total", ...cols],
      muns.map((m) => {
        const v = r.porMunicipio[m.codigo] || Object.fromEntries(BANCOS_CUOTA.map((b) => [b, 0]));
        return fila([m.etiqueta, el("td", String(celda(suma(v), metaDe(m.codigo) * BANCOS_CUOTA.length)), "fuerte"), ...BANCOS_CUOTA.map((b) => celda(v[b], metaDe(m.codigo)))]);
      }),
      fila(["Total", celda(total, metaTotal), ...BANCOS_CUOTA.map((b) => celda(r.porBanco[b], metaBanco))]));

    const ultima = (datos.ultima || {})[PRUEBA ? "prueba" : "real"];
    $("hora").textContent = `Actualizado: ${hora(ultimaCarga)}` + (ultima ? ` · Última entrevista recibida: ${hora(ultima)}` : "");
  }

  async function cargar(nueva) {
    if (cargando) return;
    cargando = true;
    $("entrar").disabled = $("actualizar").disabled = true;
    $("contenido").classList.add("cargando");
    $("msg").textContent = $("aviso").textContent = "";
    try {
      const d = await pedir(nueva);
      if (!cuest) {
        const c = await fetch("cuestionario.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject())).catch(() => { throw new Error("No se pudo cargar el cuestionario. Intente de nuevo."); });
        for (const m of c.listas.MUNICIPIOS) { const o = el("option", m.etiqueta); o.value = m.codigo; $("municipio").append(o); }
        cuest = c;
      }
      datos = d; clave = nueva; ultimaCarga = Date.now();
      sessionStorage.setItem(GUARDADA, clave);
      $("entrada").hidden = true; $("tablero").hidden = false;
      pintar();
    } catch (e) {
      if (e.clave) { sessionStorage.removeItem(GUARDADA); clave = ""; $("entrada").hidden = false; $("tablero").hidden = true; }
      $(clave ? "aviso" : "msg").textContent = e.message + (clave ? " Se muestran los últimos datos recibidos." : "");
    } finally {
      cargando = false;
      $("entrar").disabled = $("actualizar").disabled = false;
      $("contenido").classList.remove("cargando");
    }
  }

  const refrescar = () => { if (clave && !document.hidden && Date.now() - ultimaCarga >= CADA_MS) cargar(clave); };
  $("aviso-prueba").hidden = !PRUEBA;
  $("entrada").addEventListener("submit", (ev) => { ev.preventDefault(); cargar($("clave").value); });
  $("actualizar").addEventListener("click", () => cargar(clave));
  $("periodo").addEventListener("change", pintar);
  $("municipio").addEventListener("change", pintar);
  document.addEventListener("visibilitychange", refrescar);
  setInterval(refrescar, 30 * 1000);
  const guardada = sessionStorage.getItem(GUARDADA);
  if (guardada) cargar(guardada);
})();
