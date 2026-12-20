// Genera el Excel desde un export JSON (prueba en Node): node prueba_excel.js export.json salida.xlsx
const fs = require("fs");
const { libro } = require("../encuesta-nps-hon-2026/minixlsx.js");
const { hojas } = require("../encuesta-nps-hon-2026/exportar.js");
const cuest = require("../encuesta-nps-hon-2026/cuestionario.json");
const datos = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
(async () => {
  const b = await libro(hojas(cuest, datos, "America/Tegucigalpa", true));
  fs.writeFileSync(process.argv[3], Buffer.from(await b.arrayBuffer()));
  console.log("ok", b.size);
})();
