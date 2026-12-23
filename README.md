# Encuesta NPS Competitivo Banco Cuscatlán · Honduras 2026

Formulario web para entrevistas presenciales (tablet/celular), con funcionamiento sin conexión y sincronización a Supabase.
Réplica de la encuesta CX Bancos 2026 (`mateoonpractice/encuesta-bancos-esa-1226`, ver `docs/GUIA-REPLICAR.md` de ese repo).

- Formulario: https://npshon.gravitydatalabs.com/encuesta-nps-hon-2026/ (`?prueba=1` = modo prueba)
- Descarga de la base en Excel (con clave): `.../encuesta-nps-hon-2026/descargar.html`
- Seguimiento de campo (público, sin clave): `.../encuesta-nps-hon-2026/seguimiento.html` (`?prueba=1` = solo entrevistas de prueba)

## Estructura
- `encuesta-nps-hon-2026/cuestionario.json`: **fuente única** del cuestionario (generado con `herramientas/build.py`). La misma versión debe estar cargada en `public.nps_cuestionario`.
- `motor.js`: reglas de visibilidad, filtros de opciones y limpieza de respuestas ocultas (misma semántica que `privado.cumple` en SQL).
- `app.js`: formulario (rotación de opciones estable por entrevista, mínimo y máximo de marcadas, tipo número, preguntas que se recuerdan por día/equipo).
- `exportar.js` + `minixlsx.js` + `descargar.js`: Excel en el navegador (bases, diccionario, cuotas municipio × banco, avances).
- `seguimiento.html` + `seguimiento.js` + `avance.js`: completas por banco principal, encuestador y municipio contra la meta. Lee solo conteos (RPC `nps_seguimiento`).
- Base: comparte el proyecto Supabase de CX Bancos; todo lleva prefijo `nps_` (tablas `public.nps_cuestionario`, `public.nps_entrevistas`; RPC `nps_guardar_entrevista`, `nps_exportar_entrevistas`; `privado.nps_*`).
- Estados: `completa`, `incompleta`, `rechazo` (no acepta), `filtrada` (no califica en P1–P4).

## Pruebas
```
python3 herramientas/build.py encuesta-nps-hon-2026/cuestionario.json
node herramientas/perfiles.test.js encuesta-nps-hon-2026/cuestionario.json
node herramientas/avance.test.js
node herramientas/gen_sql_pruebas.js encuesta-nps-hon-2026/cuestionario.json > /tmp/pruebas.sql   # contra Postgres con esquema_completo.sql
```

## Cambiar el cuestionario
No cambiar códigos después de lanzar. Editar `build.py` subiendo `version`, regenerar, cargar la nueva versión en Supabase y marcarla `activo`, y subir `VERSION` en `sw.js`.
