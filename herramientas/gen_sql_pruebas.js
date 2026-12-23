// Genera SQL que envía perfiles a guardar_entrevista y casos que deben fallar. Salida: filas "caso|t".
const path = require("path");
const { autollenar } = require("./autollenar.js");
const cuest = require(path.resolve(process.argv[2]));
const ok0 = { ACEPTA: "1", P1: "97", P2: "1" };
const perfiles = {
  A: { r: { ...ok0, P3: ["1", "2"], P4: "1", P6: 5, P9: 2, P10: 2, P14: ["1", "2", "3", "4", "98"], P15: 10, P16: 7, P17: 3, P18: 9,
      P19: ["1", "2", "3", "4", "5"], P21_1: 2, P21_2: 5, P21_3: 3, P21_4: 4, P21_5: 1, P30: ["4", "98"] }, estado: "completa" },
  B: { r: { ...ok0, P3: ["1", "2", "3"], P4: "2", P6: 9, P9: 5, P10: 5, P14: ["2"], P16: 8, P19: ["3"], P21_3: 4, P32: "1", P33: 9 }, estado: "completa" },
  C: { r: { ...ok0, P3: ["3"], P4: "3", P6: 7, P14: ["1"], P15: 6, P19: ["97"], P34: "1", P36: "2", P37: "2", P40: ["99"] }, estado: "completa" },
  D: { r: { ...ok0, P3: ["5", "7", "98"], P4: "5", P32: "7", P33: 3, P34: "2", _omitir_P46_1: 1, _omitir_P46_2: 1, _omitir_P46_3: 1 }, estado: "completa" },
  E: { r: { ...ok0, P1: "2" }, estado: "filtrada" },
  F: { r: { ...ok0, P3: ["1", "8"], P4: "8" }, estado: "filtrada" },
  G: { r: { ACEPTA: "2" }, estado: "rechazo" },
};
const q = (s) => "'" + JSON.stringify(s).replace(/'/g, "''") + "'::jsonb";
const id = () => require("crypto").randomUUID();
const env = (r, estado, extra = {}) => ({ id: id(), version: cuest.version, estado, es_prueba: true, inicio: "2026-12-20T16:00:00Z", fin: "2026-12-20T16:20:00Z", respuestas: r, ...extra });
const out = [];
// Con --bloque: un solo script que falla con excepción si algún caso no da lo esperado (para correrlo en Supabase vía http_get).
const BLOQUE = process.argv.includes("--bloque");
const ok = (nombre, e, esperado) => out.push(BLOQUE
  ? `do $$ declare v text; begin v := public.nps_guardar_entrevista(${q(e)}); if v <> '${esperado}' then raise exception 'FALLA ${nombre}: dio %', v; end if; end $$;`
  : `select '${nombre}' caso, public.nps_guardar_entrevista(${q(e)}) = '${esperado}' as ok;`);
const malo = (nombre, e, error) => out.push(`do $$ begin perform public.nps_guardar_entrevista(${q(e)}); raise exception 'NO FALLÓ: ${nombre}'; exception when others then if sqlerrm not like '${error}%' then raise exception '${nombre}: esperaba ${error}, dio %', sqlerrm; end if; end $$; ` + (BLOQUE ? "" : ` select '${nombre}' caso, true as ok;`));
const R = {};
for (const [k, p] of Object.entries(perfiles)) {
  const a = autollenar(cuest, p.r); R[k] = a.r;
  if ((a.fin || "completa") !== p.estado) throw new Error(`perfil ${k}: motor da ${a.fin}`);
  ok("perfil " + k, env(R[k], p.estado), p.estado);
}
// Pausada en una entrevista ya filtrada (sin P47/P48) y luego terminada con el mismo id
const par = env({ ACEPTA: "1", P1: "1" }, "incompleta");
ok("pausada tras filtro", par, "incompleta");
ok("misma entrevista cerrada", { ...par, estado: "filtrada", respuestas: R.E }, "filtrada");
ok("reenvío de cerrada", { ...par, estado: "filtrada", respuestas: R.E }, "filtrada");
// Casos que deben fallar
ok("P5 con 2 opciones", env({ ...R.A, P5: ["1", "2"] }, "completa"), "completa");
malo("P5 con 3 opciones", env({ ...R.A, P5: ["1", "2", "3"] }, "completa"), "sobran_opciones: P5");
malo("P4 no marcado en P3", env({ ...R.B, P4: "5" }, "completa"), "opcion_invalida: P4");
malo("P32 igual al principal", env({ ...R.B, P32: "2" }, "completa"), "opcion_invalida: P32");
malo("P12 igual al principal", env({ ...R.A, P12: "1" }, "completa"), "opcion_invalida: P12");
malo("edad 17", env({ ...R.A, P42: 17 }, "completa"), "numero_invalido: P42");
malo("edad 61", env({ ...R.A, P42: 61 }, "completa"), "numero_invalido: P42");
malo("correo inválido", env({ ...R.A, P46_3: "sin-arroba" }, "completa"), "texto_invalido: P46_3");
malo("celular con letras", env({ ...R.A, P46_2: "9999abcd" }, "completa"), "telefono_invalido: P46_2");
malo("fantasma P9_1 con P9=5", env({ ...R.B, P9_1: ["x"] }, "completa"), "respuesta_en_pregunta_oculta: P9_1");
malo("NPS 0 fuera de escala", env({ ...R.A, P6: 0 }, "completa"), "numero_invalido: P6");
malo("Otro sin texto P3", env({ ...R.D, P3__txt: {} }, "completa"), "falta_texto: P3_98");
malo("P19 Ninguno combinado", env({ ...R.C, P19: ["1", "97"] }, "completa"), "opcion_invalida: P19");
malo("filtrada sin encuestador", env((({ P48, ...x }) => x)(R.E), "filtrada"), "falta_respuesta: P48");
malo("filtrada con respuesta posterior", env({ ...R.E, P2: "1" }, "filtrada"), "respuesta_en_pregunta_oculta: P2");
ok("completa que debía ser filtrada", env(R.E, "completa"), "filtrada");
malo("estado inválido", env(R.B, "terminada"), "estado_invalido");
malo("pregunta inventada", env({ ...R.B, PX: "1" }, "completa"), "pregunta_desconocida");
console.log(out.join("\n"));
