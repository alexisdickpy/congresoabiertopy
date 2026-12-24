"""Separa por orador y por página el texto de los Diarios de Sesiones de Diputados (#198).

Uso, desde la raíz del repositorio:

    python -m laboratorio.debates CARPETA_DE_PDF

Usa la misma carpeta y las mismas reglas que laboratorio/palabras.py y escribe un archivo por diario en
laboratorio/datos/debates/. El texto queda como lo da el PDF, sin corregir.
"""

import bisect
import collections
import json
import re
import sys
import urllib.parse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from laboratorio import palabras

SALIDA = palabras.RAIZ / "laboratorio" / "datos" / "debates"
#: Decisiones que anota el diario ("-APROBADO-"): no las dice el orador. Se marca el corte.
ANOTACION = re.compile(r"-[A-ZÁÉÍÓÚÑ ,.]{4,}-")


def por_paginas(texto):
    """(texto corrido, inicio de cada página dentro de él). Las páginas se cuentan como en el PDF."""
    corrido, inicios = "", []
    for pagina in texto.removesuffix("\f").split("\f"):
        limpio = palabras.limpiar(pagina).strip()
        if corrido and limpio:
            corrido += " "
        inicios.append(len(corrido))
        corrido += limpio
    return corrido, inicios


def intervenciones(texto):
    """[(encabezado, [[página, texto], …])], sin la conducción de la sesión ni la lectura de Secretaría."""
    corrido, inicios = por_paginas(texto)
    marcas = list(palabras.ENCABEZADO.finditer(corrido))
    salida = []
    for m, siguiente in zip(marcas, [*marcas[1:], None]):
        encabezado = m[1].strip()
        if palabras.CONDUCCION.search(encabezado):
            continue
        desde, hasta = m.end(), siguiente.start() if siguiente else len(corrido)
        partes = []
        while desde < hasta:
            # Si hay páginas vacías que empiezan en el mismo lugar, vale la última: es la que tiene el texto.
            pagina = bisect.bisect_right(inicios, desde)
            fin = min(hasta, inicios[pagina]) if pagina < len(inicios) else hasta
            tramo = re.sub(r"\s+", " ", ANOTACION.sub(" […] ", corrido[desde:fin])).strip()
            if re.search(r"\w", tramo):
                partes.append([pagina, tramo])
            desde = fin
        if partes:
            salida.append((encabezado, partes))
    return salida


def _separar(ruta):
    return intervenciones(Path(ruta).read_text("utf-8", "replace"))


def nombre_de(url):
    """Nombre de archivo de un diario, a partir del de su PDF."""
    return re.sub(r"[^a-z0-9]+", "-", palabras.sin_tildes(urllib.parse.unquote(url.rsplit("/", 1)[1])).removesuffix(".pdf")).strip("-")


def principal(carpeta):
    usados, publicados = palabras.diarios(carpeta)
    personas = palabras.diputados()
    SALIDA.mkdir(parents=True, exist_ok=True)
    nombres = [nombre_de(d["url"]) for d in usados]
    assert len(set(nombres)) == len(nombres), "Dos diarios con el mismo nombre de archivo"
    cuenta, sin_unir = collections.Counter(), collections.Counter()
    with ProcessPoolExecutor(4) as e:
        for d, nombre, partes in zip(usados, nombres, e.map(_separar, [d["txt"] for d in usados])):
            dichas = []
            for encabezado, paginas in partes:
                id_ = personas.buscar(encabezado)
                largo = sum(len(t.split()) for _, t in paginas)
                cuenta["unidas" if id_ else "sin unir"] += largo
                if not id_:
                    sin_unir[encabezado] += largo
                dichas.append({"encabezado": encabezado, "idLegislador": id_, "paginas": paginas})
            datos = {"url": d["url"], "fecha": d["fecha"], "tipo": d["tipo"], "intervenciones": dichas}
            cuenta["intervenciones"] += len(dichas)
            # Una intervención por línea, para que los cambios se puedan leer.
            cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":")).replace('{"encabezado"', '\n{"encabezado"')
            (SALIDA / f"{nombre}.json").write_text(cuerpo + "\n", "utf-8", newline="\n")
    for viejo in SALIDA.glob("*.json"):
        if viejo.stem not in nombres:
            print("Ya no está publicado:", viejo.name)
    print(f"{len(usados)} diarios de {publicados}; palabras e intervenciones: {dict(cuenta)}")
    print("Más texto sin unir a un diputado:", sin_unir.most_common(25))


if __name__ == "__main__":
    principal(sys.argv[1])
