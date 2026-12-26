"""Lectura de las sesiones del Senado en SILPY: Diario de Sesiones (#204) y falta de quórum (#201).

Por ahora solo interpreta páginas y documentos ya descargados; falta la descarga, que espera a que SILPY responda.
Cada sesión (https://silpy.congreso.gov.py/web/sesion/ID) enlaza, entre otros, el Acta, que resume el debate y nombra a
los presentes, y el Diario de Sesiones, un Word con lo que dijo cada senador. Las reglas de texto y de unión con cada
legislador son las de Diputados (laboratorio/palabras.py). El texto queda como lo publica el Senado, sin corregir.
"""

import html
import json
import re
import zipfile

from laboratorio import palabras

DESCARGA = "https://silpy.congreso.gov.py/web/descarga/sesion-"
ENCABEZADO = re.compile(rf"\s*({palabras.ENCABEZADO.pattern})")
#: Línea entera en mayúsculas: título o anotación del diario ("APROBADO", "MURMULLOS EN LA SALA"). No la dice el orador.
ANOTACION = re.compile(r"[^a-záéíóúüñ]*[A-ZÁÉÍÓÚÜÑ]{4}[^a-záéíóúüñ]*")
QUORUM = re.compile(r"\b(?:qu|cu)[óo]rum\b", re.I)
LEVANTA = re.compile(r"\b(?:se levanta|levantar|levantó|queda levantada)\b", re.I)


def documentos(pagina):
    """{clase: [dirección]} de los documentos de una sesión, como los nombra SILPY ("ACTA", "DIARIO DE SESIONES"…)."""
    salida = {}
    for clase, id_ in re.findall(r">\s*([A-ZÁÉÍÓÚÑ ]+?)-(\d{5,})\.\w+\s*<", html.unescape(pagina)):
        direcciones = salida.setdefault(clase, [])
        if DESCARGA + id_ not in direcciones:
            direcciones.append(DESCARGA + id_)
    return salida


def lineas_de_word(archivo):
    """Los párrafos de un .docx, sin formato ni texto borrado."""
    with zipfile.ZipFile(archivo) as z:
        cuerpo = z.read("word/document.xml").decode("utf-8")
    # w:delText (lo borrado con control de cambios) y las instrucciones de campos no son w:t.
    partes = re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>|(</w:p>|<w:br\b[^>]*/>)|(<w:tab/>)", cuerpo)
    return [re.sub(r"\s+", " ", x).strip() for x in html.unescape("".join(texto or ("\n" if corte else " " if tab else "") for texto, corte, tab in partes)).split("\n")]


def intervenciones(lineas):
    """[(encabezado, texto)], sin la conducción de la sesión ni la lectura de Secretaría. […] marca una anotación."""
    salida, actual = [], None
    for linea in lineas:
        m = ENCABEZADO.match(linea)
        if m:
            encabezado = m[2].strip()
            actual = None if palabras.CONDUCCION.search(encabezado) else [encabezado, []]
            if actual:
                salida.append(actual)
            linea = linea[m.end():].strip()
        if actual and linea:
            actual[1].append("[…]" if not m and ANOTACION.fullmatch(linea) else linea)
    unidas = [(e, re.sub(r"^\[…\] | \[…\]$", "", re.sub(r"(?:\[…\] ?){2,}", "[…] ", " ".join(t)).strip())) for e, t in salida]
    return [(e, t) for e, t in unidas if re.search(r"\w", t.replace("[…]", ""))]


def senadores():
    personas = palabras.Personas([])
    legisladores = json.loads((palabras.RAIZ / "datos" / "fuente" / palabras.PERIODO / "legisladores.json").read_text("utf-8"))
    personas.lista = [(x["idLegislador"], set(personas._partes(x["nombres"])), set(personas._partes(x["apellidos"])))
                      for x in legisladores if "SENADORES" in x["camaraParlamentario"]]
    return personas


def buscar(personas, encabezado):
    return personas.buscar(re.sub(r"\bSENADORA?\b|\bVDA\.?", "", encabezado))


def sin_quorum(texto):
    """La frase con la que el acta o el diario dice que la sesión se levantó por falta de quórum, o None.

    Solo cuenta si la misma frase nombra el quórum y el levantamiento. Un "control de quórum" solo no alcanza.
    """
    for frase in re.split(r"(?<=[a-záéíóúñ)]\.)[\s–-]+(?=[A-ZÁÉÍÓÚÑ])", re.sub(r"\s+", " ", texto)):
        if QUORUM.search(frase) and LEVANTA.search(frase) and re.search(r"\b(?:falta|sin|no)\b", frase, re.I):
            return frase.strip()
    return None
