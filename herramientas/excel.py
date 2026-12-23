"""Tabla maestra del cuestionario para revisión del cliente: python3 excel.py cuestionario.json salida.xlsx"""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
d = json.load(open(sys.argv[1])); Q = d['preguntas']; idx = {q['codigo']: q for q in Q}
TIPO = {'unica': 'RU (única)', 'multiple': 'RM (múltiple)', 'abierta': 'Abierta', 'escala': 'Escala', 'texto': 'Texto', 'telefono': 'Teléfono', 'numero': 'Número'}
def opcs(p):
    q = idx[p]; return q.get('opciones') or d['listas'].get(q.get('opciones_de_lista'), []) or []
def lab(p, c): return next((o['etiqueta'] for o in opcs(p) if o['codigo'] == c), c)
def words(r):
    if not r: return 'Siempre'
    if 'todas' in r: return ' Y '.join('(' + words(x) + ')' if 'alguna' in x else words(x) for x in r['todas'])
    if 'alguna' in r: return ' O '.join(words(x) for x in r['alguna'])
    v = ', '.join(f"{c} {lab(r['p'], c)}" for c in r.get('valores', []))
    return {'en': f"{r['p']} incluye ({v})", 'no_en': f"{r['p']} NO incluye ({v})", 'respondida': f"{r['p']} respondida",
            'mayor_igual': f"{r['p']} ≥ {r.get('valor')}", 'menor_igual': f"{r['p']} ≤ {r.get('valor')}"}[r['op']]
def notas(q):
    n = []
    if q['tipo'] == 'abierta': n.append(f"{q['casillas']} casilla(s), {q['casillas_obligatorias']} obligatoria(s)")
    if q['tipo'] == 'escala':
        e = q['escala']; n.append(f"{e['min']}–{e['max']} ({e['min']} = {e['etiqueta_min']}, {e['max']} = {e['etiqueta_max']})")
    if q['tipo'] == 'numero': n.append(f"Número entero de {q['rango']['min']} a {q['rango']['max']}")
    if q.get('opciones_de_lista'): n.append(f"Lista {q['opciones_de_lista']}")
    if q.get('opciones_desde'):
        o = q['opciones_desde']; n.append(f"Opciones = solo las marcadas en {o['pregunta']}" + (f" + siempre {', '.join(o['siempre'])}" if o.get('siempre') else ''))
    if q.get('ocultar_marcadas_en'): n.append(f"Oculta la opción marcada en {q['ocultar_marcadas_en']['pregunta']}")
    if q.get('autocompletar_si_una'): n.append('Si queda una sola opción, se autocompleta')
    if q.get('rotar'): n.append('Opciones en orden aleatorio (Otro / Ninguno / No sé quedan al final)')
    if q.get('min_marcadas'): n.append(f"Mínimo {q['min_marcadas']} opciones marcadas")
    if q.get('max_marcadas'): n.append(f"Máximo {q['max_marcadas']} opciones marcadas")
    if q.get('terminar_si'): n.append(f"Termina la encuesta si {words(q['terminar_si'])} → estado {q.get('estado_si_termina')}")
    if q.get('piping'): n.append('Texto dinámico: ' + ', '.join(q['piping']) + ' se reemplaza por la respuesta')
    if q.get('validacion'): n.append(q['validacion']['mensaje'])
    if q.get('recordar'): n.append('Se recuerda ' + ('durante el día' if q['recordar'] == 'dia' else 'en el equipo'))
    if q.get('mostrar_al_terminar'): n.append('Se pregunta también en rechazos y filtradas')
    return '\n'.join(n)
wb = Workbook(); H = Font(bold=True, color='FFFFFF'); F = PatternFill('solid', fgColor='1F4E78'); W = Alignment(wrap_text=True, vertical='top')
def sheet(ws, hdr, rows, widths):
    ws.append(hdr)
    for c in ws[1]: c.font = H; c.fill = F; c.alignment = W
    for r in rows: ws.append(r)
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment = W
    for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = 'C2'; ws.auto_filter.ref = ws.dimensions
ws = wb.active; ws.title = 'Preguntas'
sheet(ws, ['Orden', 'Código', 'Sección', 'Tipo', 'Obligatoria', 'Texto que se lee', 'Instrucción al encuestador', 'Se muestra si (en palabras)', 'Notas de programación'],
      [[q['orden'], q['codigo'], q['seccion'], TIPO[q['tipo']], 'Sí' if q['obligatoria'] else 'No',
        ((q['texto_previo'] + '\n\n') if q.get('texto_previo') else '') + q['titulo'], q.get('instruccion', ''), words(q.get('mostrar_si')), notas(q)] for q in Q],
      [7, 9, 22, 13, 10, 60, 35, 45, 45])
ws = wb.create_sheet('Opciones'); rows = []
for q in Q:
    for o in opcs(q['codigo']):
        rows.append([q['codigo'], int(o['codigo']), o['etiqueta'], 'Sí' if o.get('exclusiva') else '', 'Sí' if o.get('no_leer') else '', o.get('abre_texto', '')])
sheet(ws, ['Pregunta', 'Código', 'Etiqueta', 'Excluyente', 'NO LEER', 'Abre texto obligatorio'], rows, [10, 8, 60, 11, 10, 40])
ws = wb.create_sheet('Diferencias con el Word')
sheet(ws, ['Dónde', 'Cómo queda en la web', 'Por qué'], json.load(open(sys.argv[3])) if len(sys.argv) > 3 else [], [22, 70, 50])
wb.save(sys.argv[2])
