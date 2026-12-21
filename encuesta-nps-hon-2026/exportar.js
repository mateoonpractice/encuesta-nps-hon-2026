/* Arma las hojas del Excel a partir de las entrevistas (formato de la guía C §8). Sin dependencias del DOM. */
(() => {
  "use strict";
  const num = (s) => (s !== null && s !== undefined && s !== "" && /^-?\d+(\.\d+)?$/.test(String(s)) ? Number(s) : s);
  // Variables derivadas de este estudio
  const NPS = ["P6", "P15", "P16", "P17", "P18", "P33"];
  const T2B = ["P7", "P8_1", "P8_2", "P8_3", "P8_4", "P8_5", "P8_6", "P9", "P10", "P21_1", "P21_2", "P21_3", "P21_4", "P21_5"];
  const BANCOS_CUOTA = ["1", "2", "3", "4", "5", "6", "7"];   // banco principal (P4) con cuota
  const META = { "2": 45, "3": 45 };                            // por banco: Tegucigalpa y San Pedro Sula 45; el resto 16
  const grupoNps = (v) => (typeof v !== "number" ? "" : v <= 6 ? "Detractor" : v <= 8 ? "Pasivo" : "Promotor");

  function opcionesDe(q, cuest) {
    if (q.opciones) return q.opciones;
    if (q.opciones_de_lista) return cuest.listas[q.opciones_de_lista];
    const src = cuest.preguntas.find((x) => x.codigo === q.opciones_desde.pregunta);
    return opcionesDe(src, cuest);
  }

  // Columnas en orden del cuestionario: [{ col, etiquetaCol, valor(r) -> código, texto(r) -> etiqueta, dicc }]
  function columnas(cuest) {
    const cols = [];
    for (const q of cuest.preguntas) {
      const ops = q.tipo === "unica" || q.tipo === "multiple" ? opcionesDe(q, cuest) : [];
      const etq = (c) => (ops.find((o) => o.codigo === c) || {}).etiqueta ?? c;
      const filtro = q.mostrar_si ? JSON.stringify(q.mostrar_si) : "Todos";
      const base = { pregunta: q.codigo, texto: q.titulo, filtro };
      const txtCol = (o) => ({ col: `${q.codigo}_${o.codigo}_txt`, titulo: `${q.codigo}_${o.codigo}_txt. ${o.abre_texto}`,
        valor: (r) => (r[q.codigo + "__txt"] || {})[o.codigo] ?? "", texto: (r) => (r[q.codigo + "__txt"] || {})[o.codigo] ?? "",
        dicc: { ...base, tipo: "texto de opción", codigo: o.codigo, etiqueta: o.abre_texto } });
      if (q.tipo === "unica") {
        cols.push({ col: q.codigo, titulo: `${q.codigo}. ${q.titulo}`, valor: (r) => num(r[q.codigo] ?? ""), texto: (r) => (r[q.codigo] === undefined ? "" : etq(r[q.codigo])),
          dicc: ops.map((o) => ({ ...base, tipo: "única", codigo: o.codigo, etiqueta: o.etiqueta })) });
        for (const o of ops) if (o.abre_texto) cols.push(txtCol(o));
      } else if (q.tipo === "multiple") {
        for (const o of ops) {
          cols.push({ col: `${q.codigo}_${o.codigo}`, titulo: `${q.codigo}_${o.codigo}. ${o.etiqueta}`,
            valor: (r) => (r[q.codigo] === undefined ? "" : r[q.codigo].includes(o.codigo) ? 1 : 0),
            texto: (r) => (r[q.codigo] === undefined ? "" : r[q.codigo].includes(o.codigo) ? o.etiqueta : ""),
            dicc: { ...base, tipo: "múltiple (1 = marcó, 0 = no, vacío = no se preguntó)", codigo: o.codigo, etiqueta: o.etiqueta } });
          if (o.abre_texto) cols.push(txtCol(o));
        }
      } else if (q.tipo === "abierta") {
        for (let i = 1; i <= q.casillas; i++) cols.push({ col: `${q.codigo}_${i}`, titulo: `${q.codigo}_${i}. ${q.titulo}`,
          valor: (r) => (r[q.codigo] || [])[i - 1] || "", texto: (r) => (r[q.codigo] || [])[i - 1] || "",
          dicc: { ...base, tipo: `abierta, casilla ${i} de ${q.casillas}`, codigo: "", etiqueta: "" } });
      } else {
        const e = q.escala;
        cols.push({ col: q.codigo, titulo: `${q.codigo}. ${q.titulo}`, valor: (r) => (q.tipo === "escala" ? r[q.codigo] ?? "" : r[q.codigo] ?? ""),
          texto: (r) => (q.tipo === "escala" && e.etiquetas && r[q.codigo] !== undefined ? `${r[q.codigo]} ${e.etiquetas[r[q.codigo] - e.min]}` : r[q.codigo] ?? ""),
          dicc: { ...base, tipo: q.tipo === "escala" ? `escala ${e.min}–${e.max}` + (e.etiquetas ? ` (${e.etiquetas.map((x, i) => `${e.min + i} = ${x}`).join("; ")})` : ` (${e.min} = ${e.etiqueta_min}; ${e.max} = ${e.etiqueta_max})`) : q.tipo, codigo: "", etiqueta: "" } });
      }
    }
    // Variables derivadas
    for (const p of NPS) cols.push({ col: `${p}_GRUPO`, titulo: `${p}_GRUPO. Grupo NPS`, valor: (r) => grupoNps(r[p]), texto: (r) => grupoNps(r[p]),
      dicc: { pregunta: p, texto: "Grupo NPS derivado: 1–6 Detractor, 7–8 Pasivo, 9–10 Promotor", filtro: "Igual que " + p, tipo: "derivada", codigo: "", etiqueta: "" } });
    const t2b = (v) => { const n = Number(v); return v === undefined || v === "" || !(n >= 1 && n <= 5) ? "" : n >= 4 ? 1 : 0; };
    for (const p of T2B) cols.push({ col: `${p}_T2B`, titulo: `${p}_T2B. Top 2 Box (4 o 5)`, valor: (r) => t2b(r[p]), texto: (r) => ({ 1: "Sí", 0: "No" })[t2b(r[p])] ?? "",
      dicc: { pregunta: p, texto: "Top 2 Box derivado: 1 si respondió 4 o 5 (No aplica = vacío)", filtro: "Igual que " + p, tipo: "derivada", codigo: "", etiqueta: "" } });
    return cols;
  }

  function hojas(cuest, datos, zona, incluirPruebas) {
    const fecha = (iso) => (iso ? new Intl.DateTimeFormat("sv-SE", { timeZone: zona, dateStyle: "short", timeStyle: "medium" }).format(new Date(iso)) : "");
    const nombreEnc = (e) => String(e.respuestas.P48 || "").trim().replace(/\s+/g, " ");
    const ents = datos.entrevistas.filter((e) => incluirPruebas || !e.es_prueba).map((e) => ({ ...e, encuestador: nombreEnc(e) }));
    const cols = columnas(cuest);
    const meta = ["ID", "ENCUESTADOR", "ESTADO", "ES_PRUEBA", "FECHA_INICIO", "FECHA_FIN", "DURACION_SEG", "VERSION", "DISPOSITIVO"];
    const metaFila = (e) => [e.id, e.encuestador, e.estado, e.es_prueba ? 1 : 0, fecha(e.inicio), fecha(e.fin),
      e.inicio && e.fin ? Math.round((new Date(e.fin) - new Date(e.inicio)) / 1000) : "", e.version, e.dispositivo || ""];
    const base = { nombre: "Base (códigos)", columnas: [...meta, ...cols.map((c) => c.col)], filas: ents.map((e) => [...metaFila(e), ...cols.map((c) => c.valor(e.respuestas))]) };
    const etq = { nombre: "Base (etiquetas)", columnas: [...meta, ...cols.map((c) => c.titulo)], anchos: [...meta.map(() => 14), ...cols.map(() => 24)],
      filas: ents.map((e) => [...metaFila(e), ...cols.map((c) => c.texto(e.respuestas))]) };
    const dicc = { nombre: "Diccionario", columnas: ["Variable", "Pregunta", "Texto", "Tipo", "Código", "Etiqueta", "Se pregunta si"], anchos: [16, 10, 60, 30, 8, 45, 50], filas: [] };
    for (const c of cols) for (const d of [].concat(c.dicc)) dicc.filas.push([c.col, d.pregunta, d.texto, d.tipo, num(d.codigo), d.etiqueta, d.filtro]);
    // Avance (sin pruebas, salvo que se incluyan)
    const MUN = cuest.listas.MUNICIPIOS;
    const munEtq = Object.fromEntries(MUN.map((x) => [x.codigo, x.etiqueta]));
    const ESTADOS = ["completa", "incompleta", "rechazo", "filtrada"];
    const COLS = ["Completas", "Incompletas", "Rechazos", "Filtradas", "Total"];
    const tabla = (clave) => {
      const m = new Map();
      for (const e of ents) { const k = clave(e); const o = m.get(k) || Object.fromEntries(ESTADOS.map((x) => [x, 0])); o[e.estado]++; m.set(k, o); }
      return [...m.entries()].sort((a, b) => b[1].completa - a[1].completa).map(([k, o]) => [k, ...ESTADOS.map((x) => o[x]), ESTADOS.reduce((t, x) => t + o[x], 0)]);
    };
    const avLugar = { nombre: "Avance por municipio", columnas: ["Municipio", ...COLS], anchos: [28, 12, 12, 12, 12, 10],
      filas: tabla((e) => munEtq[e.respuestas.P47] || "(sin municipio)") };
    const avEnc = { nombre: "Avance por encuestador", columnas: ["Encuestador", ...COLS], anchos: [30, 12, 12, 12, 12, 10],
      filas: tabla((e) => e.encuestador || "(sin encuestador)") };
    const avDia = { nombre: "Avance por día", columnas: ["Día", ...COLS], anchos: [14, 12, 12, 12, 12, 10],
      filas: tabla((e) => fecha(e.inicio).slice(0, 10)).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) };
    // Cuotas: completas por municipio × banco principal, contra la meta de la muestra
    const p4 = cuest.preguntas.find((q) => q.codigo === "P4");
    const bEtq = (c) => (p4.opciones.find((o) => o.codigo === c) || {}).etiqueta || c;
    const comp = ents.filter((e) => e.estado === "completa");
    const cuota = { nombre: "Cuotas municipio x banco", anchos: [24, ...BANCOS_CUOTA.map(() => 14), 10, 10, 12],
      columnas: ["Municipio (completas / meta)", ...BANCOS_CUOTA.map(bEtq), "Total", "Meta", "% avance"], filas: [] };
    let tot = 0, totMeta = 0; const porBanco = Object.fromEntries(BANCOS_CUOTA.map((b) => [b, 0]));
    for (const m of MUN) {
      const meta = META[m.codigo] || 16; let fila = 0;
      const celdas = BANCOS_CUOTA.map((b) => { const n = comp.filter((e) => e.respuestas.P47 === m.codigo && e.respuestas.P4 === b).length; fila += n; porBanco[b] += n; return `${n} / ${meta}`; });
      tot += fila; totMeta += meta * BANCOS_CUOTA.length;
      cuota.filas.push([m.etiqueta, ...celdas, fila, meta * BANCOS_CUOTA.length, Math.round((fila / (meta * BANCOS_CUOTA.length)) * 100) / 100]);
    }
    const metaBanco = MUN.reduce((t, m) => t + (META[m.codigo] || 16), 0);
    cuota.filas.push(["Total", ...BANCOS_CUOTA.map((b) => `${porBanco[b]} / ${metaBanco}`), tot, totMeta, Math.round((tot / totMeta) * 100) / 100]);
    return [base, etq, dicc, cuota, avLugar, avEnc, avDia];
  }
  const metaDe = (municipio) => META[municipio] || 16;   // meta por banco en ese municipio
  const api = { hojas, columnas, BANCOS_CUOTA, metaDe };
  if (typeof module !== "undefined") module.exports = api;
  if (typeof window !== "undefined") window.Exportar = api;
})();
