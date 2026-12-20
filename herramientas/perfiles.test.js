// Perfiles de prueba del NPS Competitivo HON 2026: verifica qué preguntas se muestran y cómo termina.
const path = require("path");
const { ruta, opcionesVisibles } = require("../encuesta-nps-hon-2026/motor.js");
const cuest = require(path.resolve(process.argv[2]));
const todos = cuest.preguntas.map((q) => q.codigo);
const rango = (a, b) => todos.slice(todos.indexOf(a), todos.indexOf(b) + 1);
const ok = { ACEPTA: "1", P1: "97", P2: "1" };
const perfiles = {
  A_cuscatlan_principal: { r: { ...ok, P3: ["1", "2"], P4: "1", P6: 5, P9: 2, P10: 2, P14: ["1", "2", "3", "4"], P15: 10, P16: 7, P17: 3, P18: 9,
      P19: ["1", "2", "3", "4", "5"], P21_1: 2, P21_2: 5, P21_3: 3, P21_4: 4, P21_5: 1 },
    si: ["P5", "I1_9", "I2", "P6_1", "P9_1", "P11", "P12", "P13", "P15_3", "P16_2", "P17_1", "P18_3", "P20", "P22", "P25", "P26", "P29", "P30", "P40", "P42", "P46_3", "P47", "P48"],
    no: ["P6_2", "P6_3", "P15_1", "P15_2", "P23", "P24", "P27", "P28", "P31", ...rango("P32", "P39")] },
  B_bac_con_cuscatlan_secundario: { r: { ...ok, P3: ["1", "2", "3"], P4: "2", P6: 9, P9: 5, P10: 5, P14: ["2"], P16: 8, P19: ["3"], P21_3: 4, P32: "1", P33: 9 },
    si: ["P6_3", "P16", "P16_2", "P21_3", "P27", "P32", "P33", "P33_3", "P35", "P39"],
    no: ["P6_1", "P9_1", "P11", "P12", "P13", "P15", "P17", "P18", "P20", "P21_1", "P26", "P33_1", "P34", "P36", "P37", "P38"] },
  C_no_cliente_considera_no: { r: { ...ok, P3: ["3"], P4: "3", P6: 7, P14: ["1"], P15: 6, P19: ["97"], P34: "1", P36: "2", P37: "2" },
    si: ["P6_2", "P15_1", "P32", "P34", "P35", "P36", "P37", "P38", "P39", "P40"],
    no: ["P33", "P20", ...rango("P21_1", "P31")], fin: null },
  D_no_conoce: { r: { ...ok, P3: ["5", "7"], P4: "5", P32: "7", P33: 3, P34: "2" },
    si: ["P32", "P33", "P33_1", "P34", "P40", "P41"], no: ["P35", "P36", "P37", "P38", "P39"] },
  E_filtro_profesion: { r: { ...ok, P1: "2" }, si: ["ACEPTA", "P1", "P47", "P48"], no: todos.filter((c) => !["ACEPTA", "P1", "P47", "P48"].includes(c)), fin: "filtrada" },
  F_principal_fuera_de_los_7: { r: { ...ok, P3: ["1", "8"], P4: "8" }, si: ["P4", "P47"], no: ["P5", "I1_1", "P6"], fin: "filtrada" },
  G_ninguno_P3: { r: { ...ok, P3: ["97"] }, si: ["P3", "P48"], no: ["P4"], fin: "filtrada" },
  H_no_tiene_productos: { r: { ...ok, P2: "2" }, si: ["P2", "P47"], no: ["P3"], fin: "filtrada" },
  I_rechazo: { r: { ACEPTA: "2" }, si: ["ACEPTA", "P47", "P48"], no: todos.filter((c) => !["ACEPTA", "P47", "P48"].includes(c)), fin: "rechazo" },
};
let fallas = 0;
for (const [n, p] of Object.entries(perfiles)) {
  const { visibles, fin } = ruta(cuest, { ...p.r });
  const vis = visibles.map((q) => q.codigo);
  for (const c of p.si) if (!vis.includes(c)) { console.log(n, "debería mostrar", c); fallas++; }
  for (const c of p.no) if (vis.includes(c)) { console.log(n, "NO debería mostrar", c); fallas++; }
  if ("fin" in p && fin !== p.fin) { console.log(n, "estado", fin, "esperado", p.fin); fallas++; }
  console.log(`Perfil ${n}: ${vis.length} preguntas visibles${fin ? " · termina " + fin : ""}`);
}
const idx = Object.fromEntries(cuest.preguntas.map((q) => [q.codigo, q]));
const ov = (c, r) => opcionesVisibles(idx[c], r, cuest.listas, idx).map((o) => o.codigo).join();
const esp = (c, r, e) => { const v = ov(c, r); if (v !== e) { console.log(c, "opciones", v, "esperado", e); fallas++; } };
esp("P4", { P3: ["2", "1", "98"] }, "1,2,98");
esp("P32", { P3: ["1", "2", "3"], P4: "2" }, "1,3,97");
esp("P32", { P3: ["3"], P4: "3" }, "97");
esp("P12", { P4: "1" }, "2,3,4,5,6,7,8,9,10,11,98");
// Limpieza: cambiar P4 a Cuscatlán borra el módulo de evaluación Cuscatlán
const r = { ...perfiles.B_bac_con_cuscatlan_secundario.r, P35: ["a", "b"], P39: ["x", ""] };
r.P4 = "1"; ruta(cuest, r);
if (r.P32 || r.P33 || r.P35 || r.P39) { console.log("Limpieza falló"); fallas++; }
console.log(fallas ? `${fallas} FALLAS` : "Todas las pruebas pasaron");
process.exit(fallas ? 1 : 0);
