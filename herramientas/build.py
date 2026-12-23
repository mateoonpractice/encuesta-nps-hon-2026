"""Genera cuestionario.json del NPS Competitivo Banco Cuscatlán Honduras 2026 (desde el Word, escrito a mano)."""
import json, sys

def has(p, *v): return {"p": p, "op": "en", "valores": [str(x) for x in v]}
def nothas(p, *v): return {"p": p, "op": "no_en", "valores": [str(x) for x in v]}
def ge(p, v): return {"p": p, "op": "mayor_igual", "valor": v}
def le(p, v): return {"p": p, "op": "menor_igual", "valor": v}
def AND(*r): return {"todas": list(r)}
def OR(*r): return {"alguna": list(r)}
def ops(*pares, **kw):
    out = []
    for p in pares:
        c, e = p[0], p[1]
        o = {"codigo": str(c), "etiqueta": e}
        if len(p) > 2: o.update(p[2])
        out.append(o)
    return out
OTRO = {"abre_texto": "Especifique"}
EXC = {"exclusiva": True}

BANCOS = ["Banco Cuscatlán", "BAC - Banco de América Central", "Davivienda", "BANPAÍS", "Atlántida", "Banco de Occidente",
          "FICOHSA", "Banco Promerica", "LAFISE", "FICENSA", "Azteca", "BANRURAL", "POPULAR", "BANCA FE", "Banco Honduras"]
B = [(i + 1, n) for i, n in enumerate(BANCOS)]
PIPE_BANCO = {str(i + 1): n for i, n in enumerate(BANCOS)}
P4 = {"{P4}": PIPE_BANCO}

Q = []
def add(codigo, seccion, tipo, titulo, **kw):
    q = {"codigo": codigo, "seccion": seccion, "tipo": tipo, "titulo": titulo, "obligatoria": True}
    q.update(kw); Q.append(q)

NPS = {"min": 1, "max": 10, "etiqueta_min": "No lo recomendaría", "etiqueta_max": "Lo recomendaría totalmente"}
INSISTIR2 = "Encuestador, insistir 2 veces más: ¿Algo más? ¿Algo más?"
def nps(codigo, seccion, titulo, cond, piping, t_det, t_pas, t_pro):
    add(codigo, seccion, "escala", titulo, escala=NPS, piping=piping, **({"mostrar_si": cond} if cond else {}),
        instruccion="RU. 9 y 10 = alta recomendación; 7 y 8 = neutros; 1 a 6 = baja recomendación.")
    for suf, t, c in (("_1", t_det, le(codigo, 6)), ("_2", t_pas, AND(ge(codigo, 7), le(codigo, 8))), ("_3", t_pro, ge(codigo, 9))):
        add(codigo + suf, seccion, "abierta", t, casillas=3, casillas_obligatorias=1, instruccion=INSISTIR2, mostrar_si=c, piping=piping)

S0, S1, S2, S3, S4, S5, S6, S7, S8 = ("Introducción", "Filtros", "Asociación de atributos", "Customer Experience - Institucional",
    "NPS - Productos", "CSAT - Canales de atención", "Evaluación Banco Cuscatlán", "Consumo de medios", "Demográficos")
FIL = "filtrada"

add("ACEPTA", S0, "unica", "¿La persona acepta la entrevista?",
    texto_previo="Buenos días/tardes. Somos Marketing Plus, empresa de estudios de mercado. Estamos realizando un estudio sobre la experiencia bancaria, su opinión es muy importante para nosotros. Garantizamos total confidencialidad, no le solicitaremos datos sensibles como números de cuenta o contraseñas.\n\nCon su participación, estará contribuyendo a mejorar los servicios bancarios y la atención que usted y otros clientes reciben.",
    instruccion="No se pregunta: marque si la persona acepta participar.",
    opciones=ops((1, "Sí acepta"), (2, "No acepta")), terminar_si=has("ACEPTA", 2), estado_si_termina="rechazo")
add("P1", S1, "unica", "¿Podría indicarme si usted trabaja en alguna de las siguientes profesiones o industrias?",
    instruccion="Leer opciones. RU.", opciones=ops((1, "Investigación de mercado"), (2, "Bancos y/o financieras"), (97, "Ninguna de las anteriores")),
    terminar_si=has("P1", 1, 2), estado_si_termina=FIL)
add("P2", S1, "unica", "¿Posee productos financieros/bancarios? (productos como cuenta de ahorro, tarjetas de débito y/o crédito, préstamos, depósitos a plazo, entre otros)",
    instruccion="RU.", opciones=ops((1, "Sí"), (2, "No")), terminar_si=has("P2", 2), estado_si_termina=FIL)
add("P3", S1, "multiple", "¿Con cuáles bancos posee productos financieros?", instruccion="RM.", rotar=True,
    opciones=ops(*B, (97, "Ninguno", EXC), (98, "Otro", OTRO)), terminar_si=has("P3", 97), estado_si_termina=FIL)
add("P4", S1, "unica", "¿Cuál es su banco principal?, es decir, con el que posee la mayoría de productos y realiza la mayoría de sus transacciones.",
    instruccion="RU. Solo se muestran los bancos marcados en P3.", opciones=ops(*B, (98, "Otro banco (el mencionado en P3)")),
    opciones_desde={"pregunta": "P3", "modo": "marcadas"}, autocompletar_si_una=True,
    terminar_si=has("P4", *range(8, 16), 98), estado_si_termina=FIL)
add("P5", S1, "multiple", "¿Por qué {P4} es su banco principal?", piping=P4, rotar=True, max_marcadas=2,
    instruccion="Encuestador: NO leer opciones. RM, elegir solo dos opciones.",
    opciones=ops((1, "Recomendación familiares / amigos"), (2, "Promociones / Beneficios"), (3, "Mejores tasas de interés"),
                 (4, "Facilidad para adquirir productos"), (5, "Experiencia digital"), (6, "Buena atención"), (7, "Es donde cancelan mi salario"),
                 (8, "Red de agencias"), (9, "Red de ATM's"), (10, "Seguridad / Confianza"), (11, "Mejores beneficios en productos"),
                 (12, "Es donde realizo la mayoría de mis transacciones"), (13, "Horarios de operación"), (98, "Otro", OTRO)))

ATR = ["Mejor atención al cliente", "Es el mejor banco del país", "El banco con la mejor APP móvil", "Mejores beneficios en productos",
       "Procesos más rápidos y simples", "Tasas más competitivas", "Mejor publicidad", "Marca que amo", "Marca en la que puedo confiar"]
for i, a in enumerate(ATR, 1):
    kw = {"texto_previo": "En general, pensando en las marcas de banco que conoce y de las siguientes frases que le voy a leer, me gustaría que me mencionara ¿cuál banco asocia a cada una de ellas?"} if i == 1 else {}
    add(f"I1_{i}", S2, "unica", f"¿Cuál banco asocia con: «{a}»?", rotar=True,
        instruccion="RU. Puede responder Ninguno o No sé.",
        opciones=ops(*B[:7], (98, "Otro", OTRO), (97, "Ninguno"), (99, "No sé")), **kw)
add("I2", S2, "abierta", "Si tuviera que describir con 2 palabras (adjetivos calificativos) a {P4}, ¿cuáles serían?", piping=P4,
    instruccion="Respuesta espontánea.", casillas=2, casillas_obligatorias=2)

nps("P6", S3, "Con respecto a su experiencia con {P4}, ¿qué tan probable es que recomiende los productos y servicios a sus familiares y amigos?", None, P4,
    "¿Por qué no recomendaría {P4}?", "¿Qué tendría que hacer {P4} para que usted le brinde una nota de 9 o 10 y esté totalmente dispuesto a recomendarlo?",
    "¿Por qué está totalmente dispuesto a recomendar {P4}?")
add("P7", S3, "escala", "En una escala del 1 al 5, donde 1 es nada satisfecho y 5 muy satisfecho, ¿qué tan satisfecho se siente con los productos y servicio brindado por {P4}?",
    piping=P4, instruccion="RU.", escala={"min": 1, "max": 5, "etiqueta_min": "Nada satisfecho", "etiqueta_max": "Muy satisfecho"})
for i, a in enumerate(["Atención y amabilidad del personal", "Promociones/descuentos en comercios", "Experiencia digital (App y sitio web)",
                       "Rapidez en la atención", "Asesoramiento en productos", "Facilidad para adquirir productos"], 1):
    add(f"P8_{i}", S3, "unica", f"En una escala del 1 al 5, donde 1 es muy insatisfecho y 5 muy satisfecho, ¿cómo calificaría su nivel de satisfacción con «{a}» de su banco principal {{P4}}?",
        piping=P4, instruccion="RU. Leer el atributo.", ocultar_codigos=True,
        opciones=ops((1, "1 · Muy insatisfecho"), (2, "2"), (3, "3"), (4, "4"), (5, "5 · Muy satisfecho"), (99, "No aplica", {"no_leer": True})))
add("P9", S3, "escala", "En una escala del 1 al 5, donde 1 es muy difícil y 5 muy fácil, ¿qué tan fácil es que {P4} resuelva sus consultas, gestiones y/o problemas?",
    piping=P4, instruccion="RU.", escala={"min": 1, "max": 5, "etiqueta_min": "Muy difícil", "etiqueta_max": "Muy fácil"})
add("P9_1", S3, "abierta", "¿Qué inconvenientes/problemas ha tenido con el banco que se le ha dificultado solventar?", instruccion="Respuesta espontánea.",
    casillas=1, casillas_obligatorias=1, mostrar_si=le("P9", 3))
add("P10", S3, "escala", "¿Qué tan probable es que continúe siendo cliente de {P4}? En una escala del 1 al 5, donde 1 es muy improbable y 5 muy probable.",
    piping=P4, instruccion="RU.", escala={"min": 1, "max": 5, "etiqueta_min": "Muy improbable", "etiqueta_max": "Muy probable"})
add("P11", S3, "abierta", "¿Por qué razón dio esa calificación?", instruccion="Encuestador, insistir 1 vez más: ¿Algo más?",
    casillas=2, casillas_obligatorias=1, mostrar_si=le("P10", 3))
add("P12", S3, "unica", "¿A cuál banco se cambiaría?", instruccion="RU. No se muestra su banco principal.", mostrar_si=le("P10", 3),
    opciones=ops(*B[:11], (98, "Otro", OTRO)), ocultar_marcadas_en={"pregunta": "P4", "excepto": []})
add("P13", S3, "abierta", "¿Por qué se pasaría a {P12}?", piping={"{P12}": {**PIPE_BANCO, "98": "ese banco"}},
    casillas=1, casillas_obligatorias=1, mostrar_si=le("P10", 3))

PROD = [(1, "Cuenta ahorro / corriente"), (2, "Tarjeta de crédito"), (3, "Crédito / préstamo"), (4, "Certificados de depósito / Depósito a plazos")]
add("P14", S4, "multiple", "De los productos que le leeré, ¿podría indicarme cuáles posee con {P4}?", piping=P4, instruccion="Leer opciones. RM.",
    opciones=ops(*PROD, (98, "Otro", OTRO)))
for cod, (k, art, nom) in zip(["P15", "P16", "P17", "P18"], [(1, "la", "cuenta de ahorro/corriente"), (2, "la", "tarjeta de crédito"),
                                                             (3, "su", "crédito/préstamo"), (4, "sus", "certificados de depósito / depósito a plazo")]):
    nps(cod, S4, f"Con respecto a su experiencia con {art} {nom} de {{P4}}, ¿qué tan probable es que recomiende el producto a sus familiares y amigos?",
        has("P14", k), P4, f"¿Por qué no recomendaría {nom} de {{P4}}?",
        f"¿Qué tendría que mejorar {{P4}} de {nom} para que usted le brinde una nota de 9 o 10 y esté totalmente dispuesto a recomendarlo?",
        f"¿Por qué está totalmente dispuesto a recomendar {nom} de {{P4}}?")

CAN = [(1, "Agencias"), (2, "Call Center"), (3, "WhatsApp"), (4, "Redes sociales (FB Messenger, X, Instagram)"), (5, "Aplicación móvil bancaria (App móvil)")]
add("P19", S5, "multiple", "En los últimos 3 meses, ¿ha hecho uso de alguno de los canales de atención que le leeré a continuación?", instruccion="Leer opciones. RM.",
    opciones=ops(*CAN, (97, "Ninguno", {"exclusiva": True, "no_leer": True})))
add("P20", S5, "unica", "¿A través de cuál red social fue su último contacto?", mostrar_si=has("P19", 4), instruccion="RU.",
    opciones=ops((1, "FB Messenger"), (2, "X (Twitter)"), (3, "Instagram")))
CS = {"min": 1, "max": 5, "etiqueta_min": "Nada satisfecho", "etiqueta_max": "Muy satisfecho"}
for k, n in [(1, "su experiencia visitando las agencias"), (2, "el Call Center"), (3, "WhatsApp"), (4, "las redes sociales ({P20})"),
             (5, "su experiencia de uso de la aplicación móvil bancaria (App móvil)")]:
    pip = dict(P4); 
    if k == 4: pip["{P20}"] = {"1": "FB Messenger", "2": "X", "3": "Instagram"}
    add(f"P21_{k}", S5, "escala", f"En función de su experiencia con los canales de atención de {{P4}}, en una escala del 1 al 5, donde 1 es nada satisfecho y 5 muy satisfecho, ¿qué tan satisfecho se siente con {n}?",
        piping=pip, escala=CS, instruccion="RU.", mostrar_si=has("P19", k))
MALAS_BASE = [(1, "Tiempos de espera"), (2, "Horarios de atención"), (3, "Claridad de información"), (4, "Atención / Amabilidad del personal"),
              (5, "Asesoramiento en productos"), (6, "Resolución de trámites/ gestiones")]
BUENAS_BASE = [(1, "Rapidez de atención"), (2, "Atención / Amabilidad del personal"), (3, "Resolución de trámites/ gestiones"),
               (4, "Claridad de información"), (5, "Asesoramiento en productos"), (6, "Horarios de atención")]
RAZ = {
 1: ("agencias", MALAS_BASE, BUENAS_BASE),
 2: ("Call Center", MALAS_BASE + [(7, "Transferencias múltiples/“me pasaron”"), (8, "Seguimiento deficiente"), (9, "Verificación de identidad larga o repetitiva"),
                              (10, "Facilidad del IVR (Menú poco claro)"), (11, "Cuando llamo el número no está disponible")],
     BUENAS_BASE + [(7, "Resolución al primer contacto"), (8, "Facilidad del IVR (Menú claro)"), (9, "Seguridad y validación ágil"), (10, "Me contestan a mi primera llamada")]),
 3: ("WhatsApp", [(1, "Claridad de información"), (2, "Atención / Amabilidad del personal"), (3, "Limitación de trámites disponibles"), (4, "Resolución de trámites/ gestiones"),
                  (5, "No hay derivación a ejecutivo cuando se requiere"), (6, "Seguimiento deficiente"), (7, "Respuestas lentas/tiempos entre mensajes"), (8, "Menú confuso"), (9, "Horarios de atención")],
     [(1, "Respuesta rápida"), (2, "Facilidad para consultas"), (3, "Derivación ágil a ejecutivo cuando hace falta"), (4, "Instrucciones claras y enlaces útiles"),
      (5, "Amplia variedad de gestiones disponibles"), (6, "Seguridad"), (7, "Horarios de atención"), (8, "Puedo descargar mi estado de cuenta")]),
 4: ("redes sociales", [(1, "Tiempos de respuesta"), (2, "Respuestas con poca personalización"), (3, "No dan resolución"), (4, "Falta de seguimiento"),
                        (5, "Mejorar atención / amabilidad"), (6, "Solicitud de datos sensibles"), (7, "Falta de conocimiento de productos"), (8, "Enlaces o instrucciones poco claros")],
     [(1, "Respuesta rápida"), (2, "Resolución efectiva"), (3, "Personalización (entienden mi caso)"), (4, "Tono empático y profesional"), (5, "Atención / amabilidad"),
      (6, "Escalamiento ágil a expertos"), (7, "Comunicación clara")]),
 5: ("App móvil", [(1, "Estabilidad/errores/caídas"), (2, "Lentitud/rendimiento"), (3, "Dificultad de navegación / Confusión"),
                   (4, "Funciones faltantes", {"abre_texto": "¿Cuáles funcionalidades le faltan?"}), (5, "Inicio de sesión problemático"), (6, "Procesos largos"),
                   (7, "Seguridad/percepción de riesgo"), (8, "Soporte en app insuficiente (chat/ayuda)"), (9, "Indisponibilidad por mantenimiento")],
     [(1, "Estabilidad y confiabilidad"), (2, "Velocidad de carga"), (3, "Facilidad de uso/navegación intuitiva"), (4, "Funcionalidades completas (lo que necesito está)"),
      (5, "Inicio de sesión sencillo y seguro"), (6, "Flujo de tareas corto (pocos pasos)"), (7, "Es segura")]),
}
n = 22
for k in range(1, 6):
    nom, malas, buenas = RAZ[k]
    p = f"P21_{k}"
    add(f"P{n}", S5, "multiple", f"¿Por qué razón dio una calificación de {{{p}}} a {nom}? ¿Qué deben mejorar para que dé una nota mayor?",
        piping={"{" + p + "}": "valor"}, rotar=True, instruccion="RM. Razones de notas 1 a 3.", mostrar_si=le(p, 3), opciones=ops(*malas, (98, "Otro", OTRO)))
    add(f"P{n+1}", S5, "multiple", f"¿Por qué razón dio esa calificación ({{{p}}}) a {nom}?", piping={"{" + p + "}": "valor"}, rotar=True,
        instruccion="RM. Razones de notas 4 y 5.", mostrar_si=ge(p, 4), opciones=ops(*buenas, (98, "Otro", OTRO)))
    n += 2

NO_PRINC = nothas("P4", 1)
add("P32", S6, "unica", "De los bancos con los que me dijo que tiene productos, ¿cuál diría que es su banco secundario?, es decir, el segundo con el que tiene más productos bancarios.",
    instruccion="RU. Se muestran los bancos de P3 sin el banco principal.", mostrar_si=NO_PRINC,
    opciones=ops(*B, (97, "Ninguno"), (98, "Otro banco (el mencionado en P3)")), opciones_desde={"pregunta": "P3", "modo": "marcadas", "siempre": ["97"]},
    ocultar_marcadas_en={"pregunta": "P4", "excepto": []}, autocompletar_si_una=True)
nps("P33", S6, "Con respecto a su experiencia con {P32}, ¿qué tan probable es que recomiende los productos y servicios a sus familiares y amigos?",
    AND(NO_PRINC, has("P32", *range(1, 16))), {"{P32}": PIPE_BANCO},
    "¿Por qué no recomendaría {P32}?", "¿Qué tendría que hacer {P32} para que usted le brinde una nota de 9 o 10 y esté totalmente dispuesto a recomendarlo?",
    "¿Por qué está totalmente dispuesto a recomendar {P32}?")
add("P34", S6, "unica", "¿Conoce Banco Cuscatlán?", instruccion="RU.", mostrar_si=nothas("P3", 1), opciones=ops((1, "Sí"), (2, "No")))
CONOCE = AND(NO_PRINC, OR(has("P3", 1), has("P34", 1)))
add("P35", S6, "abierta", "Si tuviera que describir con 2 palabras (adjetivos calificativos) a Banco Cuscatlán, ¿cuáles serían?", instruccion="Respuesta espontánea.",
    casillas=2, casillas_obligatorias=2, mostrar_si=CONOCE)
add("P36", S6, "unica", "¿Posee productos con Banco Cuscatlán?", instruccion="RU.", mostrar_si=has("P34", 1), opciones=ops((1, "Sí"), (2, "No")))
add("P37", S6, "unica", "¿Consideraría a Banco Cuscatlán para adquirir productos y servicios?", instruccion="RU.", mostrar_si=has("P36", 2), opciones=ops((1, "Sí"), (2, "No")))
add("P38", S6, "abierta", "¿Por qué no lo consideraría?", casillas=1, casillas_obligatorias=1, mostrar_si=has("P37", 2))
add("P39", S6, "abierta", "¿Qué tendría que hacer Banco Cuscatlán para convertirse en su banco principal?", instruccion="Encuestador, insistir 1 vez más: ¿Algo más?",
    casillas=2, casillas_obligatorias=1, mostrar_si=CONOCE)

add("P40", S7, "multiple", "¿Qué medio o medios diría usted que acostumbra a poner más atención y/o estar más expuesto?", instruccion="RM.", rotar=True,
    opciones=ops((1, "Televisión por cable"), (2, "Televisión nacional"), (3, "Radio"), (4, "Facebook"), (5, "Instagram"), (6, "TikTok"), (7, "Periódicos impresos"),
                 (8, "Periódicos digitales"), (9, "Publicidad en exteriores como vallas, MUPI, traseras de bus"), (10, "Correos promocionales"), (11, "YouTube"),
                 (12, "Buscadores web (ejemplo Google/Yahoo)"), (97, "Otras", OTRO), (99, "No sabe / No responde", {"exclusiva": True, "no_leer": True})))
add("P41", S8, "unica", "Género", instruccion="Registre género por vista, no preguntar.", opciones=ops((1, "Mujer"), (2, "Hombre")))
add("P42", S8, "numero", "¿Cuál es su edad exacta?", instruccion="Edades de 18 a 60 años.", rango={"min": 18, "max": 60})
add("P43", S8, "unica", "¿Cuál es su último año de estudio cursado?", instruccion="RU.",
    opciones=ops((1, "Sin estudios"), (2, "Primaria completa"), (3, "Secundaria completa"), (4, "Bachillerato"), (5, "Técnico completo"), (6, "Universidad completa"),
                 (7, "Universidad incompleta"), (8, "Posgrado"), (9, "Maestría o Doctorado completo")))
add("P44", S8, "unica", "¿Cuál es su ocupación, es decir, qué clase de trabajo desempeña para vivir?", instruccion="RU.",
    opciones=ops((1, "Empleado"), (2, "Dueño de negocio"), (3, "Comerciante"), (4, "Profesional independiente"), (5, "Estudiante"), (6, "Estudiante y trabajador"),
                 (7, "Desempleado"), (8, "Ama de casa"), (9, "Jubilado"), (10, "Oficios varios (carpintero, albañil, etc.)"), (98, "Otro", OTRO)))
add("P45", S8, "unica", "Únicamente para fines estadísticos, de los siguientes intervalos de ingresos que le mostraré de forma aproximada, ¿cuál es el rango de ingresos familiares de su hogar? Es decir, la suma del ingreso de todas las personas que trabajan en su hogar.",
    instruccion="Mostrar los rangos. RU.",
    opciones=ops((1, "Menos de L 6,001 al mes"), (2, "L 6,001 a L 20,200 al mes"), (3, "L 20,201 a L 40,500 al mes"), (4, "L 40,501 a L 70,800 al mes"),
                 (5, "L 70,801 a L 101,200 al mes"), (6, "Más de L 101,201 al mes")))
VAL = "¿Podría darme su nombre, un teléfono y correo electrónico para contactarlo y que puedan validar mi trabajo?"
add("P46_1", S8, "texto", "Nombre", texto_previo=VAL, obligatoria=False, instruccion="No obligatorio.")
add("P46_2", S8, "telefono", "Celular", obligatoria=False, instruccion="No obligatorio. 8 dígitos.",
    validacion={"regex": "^\\d{4}-?\\d{4}$", "mensaje": "Ingrese un celular de 8 dígitos."})
add("P46_3", S8, "texto", "Correo electrónico", obligatoria=False, instruccion="No obligatorio.",
    validacion={"regex": "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", "mensaje": "Revise el correo electrónico."})
add("P47", "Control de campo", "unica", "Municipio de levantamiento", instruccion="No se pregunta. Se recuerda durante el día.", recordar="dia", mostrar_al_terminar=True,
    opciones_de_lista="MUNICIPIOS")
add("P48", "Control de campo", "texto", "Nombre del encuestador", instruccion="No se pregunta: escriba su nombre completo. Se recuerda en este equipo.", recordar="equipo", mostrar_al_terminar=True)

for i, q in enumerate(Q, 1): q["orden"] = i
d = {"estudio": "NPS Competitivo Banco Cuscatlán Honduras 2026", "version": "2026-12-23.1", "zona_horaria": "America/Tegucigalpa",
     "cierre": "¡Muchas gracias por su tiempo y su opinión!",
     "listas": {"MUNICIPIOS": [{"codigo": "1", "etiqueta": "Comayagua", "region": "Centro occidental"}, {"codigo": "2", "etiqueta": "Tegucigalpa", "region": "Centro oriental"},
                               {"codigo": "3", "etiqueta": "San Pedro Sula", "region": "Noroccidental"}, {"codigo": "4", "etiqueta": "La Ceiba", "region": "Nororiental"},
                               {"codigo": "5", "etiqueta": "Santa Rosa de Copán", "region": "Occidental"}, {"codigo": "6", "etiqueta": "Choluteca", "region": "Región sur"}]},
     "preguntas": Q}

# ---------- verificación ----------
idx = {q["codigo"]: q for q in Q}; pos = {q["codigo"]: i for i, q in enumerate(Q)}; err = []
assert len(idx) == len(Q), "códigos repetidos"
def opcs(c):
    q = idx[c]; return q.get("opciones") or d["listas"].get(q.get("opciones_de_lista"), [])
def chk(r, c):
    if not r: return
    if "todas" in r or "alguna" in r:
        for x in r.get("todas", r.get("alguna")): chk(x, c)
        return
    p = r["p"]
    if p not in idx: err.append(f"{c}: {p} no existe"); return
    if pos[p] >= pos[c] and r is not idx[c].get("terminar_si"): err.append(f"{c}: regla mira {p} que no es anterior")
    cods = {o["codigo"] for o in opcs(p)}
    for v in r.get("valores", []):
        if v not in cods: err.append(f"{c}: valor {v} no es opción de {p}")
    if r["op"] in ("mayor_igual", "menor_igual") and idx[p]["tipo"] not in ("escala", "numero"): err.append(f"{c}: {p} no es numérica")
for q in Q:
    chk(q.get("mostrar_si"), q["codigo"])
    if q.get("terminar_si"): chk(q["terminar_si"], q["codigo"])
    for m in q.get("piping", {}):
        if m not in q["titulo"]: err.append(f"{q['codigo']}: piping {m} no está en el título")
        if m[1:-1] not in idx or pos[m[1:-1]] >= pos[q["codigo"]]: err.append(f"{q['codigo']}: piping {m} no es anterior")
    if "{" in q["titulo"] and not q.get("piping"): err.append(f"{q['codigo']}: llave sin piping")
    for k in ("opciones_desde", "ocultar_marcadas_en"):
        if k in q and pos[q[k]["pregunta"]] >= pos[q["codigo"]]: err.append(f"{q['codigo']}: {k} no es anterior")
    if q["tipo"] in ("unica", "multiple"):
        cs = [o["codigo"] for o in opcs(q["codigo"])]
        if len(cs) != len(set(cs)): err.append(f"{q['codigo']}: códigos de opción repetidos")
if err: print("\n".join(err)); sys.exit(1)
json.dump(d, open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
print(len(Q), "preguntas OK")
