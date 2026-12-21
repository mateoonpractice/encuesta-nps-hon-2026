/* Resume los conteos de nps_seguimiento para la página de seguimiento. Sin dependencias del DOM. */
(() => {
  "use strict";
  const ESTADOS = ["completa", "incompleta", "rechazo", "filtrada"];
  // El nombre se escribe a mano: "Ana López", "ana lopez" y "ANA  LOPEZ" son la misma persona.
  const clavePersona = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  // filtro: { prueba, desde, hasta, municipio }; bancos: códigos con cuota
  function resumir(filas, filtro, bancos) {
    const fs = filas.filter((f) => f.es_prueba === !!filtro.prueba && (!filtro.desde || f.dia >= filtro.desde) && (!filtro.hasta || f.dia <= filtro.hasta)
      && (!filtro.municipio || f.municipio === filtro.municipio));
    const cero = () => Object.fromEntries(bancos.map((b) => [b, 0]));
    const estados = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
    const porBanco = cero(), porMunicipio = {}, personas = new Map();
    for (const f of fs) {
      estados[f.estado] += f.n;
      const k = clavePersona(f.encuestador), completa = f.estado === "completa";
      if (k || completa) {
        const p = personas.get(k) || { total: 0, bancos: cero(), nombres: {} };
        p.nombres[f.encuestador] = (p.nombres[f.encuestador] || 0) + f.n;
        if (completa) { p.total += f.n; p.bancos[f.banco] += f.n; }
        personas.set(k, p);
      }
      if (completa) {
        porBanco[f.banco] += f.n;
        (porMunicipio[f.municipio] ||= cero())[f.banco] += f.n;
      }
    }
    const porPersona = [...personas.values()].map((p) => ({ total: p.total, bancos: p.bancos,
      nombre: Object.entries(p.nombres).sort((a, b) => b[1] - a[1])[0][0] || "(sin nombre)" }))
      .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
    return { estados, porBanco, porMunicipio, porPersona };
  }
  const api = { resumir, clavePersona };
  if (typeof module !== "undefined") module.exports = api;
  if (typeof window !== "undefined") window.Avance = api;
})();
