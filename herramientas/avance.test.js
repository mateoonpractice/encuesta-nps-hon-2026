// Pruebas del resumen de seguimiento: node herramientas/avance.test.js
const assert = require("assert");
const { resumir } = require("../encuesta-nps-hon-2026/avance.js");
const { BANCOS_CUOTA, metaDe } = require("../encuesta-nps-hon-2026/exportar.js");
const cuest = require("../encuesta-nps-hon-2026/cuestionario.json");
const f = (encuestador, banco, n, x = {}) => ({ es_prueba: false, estado: "completa", dia: "2026-12-21", municipio: "2", banco, encuestador, n, ...x });
const filas = [f("Ana López", "1", 3), f("ana lopez", "2", 1), f("Beto Paz", "1", 2, { dia: "2026-12-20", municipio: "4" }),
  f("Carla Ruiz", null, 4, { estado: "rechazo" }), f("", null, 5, { estado: "incompleta", municipio: null }), f("QA", "1", 9, { es_prueba: true })];

const r = resumir(filas, {}, BANCOS_CUOTA);
assert.deepStrictEqual(r.estados, { completa: 6, incompleta: 5, rechazo: 4, filtrada: 0 });
assert.strictEqual(r.porBanco["1"], 5);
assert.deepStrictEqual(r.porPersona.map((p) => [p.nombre, p.total]), [["Ana López", 4], ["Beto Paz", 2], ["Carla Ruiz", 0]]);
assert.strictEqual(r.porPersona[0].bancos["2"], 1);
assert.strictEqual(r.porMunicipio["4"]["1"], 2);
assert.strictEqual(resumir(filas, { desde: "2026-12-21", hasta: "2026-12-21" }, BANCOS_CUOTA).estados.completa, 4);
assert.strictEqual(resumir(filas, { municipio: "4" }, BANCOS_CUOTA).estados.completa, 2);
assert.strictEqual(resumir(filas, { prueba: true }, BANCOS_CUOTA).estados.completa, 9);
assert.strictEqual(cuest.listas.MUNICIPIOS.reduce((t, m) => t + metaDe(m.codigo), 0) * BANCOS_CUOTA.length, 1078);
console.log("avance: OK");
