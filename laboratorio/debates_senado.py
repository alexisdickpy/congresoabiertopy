"""Lectura de las sesiones del Senado en SILPY: Diario de Sesiones (#204) y falta de quórum (#201).

Uso, desde la raíz del repositorio:

    python -m laboratorio.debates_senado CARPETA [--recientes]

Descarga en esa carpeta (fuera del repositorio) los diarios que falten, de a uno y con pausa, escribe un archivo por
sesión en laboratorio/datos/debates-senado/ y cuenta las palabras en laboratorio/datos/palabras-senado.json. Cada sesión (https://silpy.congreso.gov.py/web/sesion/ID) enlaza, entre otros, el Acta, que resume el debate y nombra a
los presentes, y el Diario de Sesiones, un Word con lo que dijo cada senador. Las reglas de texto y de unión con cada
legislador son las de Diputados (laboratorio/palabras.py). El texto queda como lo publica el Senado, sin corregir.
"""

import html
import json
import re
import struct
import sys
import time
import urllib.request
import zipfile
from datetime import date, timedelta
from pathlib import Path

from importador import silpy
from laboratorio import palabras, word_viejo
from laboratorio.renovacion import ejecutar, exigir_completo, hoy

LISTADO = f"{silpy.BASE}/sesiones"
SESION = f"{silpy.BASE}/sesion/"
SALIDA = palabras.DEBATES.with_name("debates-senado")
LECTURA = palabras.DEBATES.with_name("debates-senado-lectura.json")
PALABRAS = palabras.SALIDA.with_name("palabras-senado.json")
DESDE = "2023-07-01"
#: Cuánto se espera el diario de una sesión antes de dejar de buscarlo todas las semanas.
DIAS_SIN_DIARIO = 180
SIN_DIARIO = "sin diario publicado"
DESCARGA = "https://silpy.congreso.gov.py/web/descarga/sesion-"
ENCABEZADO = re.compile(rf"\s*({palabras.ENCABEZADO.pattern})")
#: Encabezado sin los dos puntos, con una errata o más largo ("SEÑOR VICEPRESIDENTE PRIMERO Gracias…"), solo al principio de un párrafo.
IRREGULAR = re.compile(r"\s*((?:SE[ÑN]OR(?:A|ES)?|SENADORA?|SECRET[A-Z]+|PROSECRET[A-Z]+|(?:VICE)?PRESIDENT[AE])\b(?: ?,? (?:VDA\.|[A-ZÁÉÍÓÚÜÑ’'\-]{2,}\b|(?:Y|de)(?= [A-ZÁÉÍÓÚÑ]{2})))+)(?: ?[:.;,])*(?=\s+\S)")
#: Conduce la sesión o lee por Secretaría. Quien preside una comisión habla como senador, pero sin nombre: queda sin unir.
CONDUCE = re.compile(r"^(?!.*COMISI).*(?:PRESID|PRESDI|SECRET)")
#: Línea entera en mayúsculas: título o anotación del diario ("APROBADO", "MURMULLOS EN LA SALA"). No la dice el orador.
ANOTACION = re.compile(r"[^a-záéíóúüñ]*[A-ZÁÉÍÓÚÜÑ]{4}[^a-záéíóúüñ]*")
QUORUM = re.compile(r"\b(?:qu|cu)[óo]rum\b", re.I)
LEVANTA = re.compile(r"\b(?:se levanta|levantar|levantó|queda levantada)\b", re.I)


TITULO = re.compile(r"SESIÓN (.+?) (\d+), \w+, (\d{1,2}) DE (\w+) DE (\d{4})")
#: Los tipos de sesión plenaria, en el orden en que SILPY los enlaza. La Comisión Permanente no es una sesión de la cámara.
TIPOS = ("ORDINARIA", "EXTRAORDINARIA", "PREPARATORIA")


def leer_lista(pagina):
    """[{id, numero, tipo, fecha}] de una página del listado de sesiones."""
    salida = []
    for id_, titulo in re.findall(r'/web/sesion/(\d+)"[^>]*title="Ir a la Sesión">([^<]*)', pagina):
        m = TITULO.search(" ".join(html.unescape(titulo).split()))
        if not m:
            raise ValueError(f"no se entiende el título de la sesión {id_}: {titulo}")
        mes = palabras.MESES.index(palabras.sin_tildes(m[4]).replace("septiembre", "setiembre")) + 1
        salida.append({"id": int(id_), "numero": int(m[2]), "tipo": m[1], "fecha": f"{m[5]}-{mes:02}-{int(m[3]):02}"})
    return salida


def listar(desde, pedir=silpy.descargar):
    """Las sesiones plenarias del Senado desde el año parlamentario que empieza en `desde`, de la más antigua a la más nueva."""
    def enviar(previa, periodo, boton):
        estado = re.search(r'jakarta\.faces\.ViewState"[^>]*value="([^"]+)"', previa)[1]
        return pedir("sesiones", {"formMain": "formMain", "formMain:idOrigen": "S", "formMain:idPeriodoParlamentario_input": periodo,
                                  boton: boton, "jakarta.faces.ViewState": estado})

    inicio, salida = pedir("sesiones"), {}
    for periodo, anio in re.findall(r'<option value="(\d+)"[^>]*>(\d{4})-\d{4}', inicio):
        if int(anio) < desde:
            continue
        pagina = enviar(inicio, periodo, "formMain:cmdBuscar")
        cantidades = {t: int(n) for n, t in re.findall(r"\[(\d+)\] ([A-Z]+)", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", pagina)))}
        enlaces = list(dict.fromkeys(re.findall(r'id="(formMain:j_idt\d+:\d+:j_idt\d+)"', pagina)))
        for tipo, enlace in zip(TIPOS, enlaces):
            if not cantidades[tipo]:
                continue
            suyas = [x for x in leer_lista(enviar(pagina, periodo, enlace)) if x["tipo"] == tipo]
            if len(suyas) != cantidades[tipo]:
                raise ValueError(f"SILPY anuncia {cantidades[tipo]} sesiones {tipo} en {anio} y trae {len(suyas)}")
            salida |= {x["id"]: x for x in suyas}
    return sorted(salida.values(), key=lambda x: (x["fecha"], x["numero"]))


def bajar(url, destino):
    """Guarda un documento, una sola vez, con una pausa."""
    if destino.exists():
        return destino
    pedido = urllib.request.Request(url, headers={"User-Agent": silpy.USER_AGENT})
    with urllib.request.urlopen(pedido, timeout=90) as r:
        contenido = r.read()
    time.sleep(silpy.PAUSA)
    destino.write_bytes(contenido)
    return destino


def documentos(pagina):
    """{clase: [dirección]} de los documentos de una sesión, como los nombra SILPY ("ACTA", "DIARIO DE SESIONES"…)."""
    salida = {}
    for clase, id_ in re.findall(r">\s*([A-ZÁÉÍÓÚÑ ]+?)-(\d{5,})\.\w+\s*<", html.unescape(pagina)):
        direcciones = salida.setdefault(clase, [])
        if DESCARGA + id_ not in direcciones:
            direcciones.append(DESCARGA + id_)
    return salida


def lineas_de_word(archivo):
    """Los párrafos de un Word, sin formato. En los .docx, tampoco el texto borrado."""
    limpias = lambda texto: [re.sub(r"\s+", " ", x).strip() for x in texto.split("\n")]
    datos = Path(archivo).read_bytes()
    if datos.startswith(word_viejo.FIRMA):
        return limpias(word_viejo.texto(datos))
    with zipfile.ZipFile(archivo) as z:
        # Word lo guarda a veces como document2.xml.
        cuerpo = z.read(next(n for n in z.namelist() if re.fullmatch(r"word/document\d*\.xml", n))).decode("utf-8")
    # w:delText (lo borrado con control de cambios) y las instrucciones de campos no son w:t.
    partes = re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>|(</w:p>|<w:br\b[^>]*/>)|(<w:tab/>)", cuerpo)
    return limpias(html.unescape("".join(texto or ("\n" if corte else " " if tab else "") for texto, corte, tab in partes)))


def intervenciones(lineas):
    """[(encabezado, texto)], sin la conducción de la sesión ni la lectura de Secretaría. […] marca una anotación."""
    salida, actual = [], None
    for linea in lineas:
        m = ENCABEZADO.match(linea)
        if m:
            encabezado = m[2].strip()
        elif not ANOTACION.fullmatch(linea) and (m := IRREGULAR.match(linea)):
            encabezado = m[1].strip(" .,")
        if m:
            actual = None if CONDUCE.search(encabezado) else [encabezado, []]
            if actual:
                salida.append(actual)
            linea = linea[m.end():].strip()
        if actual and linea:
            actual[1].append("[…]" if not m and ANOTACION.fullmatch(linea) else linea)
    unidas = [(e, re.sub(r"^\[…\] | \[…\]$", "", re.sub(r"(?:\[…\] ?){2,}", "[…] ", " ".join(t)).strip())) for e, t in salida]
    return [(e, t) for e, t in unidas if re.search(r"\w", t.replace("[…]", ""))]


class Senadores(palabras.Personas):
    """Une el nombre de un encabezado con un senador de datos/. A los diputados que hablan en el Senado no los une."""

    def __init__(self, legisladores):
        super().__init__([{**x, "camaraParlamentario": "DIPUTADOS"} for x in legisladores if "SENADORES" in x["camaraParlamentario"]])

    def buscar(self, encabezado):
        if "DIPUTAD" in encabezado:
            return None
        nombre = re.sub(r"\bSENADORA?\b|\bVDA\.?", "", encabezado)
        # El diario a veces escribe "NÚNEZ".
        return super().buscar(nombre) or super().buscar(re.sub(r"N[UÚ]NEZ", "NÚÑEZ", nombre))


def senadores():
    return Senadores(json.loads((palabras.RAIZ / "datos" / "fuente" / palabras.PERIODO / "legisladores.json").read_text("utf-8")))


def sin_quorum(texto):
    """La frase con la que el acta o el diario dice que la sesión se levantó por falta de quórum, o None.

    Solo cuenta si la misma frase nombra el quórum y el levantamiento. Un "control de quórum" solo no alcanza.
    """
    for frase in re.split(r"(?<=[a-záéíóúñ)]\.)[\s–-]+(?=[A-ZÁÉÍÓÚÑ])", re.sub(r"\s+", " ", texto)):
        if QUORUM.search(frase) and LEVANTA.search(frase) and re.search(r"\b(?:falta|sin|no)\b", frase, re.I):
            return frase.strip()
    return None


def armar(sesion, carpeta, personas):
    """(contenido del archivo de una sesión, None) o (None, motivo por el que no tiene)."""
    pagina = silpy.descargar(f"sesion/{sesion['id']}")
    diarios = documentos(pagina).get("DIARIO DE SESIONES", [])
    if not diarios:
        return None, SIN_DIARIO
    dichas, vistas = [], set()
    for d in diarios:
        archivo = bajar(d, carpeta / d.rsplit("-", 1)[1])
        try:
            suyas = intervenciones(lineas_de_word(archivo))
        except (ValueError, KeyError, StopIteration, struct.error, zipfile.BadZipFile) as e:
            return None, f"no es un Word que se pueda leer ({type(e).__name__})"
        # Una sesión puede tener el diario en dos partes, o el mismo cargado dos veces.
        if sum(x in vistas for x in suyas) * 2 <= len(suyas):
            dichas += suyas
        vistas |= set(suyas)
    dichas = [{"encabezado": e, "idLegislador": personas.buscar(e), "paginas": [[0, t]]} for e, t in dichas]
    return {"url": SESION + str(sesion["id"]), "documentos": diarios, "fecha": sesion["fecha"], "tipo": sesion["tipo"], "numero": sesion["numero"], "intervenciones": dichas}, None


def renovar(carpeta, previo, recientes):
    """Actualiza debates-senado/ y devuelve el contenido nuevo de LECTURA. Con `recientes`, solo lee las sesiones sin diario
    de los últimos DIAS_SIN_DIARIO días: el Senado los publica meses después."""
    carpeta.mkdir(parents=True, exist_ok=True)
    personas = senadores()
    antes = {d["numero"]: d for a in sorted(SALIDA.glob("*.json")) for d in [json.loads(a.read_text("utf-8"))]}
    sesiones = {s["numero"]: s for s in listar(int(palabras.PERIODO[:4])) if s["fecha"] >= DESDE}
    faltan = set(antes) - set(sesiones)
    if faltan:
        raise ValueError(f"sesiones que ya no están en SILPY: {sorted(faltan)}")
    desde = (date.fromisoformat(previo["leido"]) - timedelta(days=DIAS_SIN_DIARIO)).isoformat() if recientes and previo.get("leido") else ""
    ahora, sin_diario, leidas = {}, {}, 0
    for n, s in sesiones.items():
        motivo = previo.get("sinDiario", {}).get(str(n))
        if desde and (n in antes or (motivo and s["fecha"] < desde)):
            d = antes.get(n)
        else:
            d, motivo = armar(s, carpeta, personas)
            leidas += 1
        if d:
            for i in d["intervenciones"]:
                i["idLegislador"] = personas.buscar(i["encabezado"])
            ahora[n] = d
        else:
            sin_diario[n] = motivo
    de = lambda diarios: [n for n, d in diarios.items() for _ in d["intervenciones"]]
    exigir_completo(list(antes), list(ahora), "diarios")
    exigir_completo(de(antes), de(ahora), "intervenciones")
    SALIDA.mkdir(parents=True, exist_ok=True)
    for n, d in ahora.items():
        # Una intervención por línea, para que los cambios se puedan leer.
        cuerpo = json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace('{"encabezado"', '\n{"encabezado"')
        (SALIDA / f"{n:03}.json").write_text(cuerpo + "\n", "utf-8", newline="\n")
    print(f"Debates del Senado: {len(sesiones)} sesiones, {leidas} leídas ahora; {len(ahora)} con diario, hasta el {max(d['fecha'] for d in ahora.values())}")
    conocidos = {i["encabezado"] for d in antes.values() for i in d["intervenciones"]}
    for n, d in ahora.items():
        if n not in antes and not d["intervenciones"]:
            print("REVISAR, diario sin intervenciones legibles: sesión", n)
        for e in sorted({i["encabezado"] for i in d["intervenciones"] if not i["idLegislador"] and "SENADOR" in i["encabezado"]} - conocidos):
            print(f"REVISAR, orador sin identificar el {d['fecha']}: {e}")
    for n, motivo in sin_diario.items():
        if motivo != SIN_DIARIO and str(n) not in previo.get("sinDiario", {}):
            print(f"REVISAR, diario que no se usa, sesión {n}: {motivo}")
    return json.dumps({"fuente": LISTADO, "leido": hoy(), "sinDiario": sin_diario}, ensure_ascii=False, indent=1)


def principal(argumentos=None):
    error = ejecutar("debates_senado", LECTURA, renovar, argumentos)
    if not error:
        palabras.resumir(SALIDA, LECTURA, PALABRAS, senadores(), camara="CAMARA DE SENADORES", fuente=LISTADO, quienes="senadores")
    return error


if __name__ == "__main__":
    sys.exit(principal())
