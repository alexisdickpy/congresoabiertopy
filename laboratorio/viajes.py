"""Viajes oficiales de los legisladores, según las listas de transparencia de cada cámara (#199).

    python -m laboratorio.viajes CARPETA [--camara diputados|senado] [--recientes]

CARPETA guarda, fuera del repositorio, las páginas ya leídas: con una carpeta vacía se lee todo de nuevo. Con --recientes,
del Senado se leen solo las listas nuevas y las de los últimos meses; el resto queda como estaba. Escribe
laboratorio/datos/viajes.json.

Si una cámara no responde, cambia su página o devuelve muchos menos viajes que antes, se conserva su última copia y el
programa termina con error (#215).

Criterios:
- Las cámaras publican distinto y van por separado: no se suman ni se comparan.
- Solo legisladores del período. Las filas de funcionarios y de personas que no se identifican como legisladores no se
  copian: queda la cantidad, sin nombres.
- Un nombre se une a un legislador solo si hay una única opción (las reglas de laboratorio.votaciones). Si una fila de
  Diputados nombra a varios, tienen que identificarse todos. "Varios Diputados" queda como grupo, sin deducir quiénes.
- La lista del Senado no dice el cargo y mezcla legisladores de las dos cámaras con funcionarios: además del nombre, tiene
  que figurar el primer apellido. "Lilian González" no es la senadora Lilian Samaniego González.
- La fecha de Diputados es a veces la del viaje y a veces la de entrada del informe: se muestra como fecha de la lista.
- Un mismo informe de los mismos legisladores listado dos veces en Diputados va una sola vez, con "otrasFechas".
- Fechas, destinos, motivos y montos van como los publica cada cámara. Una fecha que no puede ser lleva "fechaDudosa"
  y, en el Senado, el mes de la lista.
"""

import argparse
import json
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from difflib import get_close_matches
from pathlib import Path
from urllib.parse import quote, urlsplit

from laboratorio.votaciones import DATOS, RAIZ, Personas, bajar, plano

SALIDA = RAIZ / "laboratorio" / "datos" / "viajes.json"
DIPUTADOS = "https://diputados.gov.py/transparencia/viajes-parlamentarios"
SENADO = ("https://www.senado.gov.py/index.php/enlaces-adicionales/menu-transparencia-activa/"
          "sub-menu-detalles-de-viajes-nacionales-e-internacionales.html")
DESDE = "2023-07"
# Con --recientes se vuelven a leer las listas de estos últimos meses: las cámaras agregan informes con demora.
MESES_RECIENTES = 4
# Menos viajes que esta parte de los que había es señal de una página incompleta.
MINIMO = 0.95
DIAS_SIN_LEER = 15  # más que esto sin leer una cámara es señal de que su tarea semanal no está corriendo
PAUSA = 2  # segundos entre páginas del Senado
# Erratas de las listas: el nombre publicado y el que corresponde. Cada una, con una sola persona posible en su cámara.
ERRATAS = {
    "Leonardo Sainz Arce": "Leonardo Saiz Arce",
    "Orlando Arevalos": "Orlando Arévalo",
    "LUIS MARIA GONZALEZ VAEZKEN": "Luis María González Vaesken",
    "SEBASTIAN REMESOSWKI": "Sebastián Remesowski",
    "Cleto Ginenez": "Cleto Gimenez",
    "Silvio Alberto Ovelar Benitez": "Silvio Adalberto Ovelar Benítez",
    "Zacarías Irún": "Javier Zacarías Irún",
    "Rodrigo Gamarrra": "Rodrigo Gamarra",
    "Rafael Fillizola": "Rafael Filizzola",
    "Walter Kobykanski": "Walter Kobylanski",
    "Walter Kobyulanski": "Walter Kobylanski",
    "Pedro Días Verón": "Pedro Díaz Verón",
    "Juan Maciel": "Juan Ramón Maciel",
    "Kathia Gonzalez": "Kattya González",
    "Ever Villlalba": "Ever Villalba",
    "Lider Amarillla": "Lider Amarilla",
    "Césa Cerini": "César Cerini",
}
# En la lista del Senado: viaja como acompañante de comisiones del Senado y nada confirma que sea el diputado homónimo.
HOMONIMOS = {"Roberto Gonzalez"}

RE_CARGO = re.compile(r"\b(?:dip(?:utad[oa])?|sen(?:ador(?:a)?)?|nac(?:ional)?)\b\.?\s*", re.I)
RE_GRUPO = re.compile(r"\s*vari[oa]s\s+(diputad[oa]s|parlamentari[oa]s|legislador[ea]s)", re.I)
RE_FUNCIONARIO = re.compile(r"\s*(funcionari[oa]|varios funcionarios|lic\b)", re.I)


def iso(fecha):
    """AAAA-MM-DD de dd/mm/aa o dd/mm/aaaa."""
    d, m, a = fecha.strip().split("/")
    return f"{a if len(a) == 4 else '20' + a}-{m}-{d}"


def filas(pagina):
    """[(textos de las celdas, [enlaces])] de las tablas de la página."""
    return [
        ([plano(c) for c in re.findall(r"<td\b.*?</td>", f, re.S)], re.findall(r'href="([^"]+)"', f))
        for f in re.findall(r"<tr\b.*?</tr>", pagina, re.S)
    ]


def enlace(url):
    """La dirección, con los espacios y tildes codificados."""
    p = urlsplit(url.strip())
    return f"{p.scheme}://{p.netloc}{quote(p.path, safe='/%()')}" + (f"?{p.query}" if p.query else "")


def buscar(nombre, personas, con_apellido=False):
    nombre = RE_CARGO.sub("", nombre).strip()
    nombre = ERRATAS.get(nombre, nombre)
    id_ = personas.buscar(nombre)
    if id_ and con_apellido:
        apellidos = next(a for i, _, a in personas.lista if i == id_)
        if apellidos[0] not in personas.partes(nombre):
            return None
    return id_


def identificar(texto, personas, *otras):
    """Los legisladores que nombra una celda, o None si alguno no se identifica."""
    entero = buscar(texto, personas)
    if entero:
        return [entero]
    ids = [buscar(n, personas) for n in re.split(r"\s+-\s+|,|\s+y\s+", texto) if RE_CARGO.sub("", n).strip()]
    if ids and None not in ids and len(set(ids)) == len(ids):
        return ids
    return identificar(texto, *otras) if otras else None


def leer_diputados(pagina, *personas):
    """(viajes, funcionarios, [nombres sin identificar]). Busca en cada grupo de personas, en orden."""
    viajes, funcionarios, sin_unir = [], 0, []
    for celdas, enlaces in filas(pagina):
        if len(celdas) < 5:
            continue
        fecha, nombre, motivo, destino = celdas[:4]
        if RE_FUNCIONARIO.match(nombre):
            funcionarios += 1
            continue
        grupo = bool(RE_GRUPO.match(nombre))
        ids = [] if grupo else identificar(nombre, *personas)
        if ids is None:
            sin_unir.append(nombre)
            continue
        viaje = {"fecha": iso(fecha), "legisladores": ids, "motivo": motivo, "destino": destino, "informes": [enlace(u) for u in enlaces]}
        if grupo:
            viaje["grupo"] = nombre
        if viaje["fecha"] < DESDE:
            viaje["fechaDudosa"] = True
        repetido = next((v for v in viajes if ids and v["legisladores"] == ids and v["informes"] == viaje["informes"]), None)
        if repetido:
            repetido.setdefault("otrasFechas", []).append(viaje["fecha"])
        else:
            viajes.append(viaje)
    return viajes, funcionarios, sin_unir


def leer_indice(pagina):
    """[(número de lista, mes)] de los meses del período."""
    vistas = re.findall(r"\[\s*\d\d/(\d\d)/(\d{4})\s*-(?:(?!idMision).)*?idMision=(\d+)", pagina, re.S)
    return [(n, f"{a}-{m}") for m, a, n in vistas if f"{a}-{m}" >= DESDE]


def lejos(fecha, mes):
    """Si la fecha está a un año o más de la lista, o es posterior en más de dos meses."""
    a, m = (int(x) for x in fecha.split("-")[:2])
    b, n = (int(x) for x in mes.split("-"))
    return not -12 < (a - b) * 12 + m - n <= 2


def leer_senado(pagina, personas, mes):
    """(viajes de legisladores, filas en total, [nombres sin identificar])."""
    cabeza = pagina[pagina.index("Detalle de Informes"):]
    organismo = plano(re.search(r"<h5.*?</h5>", cabeza, re.S)[0])
    tipo = "exterior" if "MISION AL EXTERIOR" in cabeza else "interior" if "MISION AL INTERIOR" in cabeza else None
    if not tipo:
        raise ValueError("lista del Senado sin tipo de misión")
    viajes, total, sin_unir = [], 0, []
    for celdas, enlaces in filas(cabeza):
        if len(celdas) < 8:
            continue
        total += 1
        _, nombre, destino, motivo, fechas, asignado, devuelto = celdas[:7]
        id_ = None if nombre in HOMONIMOS else buscar(nombre, personas, con_apellido=True)
        if id_ is None:
            sin_unir.append(nombre)
            continue
        partes = [iso(x) for x in re.findall(r"\d\d/\d\d/\d{4}", fechas)]
        viaje = {
            "fecha": partes[0], "hasta": partes[-1], "legisladores": [id_], "motivo": motivo, "destino": destino,
            "tipo": tipo, "organismo": organismo, "asignado": asignado, "devuelto": devuelto,
            "informes": [enlace(u) for u in enlaces],
        }
        if lejos(viaje["fecha"], mes) or lejos(viaje["hasta"], mes) or viaje["hasta"] < viaje["fecha"]:
            viaje.update(fechaDudosa=True, mesLista=mes)
        viajes.append(viaje)
    return viajes, total, sin_unir


def bajar_lista(url, archivo, marca):
    """La página, si trae lo que tiene que traer. El sitio del Senado falla a ratos: se reintenta con pausa."""
    for espera in (0, 5, 20, 40):
        time.sleep(espera)
        try:
            pagina = bajar(url, archivo).read_text("utf-8")
        except Exception:
            continue
        if marca in pagina:
            return pagina
        archivo.unlink()
    raise RuntimeError(f"No responde: {url}")


def leida(archivo):
    """Día en que se leyó una página, en Paraguay."""
    return datetime.fromtimestamp(archivo.stat().st_mtime, timezone(timedelta(hours=-3))).date().isoformat()


def parecidos(nombres, personas):
    """De los nombres sin identificar, los que podrían ser un legislador mal escrito. Son para revisar a mano."""
    def cerca(partes, propias):
        return any(get_close_matches(p, propias, 1, 0.85) for p in partes if len(p) > 2)
    return sorted({
        n for n in nombres if n not in HOMONIMOS
        if any(cerca(personas.partes(n), apellidos[:1]) and cerca(personas.partes(n), nombres_) for _, nombres_, apellidos in personas.lista)
    })


def orden(v):
    return (v.get("mesLista", v["fecha"]), v["legisladores"], v["destino"])


def renovar_diputados(carpeta, legisladores, previo, recientes):
    archivo = carpeta / "diputados.html"
    viajes, funcionarios, sin_unir = leer_diputados(
        bajar_lista(DIPUTADOS, archivo, "<tbody"), Personas(legisladores), Personas(legisladores, ""))
    print(f"Diputados: {len(viajes)} viajes; {funcionarios} de funcionarios")
    if sin_unir:
        print("REVISAR, Diputados sin identificar:", "; ".join(sin_unir))
    return {"fuente": DIPUTADOS, "leido": leida(archivo), "funcionarios": funcionarios, "sinIdentificar": len(sin_unir),
            "viajes": sorted(viajes, key=orden, reverse=True)}


def por_leer(indice, listas, recientes):
    """Las listas del índice que hay que leer: todas o, con `recientes`, las nuevas y las de los últimos meses."""
    if not recientes:
        return indice
    ultimos = sorted({mes for _, mes in indice})[-MESES_RECIENTES:]
    return [(n, mes) for n, mes in indice if n not in listas or mes in ultimos]


def renovar_senado(carpeta, legisladores, previo, recientes):
    archivo = carpeta / "senado.html"
    indice = leer_indice(bajar_lista(SENADO, archivo, "idMision="))
    if not indice:
        raise ValueError("el índice del Senado no trae listas")
    personas, ajenos = Personas(legisladores, ""), []
    # Filas de cada lista que no son de legisladores: permite conservar las que no se vuelven a leer.
    antes = previo.get("listas", {})
    leer = dict(por_leer(indice, antes, recientes))
    listas = {n: antes[n] for n, _ in indice if n not in leer}
    direccion = lambda n: f"{SENADO}?idMision={n}"
    quedan = {direccion(n) for n in listas}
    viajes = [v for v in previo.get("viajes", []) if v["lista"] in quedan]
    for numero, mes in leer.items():
        pagina = carpeta / f"senado-{numero}.html"
        if not pagina.exists():
            time.sleep(PAUSA)
        suyos, total, otros = leer_senado(bajar_lista(direccion(numero), pagina, "Detalle de Informes"), personas, mes)
        viajes += [{**v, "lista": direccion(numero)} for v in suyos]
        listas[numero] = total - len(suyos)
        ajenos += otros
    print(f"Senado: {len(indice)} listas, {len(leer)} leídas ahora; {len(viajes)} viajes de legisladores")
    if parecidos(ajenos, personas):
        print("REVISAR, Senado con nombres parecidos a los de un legislador:", "; ".join(parecidos(ajenos, personas)))
    return {"fuente": SENADO, "leido": leida(archivo), "hastaMes": max(m for _, m in indice), "desdeMes": min(m for _, m in indice),
            "otrasFilas": sum(listas.values()), "listas": dict(sorted(listas.items(), key=lambda x: int(x[0]))),
            "viajes": sorted(viajes, key=orden, reverse=True)}


RENOVAR = {"diputados": renovar_diputados, "senado": renovar_senado}


def renovar(datos, camaras, carpeta, legisladores, recientes=False):
    """(datos nuevos, {cámara: error}). La cámara que falla conserva su última copia."""
    salida, errores = dict(datos), {}
    for camara in camaras:
        previo = datos.get(camara, {})
        try:
            nuevo = RENOVAR[camara](carpeta, legisladores, previo, recientes)
            hay, habia = len(nuevo["viajes"]), len(previo.get("viajes", []))
            if hay < habia * MINIMO or not hay:
                raise ValueError(f"trae {hay} viajes y había {habia}")
            salida[camara] = nuevo
        except Exception as e:
            errores[camara] = f"{type(e).__name__}: {e}"
    return salida, errores


def atrasadas(datos, hoy):
    """[(cámara, último día leído)] de las que llevan demasiado sin leerse."""
    return [(c, d["leido"]) for c, d in datos.items() if (hoy - date.fromisoformat(d["leido"])).days > DIAS_SIN_LEER]


def principal(argumentos=None):
    p = argparse.ArgumentParser(prog="python -m laboratorio.viajes")
    p.add_argument("carpeta", type=Path)
    p.add_argument("--camara", choices=RENOVAR)
    p.add_argument("--recientes", action="store_true")
    a = p.parse_args(argumentos)
    a.carpeta.mkdir(parents=True, exist_ok=True)
    legisladores = json.loads((DATOS / "legisladores.json").read_text("utf-8"))
    datos = json.loads(SALIDA.read_text("utf-8")) if SALIDA.exists() else {}
    salida, errores = renovar(datos, [a.camara] if a.camara else list(RENOVAR), a.carpeta, legisladores, a.recientes)
    if salida != datos:
        SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    for camara, error in errores.items():
        print(f"ERROR en {camara}, se conserva la última copia. {error}")
    # Los videos los lee la misma tarea que los viajes del Senado, y YouTube pide renovarlos o borrarlos a los 30 días (#217).
    videos = json.loads(SALIDA.with_name("videos-senado.json").read_text("utf-8"))
    # Los salarios del Senado, también (#225). Lo que esa tarea encuentra solo se ve en su computadora: se avisa desde acá.
    salarios = json.loads(SALIDA.with_name("salarios.json").read_text("utf-8"))["senado"]
    for camara, dia in atrasadas({**salida, "videos del Senado": videos, "salarios del Senado": salarios}, date.today()):
        print(f"REVISAR, {camara} sin leer desde el {dia}: su tarea semanal puede no estar corriendo")
    for n in salarios["nominas"]:
        if n.get("sinReconocer"):
            print(f"REVISAR, salarios del Senado, {n['mes']}: conceptos que no se conocen, objeto del gasto {n['sinReconocer']}")
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(principal())
