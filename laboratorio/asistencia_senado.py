"""Asistencia de los senadores según las actas de sus sesiones, publicadas en SILPY (#223).

    python -m laboratorio.asistencia_senado CARPETA [--recientes]

CARPETA guarda, fuera del repositorio, las actas ya descargadas. Con --recientes se leen solo las sesiones nuevas, las que
todavía no tenían acta y las de las últimas semanas (DIAS_SIN_ACTA).
Escribe laboratorio/datos/asistencia-senado.json, salvo que la lectura falle o venga incompleta.

Criterios:
- El acta nombra, al empezar, a quien preside, a los presentes y a los "ausentes con aviso". No dice quién llegó después o se
  retiró. No se deduce la asistencia de nadie: quien no figura en ninguna lista no cuenta.
- "otrosAusentes" son los que el acta nombra como ausentes sin decir "con aviso".
- Si el acta pone a alguien en las dos listas, esa persona no cuenta en esa sesión ("contradichos").
- Cada nombre se une a un senador solo si todas sus palabras son de esa persona. Los demás van en "sinUnir".
- Se prefiere el acta en Word. Las que están solo en PDF se leen con el pdftotext de Xpdf. Un acta vale si es de la fecha y el tipo de la sesión.
- "votaron" son los ausentes según el acta que figuran con un voto en esa sesión en los datos abiertos: pueden haber llegado
  después. Se informa, no se corrige.
- "sinQuorum" (#201) es la hora en la que el acta dice que la sesión se levantó por falta de quórum, con su texto. No dice quién se fue.
- Las sesiones que no llegaron a comenzar no están en SILPY. "noComenzaron" son las que un acta o un diario menciona, revisadas
  a mano (NO_COMENZARON). No es una lista completa, y no se deduce ninguna por su fecha.
"""

import csv
import json
import re
import struct
import subprocess
import sys
import zipfile
from datetime import date, timedelta
from html import unescape

from importador import silpy
from laboratorio import palabras
from laboratorio.debates_senado import DESCARGA, DESDE, LISTADO, SESION, bajar, lineas_de_word, listar, senadores
from laboratorio.renovacion import ejecutar, exigir_completo, hoy

SALIDA = palabras.RAIZ / "laboratorio" / "datos" / "asistencia-senado.json"
SIN_ACTA = "sin acta publicada"
NO_LEIBLE = "el acta no se puede leer"
DE_OTRA = "el acta es de otra sesión"
SIN_LISTA = "el acta no nombra a los presentes"
DIAS_SIN_ACTA = 120
SIN_VOTO = ("", "AUSENTE", "NO VOTA")

UNIDADES = {p: n for n, p in enumerate(
    "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte "
    "veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta".split())} | {"primer": 1, "primero": 1, "un": 1, "veintiun": 21}
DECENAS = {"cuarenta": 40, "cincuenta": 50}
RE_FECHA = re.compile(r"\bal?\s+(?:los\s+)?(\w+)(\s+y\s+un[o]?)?\s+d[ií]as?\s+del?\s+(?:mes\s+)?(?:del?\s+)?(\w+)", re.I)
RE_PRESIDE = re.compile(r"bajo la presidencia\s+(?:provisional\s+|en ejercicio\s+)?(?:del?|de la)\s+(?:señora?\s+)?(?:senadora?\s+)?(.+?),?\s+(?:y\s+)?con la asistencia", re.I)
RE_PRESENTES = re.compile(r"con la asistencia de\s+(?:l[oa]s\s+)?(?:señor[ea]s\s+)?(?:senador[ea]s\s*)?[:;,]?\s*", re.I)
# "Ausentes con Aviso los señores senadores; …", "Se encuentran ausentes con aviso, los señores senadores: …", "Ausente con aviso:
# el señor senador …" y "Se encuentra ausente: el señor senador …". "AUSENTES: … TOTAL" es de otro registro y no se lee.
RE_AUSENTES = re.compile(r"^(?:ausentes?\s+(con aviso|sin aviso)|se encuentran?\s+ausentes?(?:\s+(con aviso|sin aviso))?)\s*[:;,]?\s+(?:(?:el|la|l[oa]s)\s+)?(?:señor[ea]?s?\s+)?(?:senador[ea]?s?\s*)?[:;,]?\s*", re.I)

# "la Presidencia se percata de la falta del quorum correspondiente y decide levantar la sesión siendo las dieciséis horas con cinco
# minutos", "se percata e a falta del quorum", "al no haber el quorum", "no habiendo quórum, la sesión no se reanuda".
RE_SIN_QUORUM = re.compile(r"(?:falta\s+del?|\bsin(?:\s+el)?|\bno\s+(?:haber|habiendo|hay)(?:\s+el)?)\s+(?:qu|cu)[óo]rum\b.{0,200}?(?:\blevant|\bno se reanuda)", re.I)
RE_HORA = re.compile(r"\blas\s+(\w+)\s+horas?(?:\s+(?:con|y)\s+(\w+(?:\s+y\s+\w+)?)\s+minutos?)?", re.I)
RE_ORDINARIA = re.compile(r"(?:qu|cu)[óo]rum\b.{0,80}\bsesi[óo]n ordinaria|\bsesi[óo]n ordinaria\b.{0,80}(?:qu|cu)[óo]rum", re.I)
#: (fecha, sesión extraordinaria de ese día, documento, texto oficial). Ese día no hay una sesión ordinaria en SILPY.
NO_COMENZARON = [
    ("2024-11-06", 110062, "acta", "El señor senador Colym Soroka justifica su llegada tardía en la Sesión Ordinaria que no fue realizada, por la falta del quórum correspondiente"),
    ("2025-03-26", 110482, "diario", "no tuvimos el cuórum correspondiente para la sesión ordinaria, inmediatamente hemos convocado para una extraordinaria"),
    ("2025-12-17", 111552, "diario", "hoy llegaron una hora atrasados, dejaron sin cuórum la sesión ordinaria, se tuvo que llamar a extraordinaria"),
    ("2026-09-02", 112462, "acta", "la falta de quórum para la sesión ordinaria prevista para la fecha, situación que motivó la convocatoria de la presente sesión extraordinaria"),
    ("2026-12-02", 112962, "acta", "la falta de quórum en la sesión ordinaria, que obliga a convocar a sesiones extraordinarias"),
]


def partes(nombre):
    """Las palabras de un nombre, sin iniciales ni "viuda de"."""
    limpio = re.sub(r"\bvda\b\.?|\b[A-ZÁÉÍÓÚÑ]\.", " ", nombre, flags=re.I)
    return palabras.Personas._partes(limpio)


def unir(nombre, personas):
    """idLegislador si todas las palabras del nombre son de una única persona, o None."""
    suyas = set(partes(nombre))
    posibles = [id_ for id_, nombres, apellidos in personas.lista if suyas <= nombres | apellidos]
    id_ = personas.buscar(" ".join(suyas)) if posibles else None
    return id_ if id_ in posibles else None


def separar(texto, personas):
    """([idLegislador], [lo que no se pudo unir]) de una lista de nombres."""
    # "Rafael FilizzolaIgnacio Iramain" y "Vice Presidente Primero señor Senador Arnaldo Samaniego".
    limpio = re.sub(r"(?<=[a-záéíóúñ])(?=[A-ZÁÉÍÓÚÑ])", " ", texto).replace("Fillizzola", "Filizzola")
    limpio = re.sub(r"\bvice\s*president[ea]\s+(primer|segund)[oa]\b|\bseñora?\b|\bsenadora?\b|\bvda\b\.?|\b[A-ZÁÉÍÓÚÑ]\.", " ", limpio, flags=re.I)
    ids, sueltos = [], []
    for trozo in re.split(r"[,;.:]|\s+[ye]\s+", limpio):
        trozo = " ".join(trozo.split())
        if not partes(trozo):
            continue
        if id_ := unir(trozo, personas):
            ids.append(id_)
            continue
        # A veces falta una coma: "Lilian Samaniego Colym Soroka". Vale si hay una única forma de cortarlo en dos.
        pal = trozo.split()
        cortes = [(a, b) for k in range(2, len(pal) - 1) if (a := unir(" ".join(pal[:k]), personas)) and (b := unir(" ".join(pal[k:]), personas))]
        if len(set(cortes)) == 1:
            ids += cortes[0]
        else:
            sueltos.append(trozo)
    return ids, sueltos


def fecha_de(texto):
    """(mes, día) que dice el acta en letras, o None."""
    if not (m := RE_FECHA.search(texto)):
        return None
    dia = UNIDADES.get(palabras.sin_tildes(m[1]))
    mes = palabras.sin_tildes(m[3]).replace("septiembre", "setiembre")
    return (palabras.MESES.index(mes) + 1, dia + bool(m[2])) if dia and mes in palabras.MESES else None


def numero(texto):
    """"treinta y cinco" → 35. None si no es un número de 0 a 59."""
    suyas = [UNIDADES.get(x, DECENAS.get(x)) for x in palabras.sin_tildes(texto.lower()).split() if x != "y"]
    return sum(suyas) if suyas and None not in suyas and sum(suyas) < 60 else None


def levantada(lineas):
    """{hora, texto} si el acta dice que la sesión se levantó por falta de quórum, o None. La hora es None si no se entiende."""
    for x in reversed(lineas):
        if not (m := RE_SIN_QUORUM.search(x)):
            continue
        # La hora va casi siempre después del levantamiento; si no, entre el quórum y el levantamiento o justo antes.
        cerca = RE_HORA.search(x, m.start()) or next(iter(reversed(list(RE_HORA.finditer(x)))), None)
        hora = numero(cerca[1]) if cerca else None
        minutos = numero(cerca[2]) if cerca and cerca[2] else 0
        frase = re.split(r"(?<=[a-záéíóú”]\.)\s+(?=[A-ZÁÉÍÓÚ])", x[: m.start()])[-1] + x[m.start():]
        return {"hora": f"{hora:02}:{minutos:02}" if hora is not None and minutos is not None else None, "texto": frase.strip(" -–")}
    return None


def unir_cortadas(lineas):
    """Une una lista de nombres que sigue en el renglón de abajo: la que termina en coma (acta del 09/07/2025)."""
    salida = []
    for x in lineas:
        if salida and salida[-1].endswith(",") and not RE_AUSENTES.search(x):
            salida[-1] += " " + x
        else:
            salida.append(x)
    return salida


def leer(lineas, sesion, personas):
    """(datos de la sesión, None) o (None, motivo)."""
    lineas = unir_cortadas([" ".join(x.split()) for x in lineas if x.strip()])
    k = next((i for i, x in enumerate(lineas[:12]) if RE_PRESENTES.search(x)), None)
    if k is None:
        return None, SIN_LISTA
    primera = lineas[k]
    dicha = fecha_de(primera)
    if dicha and dicha != tuple(int(x) for x in sesion["fecha"].split("-")[1:]):
        return None, f"{DE_OTRA}: dice {dicha[1]}/{dicha[0]}"
    m = RE_PRESENTES.search(primera)
    presentes, sueltos = separar(primera[m.end():], personas)
    if p := RE_PRESIDE.search(primera):
        ids, otros = separar(p[1], personas)
        presentes, sueltos = ids + presentes, otros + sueltos
    else:
        sueltos.append("(quien preside)")
    con, otros_ausentes = [], []
    for x in lineas[k + 1 : k + 8]:
        if a := RE_AUSENTES.search(x):
            ids, otros = separar(x[a.end():], personas)
            (con if (a[1] or a[2] or "").lower() == "con aviso" else otros_ausentes).extend(ids)
            sueltos += otros
    ausentes = set(con) | set(otros_ausentes)
    dobles = ausentes & set(presentes)
    salida = {
        "presentes": sorted(set(presentes) - dobles),
        "conAviso": sorted(set(con) - dobles),
        "otrosAusentes": sorted(set(otros_ausentes) - dobles),
        "contradichos": sorted(dobles),
        "sinUnir": sueltos,
        "sinQuorum": levantada(lineas),
    }
    return (salida, None) if len(presentes) >= 2 else (None, SIN_LISTA)


def actas(pagina):
    """[(dirección, extensión)] de las actas que enlaza una sesión, sin repetir."""
    return list(dict.fromkeys((DESCARGA + i, e.lower()) for i, e in re.findall(r">\s*ACTA-(\d{5,})\.(\w+)\s*<", unescape(pagina))))


def lineas_de_pdf(pdf):
    """Los párrafos de un acta en PDF: en la página están separados por un renglón vacío."""
    r = subprocess.run(["pdftotext", "-layout", "-nopgbrk", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, check=True)
    return parrafos(r.stdout.decode("utf-8"))


def parrafos(texto):
    return [" ".join(x.split()) for x in re.split(r"\n[ \t\r]*\n", texto) if x.strip()]


def armar(sesion, carpeta, personas):
    """(contenido de una sesión, None) o (None, motivo por el que no se usa)."""
    enlaces = actas(silpy.descargar(f"sesion/{sesion['id']}"))
    if not enlaces:
        return None, SIN_ACTA
    motivo = NO_LEIBLE
    lectores = {"doc": lineas_de_word, "docx": lineas_de_word, "pdf": lineas_de_pdf}
    for url, extension in sorted(enlaces, key=lambda x: x[1] == "pdf"):
        if extension not in lectores:
            continue
        try:
            lineas = lectores[extension](bajar(url, carpeta / f"{url.rsplit('-', 1)[1]}.{extension}"))
        except (subprocess.CalledProcessError, ValueError, KeyError, StopIteration, struct.error, zipfile.BadZipFile):
            continue
        datos, motivo = leer(lineas, sesion, personas)
        if datos:
            if sesion["fecha"] not in {x[0] for x in NO_COMENZARON}:
                for x in lineas:
                    if RE_ORDINARIA.search(x) and not RE_SIN_QUORUM.search(x):
                        print(f"REVISAR, el acta del {sesion['fecha']} puede mencionar una ordinaria que no comenzó: {x[:300]}")
            return {"acta": url, **datos}, None
    return None, motivo


def votantes():
    """{id de la sesión: {idLegislador}} de quienes votaron, según los datos abiertos. Las sesiones llevan el mismo número en SILPY."""
    carpeta = palabras.RAIZ / "datos" / "fuente" / palabras.PERIODO
    sesion = {str(v["idVotacion"]): ((v.get("tramitacion") or {}).get("idSesion") or {}).get("idSesion")
              for v in json.loads((carpeta / "votaciones.json").read_text("utf-8"))}
    salida = {}
    with open(carpeta / "votos.csv", encoding="utf-8-sig", newline="") as f:
        for x in csv.DictReader(f):
            if x["sentidoVotacion"] not in SIN_VOTO and sesion.get(x["idVotacion"]):
                salida.setdefault(sesion[x["idVotacion"]], set()).add(int(x["idLegislador"]))
    return salida


def renovar(carpeta, previo, recientes):
    carpeta.mkdir(parents=True, exist_ok=True)
    personas = senadores()
    antes = {s["sesion"]: s for s in previo.get("sesiones", [])}
    motivos = {s["sesion"]: s["motivo"] for s in previo.get("excluidas", [])}
    sesiones = [s for s in listar(int(palabras.PERIODO[:4])) if s["fecha"] >= DESDE]
    if faltan := set(antes) - {s["id"] for s in sesiones}:
        raise ValueError(f"sesiones que ya no están en SILPY: {sorted(faltan)}")
    desde = (date.fromisoformat(previo["leido"]) - timedelta(days=DIAS_SIN_ACTA)).isoformat() if recientes and previo.get("leido") else ""
    votaron, buenas, excluidas, leidas = votantes(), [], [], 0
    for s in sesiones:
        base = {"sesion": s["id"], "fecha": s["fecha"], "tipo": s["tipo"], "numero": s["numero"], "url": SESION + str(s["id"])}
        if desde and (s["id"] in antes or (s["id"] in motivos and s["fecha"] < desde)):
            datos, motivo = antes.get(s["id"]), motivos.get(s["id"])
        else:
            datos, motivo = armar(s, carpeta, personas)
            leidas += 1
        if datos:
            ausentes = set(datos["conAviso"]) | set(datos["otrosAusentes"])
            buenas.append({**base, **datos, "votaron": sorted(ausentes & votaron.get(s["id"], set()))})
        else:
            excluidas.append({**base, "motivo": motivo})
    exigir_completo([s for s in antes], [s["sesion"] for s in buenas], "acta")
    print(f"Asistencia del Senado: {len(sesiones)} sesiones, {leidas} leídas ahora; {len(buenas)} con acta que se puede usar")
    for s in buenas:
        if s["sesion"] not in antes and (s["sinUnir"] or s["contradichos"]):
            print(f"REVISAR, acta del {s['fecha']}: sin unir {s['sinUnir']}; en las dos listas {s['contradichos']}")
    ordinarias = {s["fecha"] for s in sesiones if s["tipo"] == "ORDINARIA"}
    for fecha, sesion, _, _ in NO_COMENZARON:
        if fecha in ordinarias or not any(s["id"] == sesion and s["fecha"] == fecha for s in sesiones):
            print(f"REVISAR, ordinaria que figura como no comenzada: {fecha}")
    print(f"{sum(1 for s in buenas if s['sinQuorum'])} sesiones levantadas por falta de quórum")
    for x in excluidas:
        if x["motivo"] != SIN_ACTA and motivos.get(x["sesion"]) != x["motivo"]:
            print(f"REVISAR, sesión del {x['fecha']} que no se usa: {x['motivo']}")
    no_comenzaron = [{"fecha": f, "sesion": s, "url": SESION + str(s), "documento": d, "texto": x} for f, s, d, x in NO_COMENZARON]
    una = lambda lista: "[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in lista) + "\n]"
    return f'{{"fuente": "{LISTADO}", "leido": "{hoy()}", "sesiones": {una(buenas)}, "excluidas": {una(excluidas)}, "noComenzaron": {una(no_comenzaron)}}}'


def principal(argumentos=None):
    return ejecutar("asistencia_senado", SALIDA, renovar, argumentos)


if __name__ == "__main__":
    sys.exit(principal())
