"""Viajes oficiales de los legisladores, según las listas de transparencia de cada cámara (#199).

    python -m laboratorio.viajes CARPETA

CARPETA guarda, fuera del repositorio, las páginas ya leídas. Para renovar, borrar de ahí diputados.html, senado.html y
las páginas de los meses recientes (senado-NNN.html). Escribe laboratorio/datos/viajes.json.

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

import json
import re
import sys
import time
from collections import Counter
from pathlib import Path
from urllib.parse import quote, urlsplit

from laboratorio.votaciones import DATOS, RAIZ, Personas, bajar, plano

SALIDA = RAIZ / "laboratorio" / "datos" / "viajes.json"
DIPUTADOS = "https://diputados.gov.py/transparencia/viajes-parlamentarios"
SENADO = ("https://www.senado.gov.py/index.php/enlaces-adicionales/menu-transparencia-activa/"
          "sub-menu-detalles-de-viajes-nacionales-e-internacionales.html")
DESDE = "2023-07"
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
    raise SystemExit(f"No responde: {url}")


def principal(carpeta):
    carpeta = Path(carpeta)
    legisladores = json.loads((DATOS / "legisladores.json").read_text("utf-8"))
    viajes, funcionarios, sin_unir = leer_diputados(
        bajar_lista(DIPUTADOS, carpeta / "diputados.html", "<tbody"), Personas(legisladores), Personas(legisladores, ""))
    print(f"Diputados: {len(viajes)} viajes; {funcionarios} de funcionarios; sin identificar: {sin_unir}")
    todos, senado, total, otros = Personas(legisladores, ""), [], 0, Counter()
    indice = leer_indice(bajar_lista(SENADO, carpeta / "senado.html", "idMision="))
    for numero, mes in indice:
        lista = f"{SENADO}?idMision={numero}"
        suyos, filas_, ajenos = leer_senado(bajar_lista(lista, carpeta / f"senado-{numero}.html", "Detalle de Informes"), todos, mes)
        senado += [{**v, "lista": lista} for v in suyos]
        total += filas_
        otros.update(ajenos)
    print(f"Senado: {len(indice)} listas, {total} filas, {len(senado)} de legisladores")
    print("Senado, sin identificar:", dict(otros.most_common()))
    orden = lambda v: (v.get("mesLista", v["fecha"]), v["legisladores"], v["destino"])
    salida = {
        "diputados": {"fuente": DIPUTADOS, "funcionarios": funcionarios, "sinIdentificar": len(sin_unir), "viajes": sorted(viajes, key=orden, reverse=True)},
        "senado": {"fuente": SENADO, "hastaMes": max(m for _, m in indice), "desdeMes": min(m for _, m in indice),
                   "otrasFilas": total - len(senado), "viajes": sorted(senado, key=orden, reverse=True)},
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")


if __name__ == "__main__":
    principal(sys.argv[1])
