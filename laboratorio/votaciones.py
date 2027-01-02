"""Votaciones de la Cámara de Diputados publicadas en Sesión Digital (#195).

    python -m laboratorio.votaciones CARPETA [--recientes]

CARPETA guarda, fuera del repositorio, las páginas de sesión y las planillas. Solo se pide lo que falte: para volver a
leer, usar una carpeta vacía. Con --recientes se leen solo las últimas sesiones (laboratorio/renovacion.py).
Escribe laboratorio/datos/votaciones-diputados.json, salvo que la lectura falle o venga incompleta.

Criterios:
- Una planilla se usa solo si la cantidad de nombres de cada grupo es la que ella misma declara y si cada nombre
  se pudo unir a un único diputado. Las demás quedan en "excluidas", con el motivo.
- La planilla nombra a quienes votaron. Quien no figura no se cuenta como ausente: no se dice por qué falta.
- Tipo: control de quórum, moción o proyecto, según el rótulo del enlace y lo que dice la planilla (tipo_de).
- Asunto, expedientes, resultado y significado del voto salen de la planilla. La página de la sesión completa el
  expediente si falta y agrega la decisión que quedó asentada.
- "Sí" y "No" significan lo que dice la propia planilla: en algunas, "Sí" es rechazar.
- Las votaciones que también están en los datos abiertos se marcan con su identificador (enApi).
"""

import collections
import csv
import html
import json
import re
import subprocess
import sys
import unicodedata
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, unquote, urljoin

from laboratorio.renovacion import MINIMO, ejecutar, exigir_completo, hoy, no_existe, por_leer

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / "datos" / "fuente" / "2023-2028"
SALIDA = RAIZ / "laboratorio" / "datos" / "votaciones-diputados.json"
PLANILLAS = (".odt", ".ods")
NO_ESTA = "no se pudo descargar"
SIN_UNIR = "nombres sin un único diputado: "

# Nombres de las planillas que no alcanzan para reconocer a la persona con los de datos/. Revisados uno por uno.
EQUIVALENCIAS = {
    "JuanMa Añazco": 101406,  # Juan Manuel Añazco Vera
    "Fran Petersen": 101408,  # Francisco Osvaldo Manuel Petersen Veiluva
    # Grafías de una sola planilla, con un único diputado posible:
    "Adrián Willy Vaesken": 101444,
    "Cristian Brunaga": 101464,
    "Johanna Vega": 101434,
    "Freddy Franco": 101442,  # Luis Federico Franco Alfaro, único diputado de apellido Franco del período
}

RE_FILA = re.compile(r"<tr\b.*?</tr>", re.S | re.I)
RE_ENLACE = re.compile(r"<a\b[^>]*?href=(?:\"([^\"]*)\"|([^\s>]*))[^>]*>(.*?)</a>", re.S | re.I)
RE_EXPEDIENTE = re.compile(r"\b[SDPE]\s?-\s?\d{5,9}\b")
RE_GRUPO = re.compile(r"^(s[ií]|no|en blanco|abstenci[oó]n(?:es)?)\s*\(\s*votos?\s*:?\s*(\d+)\s*\)$|^(en blanco)$", re.I)
RE_FECHA = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?\s*m)?", re.I)


def sin_tildes(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if not unicodedata.combining(c))


def plano(marcas):
    """Texto visible de un fragmento de HTML, en una línea."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", marcas))).strip()


def leer_sesion(pagina, url):
    """Planillas que enlaza la página de una sesión, con el punto del orden del día en que están.

    La misma fila enlaza el PDF y el formato abierto. Una moción puede ir en una fila propia, debajo de su punto.
    """
    pagina = re.sub(r"<!--.*?-->|<style.*?</style>", "", pagina, flags=re.S)
    salida, punto = [], None
    for fila in RE_FILA.findall(pagina):
        enlaces = [(html.unescape(a or b).replace("\\", "/"), plano(c)) for a, b, c in RE_ENLACE.findall(fila)]
        celdas = [plano(c) for c in re.findall(r"<td\b.*?</td>", fila, re.S | re.I)]
        proyectos = [int(m[1]) for u, _ in enlaces if (m := re.search(r"silpy\.congreso\.gov\.py/web/expediente/(\d+)", u))]
        texto = plano(fila)
        if proyectos or RE_EXPEDIENTE.search(texto):
            punto = {
                "expedientes": list(dict.fromkeys(RE_EXPEDIENTE.findall(texto))),
                "proyectos": list(dict.fromkeys(proyectos)),
            }
        pdfs = [(u, x) for u, x in enlaces if u.lower().endswith(".pdf") and "asistencia" not in u.lower()]
        for u, rotulo in enlaces:
            if not u.lower().endswith(PLANILLAS):
                continue
            base = re.sub(r"\.\w+$", "", u).lower()
            pdf = next((p for p, _ in pdfs if re.sub(r"\.\w+$", "", p).lower() == base), None)
            salida.append({
                "url": urljoin(url, quote(unquote(u))),
                "pdf": urljoin(url, quote(unquote(pdf))) if pdf else None,
                "rotulo": rotulo or None,
                "decision": celdas[-1] if celdas and celdas[-1] and celdas[-1] != rotulo else None,
                "punto": punto,
            })
    return salida


def parrafos(archivo):
    """Párrafos con texto de una planilla ODT u ODS, en orden."""
    with zipfile.ZipFile(archivo) as z:
        x = z.read("content.xml").decode("utf-8")
    x = x[x.find("<office:body"):]
    x = re.sub(r"<text:(?:s|tab)\b[^>]*/>", " ", x)
    partes = re.split(r"</text:p>|</text:h>|<text:line-break/>", x)
    return [t for p in partes if (t := plano(re.sub(r"</?text:span[^>]*>", "", p)))]


def leer_planilla(lineas):
    """{fecha, hora, titulo, significados, resultado, grupos: {SI|NO|BLANCO: (declarados, [nombres])}}"""
    if lineas and re.search("registro de votaci[oó]n nominal", lineas[0], re.I):
        raise ValueError("es un registro entre candidatos o mociones, con otro formato")
    grupos, actual, cabeza = {}, None, []
    for linea in lineas:
        m = RE_GRUPO.match(linea)
        if m:
            clave = {"s": "SI", "n": "NO"}.get(sin_tildes(m[1] or m[3])[0], "BLANCO")
            if clave in grupos:
                raise ValueError(f"el grupo {clave} aparece dos veces")
            grupos[clave] = actual = (int(m[2] or 0), [])  # "En Blanco" sin total: solo sirve si no nombra a nadie
        elif actual is None:
            cabeza.append(linea)
        elif len(linea) > 1 and not re.match(r"(page|p[aá]gina)\s*\d", linea, re.I):  # hay letras sueltas por error
            actual[1].append(linea)
    if "SI" not in grupos or "NO" not in grupos:
        raise ValueError("no tiene los grupos de votos esperados")
    texto = " ".join(cabeza)
    f = RE_FECHA.search(texto)
    # El título puede ocupar varias líneas, hasta el expediente, los significados o el resultado.
    desde = next((i for i, x in enumerate(cabeza) if re.match(r"voto\s*\d", x, re.I)), None)
    titulo = None
    if desde is not None:
        hasta = next((i for i in range(desde + 1, len(cabeza)) if re.match(r"exp|\(?\s*(?:s[ií]|no)\s*[):]|resultado", cabeza[i], re.I)), len(cabeza))
        titulo = " ".join(cabeza[desde:hasta])
    significado = lambda letra: next((m[1].strip(" .-–:") for x in cabeza if (m := re.match(rf"\(?\s*{letra}\s*[):]+\s*(.+)", x, re.I))), None)
    resultado = next((m[1].strip() for x in cabeza if (m := re.search(r"resultado\s*:\s*(.+)", x, re.I))), None)
    hora = None
    if f:
        h = int(f[4]) + (12 if (f[6] or "").lower() == "p" and int(f[4]) < 12 else 0)
        hora = f"{h:02d}:{f[5]}"
    return {
        "fecha": f"{f[3]}-{int(f[2]):02d}-{int(f[1]):02d}" if f else None,
        "hora": hora,
        "titulo": titulo,
        "expedientes": list(dict.fromkeys(e.replace(" ", "") for e in RE_EXPEDIENTE.findall(texto))),
        "si": significado("s[ií]"),
        "no": significado("no"),
        "resultado": resultado,
        "grupos": grupos,
    }


class Personas:
    """Une cada nombre de planilla con un único legislador de la cámara (con "", de las dos). Ante la duda, no une."""

    def __init__(self, legisladores, camara="DIPUTADOS"):
        self.lista = [
            (x["idLegislador"], self.partes(x["nombres"]), self.partes(x["apellidos"]))
            for x in legisladores if camara in x["camaraParlamentario"]
        ]

    @staticmethod
    def partes(nombre):
        return [p for p in re.findall(r"[a-zñ]+", sin_tildes(nombre)) if p not in {"de", "del", "la", "los", "las", "y"}]

    def buscar(self, nombre):
        if nombre in EQUIVALENCIAS:
            return EQUIVALENCIAS[nombre]
        buscadas = self.partes(re.sub(r"\bMa\.", "María", nombre))
        largas, iniciales = {p for p in buscadas if len(p) > 1}, {p for p in buscadas if len(p) == 1}
        puntos = []
        for id_, nombres, apellidos in self.lista:
            propios, familia = largas & set(nombres), largas & set(apellidos)
            sobran = largas - propios - familia
            inicial = {i for i in iniciales if any(p[0] == i for p in nombres + apellidos)}
            # Al menos un apellido y un nombre (o su inicial), y nada que sea de otra persona.
            if familia and (propios or inicial) and not sobran:
                puntos.append((len(propios) + 2 * len(familia) + len(inicial) / 2, id_))
        if not puntos:
            return None
        mayor = max(puntos)[0]
        iguales = [i for n, i in puntos if n == mayor]
        return iguales[0] if len(iguales) == 1 else None


def tipo_de(rotulo, titulo, si):
    """proyecto, mocion o quorum.

    Es de proyecto la que se enlaza como "A consideración", considera un proyecto u otro asunto y no decide sobre el
    trámite: cerrar el debate, aplazar, dar preferencia, pasar a otro punto.
    """
    titulo = re.sub(r"prosecuci[oó]n del estudio", "consideración", titulo or "", flags=re.I)
    if re.search(r"(control|verificaci[oó]n) de qu[oó]rum", f"{rotulo} {titulo}", re.I):
        return "quorum"
    enlazada = re.match(r"a consideraci[oó]n\W*$", rotulo or "", re.I)
    considera = re.search(r"consideraci[oó]n", titulo or "", re.I)
    tramite = re.search(r"preferencia|moci[oó]n de orden", titulo or "", re.I) or re.search(
        r"moci[oó]n|cierre|aplaza|posterga|reconsidera", si or "", re.I)
    return "proyecto" if enlazada and considera and not tramite else "mocion"


def asunto_de(titulo):
    """El título de la planilla sin su numeración ("Voto 15 – P8 - ")."""
    return re.sub(r"^voto\s*\d+\s*[^\w\s]*\s*(?:P\W?\s*\d+\s*(?:\([^)]*\)|\w{1,3}\b)?)?[^\w“\"(]*(?:P?\d+\w?\s*[–-]+\s*)?", "", titulo or "", flags=re.I).strip() or None


def armar(sesion, enlace, planilla, personas, proyecto_de):
    """(votación, None) o (None, motivo)."""
    votos, dudosos = {}, []
    for clave, (declarados, nombres) in planilla["grupos"].items():
        if len(nombres) != declarados:
            return None, f"declara {declarados} votos {clave} y nombra a {len(nombres)}"
        for n in nombres:
            id_ = personas.buscar(n)
            if id_ is None:
                dudosos.append(n)
            elif id_ in votos:
                return None, f"{n} figura dos veces"
            else:
                votos[id_] = clave
    if dudosos:
        return None, SIN_UNIR + ", ".join(dudosos)
    fecha = sesion["_propio"]["fecha"]
    if planilla["fecha"] and planilla["fecha"] != fecha:
        return None, f"la planilla dice {planilla['fecha']} y la sesión es del {fecha}"
    if not votos:
        return None, "no tiene votos"
    tipo = tipo_de(enlace["rotulo"], planilla["titulo"], planilla["si"])
    punto = enlace["punto"] if tipo == "proyecto" and enlace["punto"] else {"expedientes": [], "proyectos": []}
    expedientes = planilla["expedientes"] or punto["expedientes"]
    proyectos = [proyecto_de[e] for e in expedientes if e in proyecto_de]
    if expedientes == punto["expedientes"] and not proyectos:
        proyectos = punto["proyectos"]
    return {
        "id": f"{sesion['idSesion']}/{unquote(enlace['url']).rsplit('/', 1)[-1].rsplit('.', 1)[0]}",
        "sesion": sesion["idSesion"],
        "fecha": fecha,
        "hora": planilla["hora"],
        "tipo": tipo,
        "rotulo": enlace["rotulo"],
        "asunto": asunto_de(planilla["titulo"]),
        "expedientes": expedientes,
        "proyectos": proyectos,
        "si": planilla["si"],
        "no": planilla["no"],
        "resultado": planilla["resultado"],
        "decision": enlace["decision"],
        "url": enlace["url"],
        "pdf": enlace["pdf"],
        "totales": {k: planilla["grupos"].get(k, (0,))[0] for k in ("SI", "NO", "BLANCO")},
        "votos": {str(k): v for k, v in sorted(votos.items())},
        "enApi": None,
    }, None


EN_API = {"SI": "SI", "NO": "NO", "ABSTENCIÓN/BLANCO": "BLANCO"}


def votos_api(ruta):
    """{idVotacion: {idLegislador: SI|NO|BLANCO}} de los datos abiertos, sin los ausentes."""
    salida = collections.defaultdict(dict)
    for v in csv.DictReader(ruta.read_text(encoding="utf-8-sig").splitlines()):
        if v["sentidoVotacion"] in EN_API:
            salida[int(v["idVotacion"])][v["idLegislador"]] = EN_API[v["sentidoVotacion"]]
    return salida


def mismo_asunto(votacion, a):
    """La votación de la API es del mismo proyecto o repite el texto de la planilla."""
    if a["proyecto"]["idProyecto"] in votacion["proyectos"] or a["proyecto"].get("expedienteCamara") in votacion["expedientes"]:
        return True
    suyo, mio = (re.sub(r"\W+", "", sin_tildes(x or "")) for x in (a.get("descripcion"), votacion["asunto"]))
    return min(len(suyo), len(mio)) > 40 and (mio in suyo or suyo in mio)


def unir_con_api(votaciones, api, votos):
    """Marca enApi en las votaciones que ya están en los datos abiertos: de la misma fecha, y con los votos idénticos o
    con el mismo asunto y hasta un 25 % de votos distintos. Primero, las más parecidas: a veces la API asocia una
    votación a otro proyecto. Devuelve [(votación, votación de la API, votos distintos)]."""
    por_fecha = collections.defaultdict(list)
    for a in api:
        t = a["tramitacion"]
        if t["camaraTramite"] == "CAMARA DE DIPUTADOS" and a.get("proyecto"):
            por_fecha[t["_propio"]["fechaTramite"]].append(a)
    pares = []
    for v in votaciones:
        for a in por_fecha.get(v["fecha"], []):
            suyos = votos.get(a["idVotacion"], {})
            distintos = {k for k in {*v["votos"], *suyos} if v["votos"].get(k) != suyos.get(k)}
            mismo = mismo_asunto(v, a)
            if not distintos or (mismo and len(distintos) <= 0.25 * len(v["votos"])):
                pares.append((len(distintos), not mismo, v["id"], a["idVotacion"], v, a, distintos))
    usados, salida = set(), []
    for _, _, idv, ida, v, a, distintos in sorted(pares, key=lambda x: x[:4]):
        if idv in usados or ida in usados:
            continue
        usados |= {idv, ida}
        v["enApi"] = ida
        salida.append((v, a, distintos))
    return salida


def bajar(url, archivo):
    if not (archivo.exists() and archivo.stat().st_size):
        parcial = archivo.with_suffix(archivo.suffix + ".t")
        subprocess.run(["curl", "-sfL", "--ssl-no-revoke", "--retry", "2", "-m", "60", "-o", str(parcial), url], check=True)
        parcial.replace(archivo)
    return archivo


def leer_planillas(carpeta, sesiones, personas, proyecto_de, vistas):
    """(votaciones, excluidas) de esas sesiones, sin las direcciones ya `vistas`."""
    votaciones, excluidas, trabajos = [], [], []
    with ThreadPoolExecutor(4) as hilos:
        paginas = list(hilos.map(lambda s: bajar(s["url"], carpeta / "sd" / f"{s['idSesion']}.htm"), sesiones))
        for s, archivo in zip(sesiones, paginas):
            for e in leer_sesion(archivo.read_bytes().decode("windows-1252", errors="replace"), s["url"]):
                if e["url"] not in vistas:
                    vistas.add(e["url"])
                    trabajos.append((s, e))
        nombre = lambda s, e: carpeta / "odt" / f"{s['idSesion']}__{unquote(e['url']).rsplit('/', 1)[-1].replace(' ', '_')}"

        def planilla(t):
            try:
                return leer_planilla(parrafos(bajar(t[1]["url"], nombre(*t))))
            except subprocess.CalledProcessError:
                if no_existe(t[1]["url"]):
                    return NO_ESTA
                raise RuntimeError(f"no responde: {t[1]['url']}") from None
            except (ValueError, KeyError, zipfile.BadZipFile) as e:
                return f"no se pudo leer: {e}"

        leidas = list(hilos.map(planilla, trabajos))
    for (s, e), p in zip(trabajos, leidas):
        v, motivo = (None, p) if isinstance(p, str) else armar(s, e, p, personas, proyecto_de)
        if v:
            votaciones.append(v)
        else:
            excluidas.append({"sesion": s["idSesion"], "fecha": s["_propio"]["fecha"], "rotulo": e["rotulo"], "url": e["url"], "motivo": motivo})
    return votaciones, excluidas


def para_revisar(excluidas, previo):
    """De las planillas excluidas, las que antes se usaban y las nuevas con un nombre sin unir o un archivo que falta."""
    usadas, conocidas = {v["url"] for v in previo.get("votaciones", [])}, {(x["url"], x["motivo"]) for x in previo.get("excluidas", [])}
    return [
        x for x in excluidas if x["url"] in usadas
        or (x["url"], x["motivo"]) not in conocidas and (x["motivo"] == NO_ESTA or x["motivo"].startswith(SIN_UNIR))
    ]


def renovar(carpeta, previo, recientes):
    """El contenido nuevo de SALIDA."""
    (carpeta / "sd").mkdir(parents=True, exist_ok=True)
    (carpeta / "odt").mkdir(exist_ok=True)
    leer = lambda n: json.loads((DATOS / n).read_text(encoding="utf-8"))
    todas, personas = leer("sesiones-diputados.json"), Personas(leer("legisladores.json"))
    proyecto_de = {
        x["expedienteCamara"]: x["idProyecto"]
        for archivo in ("expedientes.json", "proyectos.json", "proyectos-recientes.json") for x in leer(archivo) if x.get("expedienteCamara")
    }
    sesiones = por_leer(todas, previo, recientes)
    leidas = {s["idSesion"] for s in sesiones}
    # Sin --recientes no queda nada de antes, aunque la sesión ya no figure en la lista.
    quedan = lambda clave: [x for x in previo.get(clave, []) if x["sesion"] not in leidas] if len(sesiones) < len(todas) else []
    votaciones, excluidas = [{**v, "enApi": None} for v in quedan("votaciones")], quedan("excluidas")
    nuevas, otras = leer_planillas(carpeta, sesiones, personas, proyecto_de, {x["url"] for x in votaciones + excluidas})
    votaciones += nuevas
    excluidas += otras
    sesion = lambda lista: [x["sesion"] for x in lista]
    exigir_completo(sesion(previo.get("votaciones", []) + previo.get("excluidas", [])), sesion(votaciones + excluidas), "planillas")
    exigir_completo([], sesion(votaciones), "votaciones")
    if len(votaciones) < len(previo.get("votaciones", [])) * MINIMO:
        raise ValueError(f"se pueden usar {len(votaciones)} planillas y antes {len(previo['votaciones'])}")
    votaciones.sort(key=lambda v: (v["fecha"], v["sesion"], v["hora"] or "", v["id"]))
    excluidas.sort(key=lambda x: x["fecha"])
    api = [a for a in leer("votaciones.json") if a["tramitacion"]["camaraTramite"] == "CAMARA DE DIPUTADOS"]
    fecha_de = lambda a: a["tramitacion"]["_propio"]["fechaTramite"]
    pares = unir_con_api(votaciones, api, votos_api(DATOS / "votos.csv"))
    unidas = {a["idVotacion"] for _, a, _ in pares}
    del_periodo = [a for a in api if fecha_de(a) >= votaciones[0]["fecha"]]
    diferencias = [
        {"id": v["id"], "enApi": a["idVotacion"], "legisladores": sorted(d)} for v, a, d in pares if d
    ]
    print(f"{len(todas)} sesiones, {len(sesiones)} leídas ahora; {len(votaciones) + len(excluidas)} planillas; {len(votaciones)} usadas; {len(excluidas)} excluidas")
    print("Por tipo:", dict(collections.Counter(v["tipo"] for v in votaciones)))
    print(f"En los datos abiertos: {len(pares)}; idénticas voto por voto: {len(pares) - len(diferencias)}")
    for x in para_revisar(excluidas, previo):
        print(f"REVISAR, planilla sin usar del {x['fecha']}: {x['motivo']} {x['url']}")
    return json.dumps({
        "fuente": "https://diputados.gov.py/sesiones/sesion-digital",
        "leido": hoy(),
        "planillas": len(votaciones) + len(excluidas),
        "votaciones": votaciones,
        "excluidas": excluidas,
        "diferencias": diferencias,
        "apiSinPlanilla": [a["idVotacion"] for a in del_periodo if a["idVotacion"] not in unidas],
        # Las de los datos abiertos con los que se comparó, que pueden ser más nuevos que los de esta rama.
        "abiertas": {"hasta": max(map(fecha_de, api)), "porMes": dict(sorted(collections.Counter(fecha_de(a)[:7] for a in del_periodo).items()))},
    }, ensure_ascii=False, indent=1, sort_keys=True)


if __name__ == "__main__":
    sys.exit(ejecutar("votaciones", SALIDA, renovar))
