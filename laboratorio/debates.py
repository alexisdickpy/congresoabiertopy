"""Separa por orador y por página el texto de los Diarios de Sesiones de Diputados (#198).

Uso, desde la raíz del repositorio:

    python -m laboratorio.debates CARPETA_DE_PDF [--recientes]

Descarga en esa carpeta (fuera del repositorio) los diarios que falten y escribe un archivo por diario en
laboratorio/datos/debates/, con las reglas de laboratorio/palabras.py. El texto queda como lo da el PDF, sin corregir.
Con --recientes se leen los diarios nuevos y los de las últimas semanas (laboratorio/renovacion.py). Necesita el
pdftotext de Xpdf, no el de Poppler. Después hay que correr laboratorio.palabras.

Un diario que la Cámara quita de su lista se conserva mientras su PDF siga publicado (#251), con `retirado`: el día en que
se notó. Deja de usarse si el PDF ya no existe o si la lista trae otra versión del mismo diario.

laboratorio/datos/debates-lectura.json guarda el día de la última lectura y los diarios que no se usan, con el motivo.
"""

import bisect
import collections
import json
import re
import subprocess
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

from laboratorio import palabras
from laboratorio.renovacion import DIAS_ATRAS, MINIMO, ejecutar, exigir_completo, hoy, no_existe

DESDE = "2023-07-01"
SIN_FECHA = "sin fecha legible"
SALIDA = palabras.DEBATES
LECTURA = palabras.LECTURA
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


def _curl(url, destino=None):
    orden = ["curl", "-sSLf", "--retry", "2", "-m", "120"]
    if sys.platform == "win32":
        orden.append("--ssl-no-revoke")
    if destino:
        orden += ["-o", str(destino)]
    return subprocess.run([*orden, url], capture_output=True, check=True).stdout


def direcciones():
    """Direcciones de todos los diarios, de la más nueva a la más antigua."""
    def pagina(n):
        html = _curl(f"{palabras.LISTADO}?page={n}").decode("utf-8")
        diarios = re.findall(r'https://[^"]*?/storage/diarios/[^"]+\.pdf', html)
        if not diarios:
            raise ValueError(f"la página {n} del listado no trae diarios")
        return diarios, [int(x) for x in re.findall(r"\?page=(\d+)", html)]

    primera, otras = pagina(1)
    with ThreadPoolExecutor(4) as e:
        resto = list(e.map(lambda n: pagina(n)[0], range(2, max(otras, default=1) + 1)))
    return list(dict.fromkeys(u for lista in [primera, *resto] for u in lista))


def tipo_de(titulo):
    """El primer tipo que aparece: después del título, el diario puede hablar de otra sesión o usar la palabra "especial"."""
    m = re.search(r"EXTRAORDINARIA|ESPECIAL|PREPARATORIA|ORDINARIA", titulo)
    return m and m[0]


def leer(url, carpeta):
    pdf = carpeta / urllib.parse.unquote(url.rsplit("/", 1)[1])
    if not pdf.exists():
        parcial = pdf.with_suffix(".parcial")
        _curl(url.replace(" ", "%20"), parcial)
        parcial.replace(pdf)
    # El texto queda junto al PDF: convertirlo es lo más lento y los diarios publicados no cambian.
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        parcial = pdf.with_suffix(".txt.parcial")
        # -raw respeta el orden interno: sin eso, en las páginas de dos columnas se mezclan los oradores.
        subprocess.run(["pdftotext", "-raw", "-enc", "UTF-8", str(pdf), str(parcial)], capture_output=True, check=True)
        parcial.replace(txt)
    texto = palabras.limpiar(txt.read_text("utf-8", "replace"))
    titulo = texto[:300].upper()
    tipo = tipo_de(titulo)
    return {"url": url, "fecha": palabras.fecha_de(texto), "tipo": tipo, "texto": texto, "txt": str(txt)}


def exigir_xpdf():
    """El pdftotext de Poppler, el de casi todos los Linux, pega palabras en estos PDF ("FRANCOALFARO")."""
    r = subprocess.run(["pdftotext", "-v"], capture_output=True, text=True)
    version = r.stdout + r.stderr  # según el sistema, sale por uno o por otro
    if "xpdfreader" not in version:
        raise RuntimeError(f"hace falta el pdftotext de Xpdf (xpdfreader.com) y este es: {version.splitlines()[0] if version else 'otro'}")


def armar(url, carpeta, personas):
    """(contenido del archivo de un diario, None) o (None, motivo por el que no se usa)."""
    d = leer(url, carpeta)
    if not d["fecha"]:
        return None, SIN_FECHA
    if d["fecha"] < DESDE:
        return None, "es anterior al período"
    dichas = [{"encabezado": e, "idLegislador": personas.buscar(e), "paginas": p} for e, p in _separar(d["txt"])]
    return {"url": url, "fecha": d["fecha"], "tipo": d["tipo"], "intervenciones": dichas}, None


def reemplaza(nuevo, viejo):
    """Si `nuevo` es otra versión de `viejo`: el mismo día y más de la mitad de sus intervenciones, con el mismo texto."""
    dichos = lambda d: {json.dumps(i["paginas"]) for i in d["intervenciones"]}
    suyos = dichos(viejo)
    return nuevo["fecha"] == viejo["fecha"] and len(suyos & dichos(nuevo)) * 2 > len(suyos)


def renovar(carpeta, previo, recientes):
    """Actualiza debates/ y devuelve el contenido nuevo de LECTURA."""
    exigir_xpdf()
    carpeta.mkdir(parents=True, exist_ok=True)
    personas = palabras.diputados()
    antes = {d["url"]: d for a in sorted(SALIDA.glob("*.json")) for d in [json.loads(a.read_text("utf-8"))]}
    listado = direcciones()
    descartados, desde = {}, ""
    if recientes and previo.get("leido"):
        descartados = {u: m for u, m in previo["descartados"].items() if u in listado}
        desde = (date.fromisoformat(previo["leido"]) - timedelta(days=DIAS_ATRAS)).isoformat()
    por_leer = [u for u in listado if u not in descartados and (u not in antes or antes[u]["fecha"] >= desde)]
    with ThreadPoolExecutor(4) as e:
        leidos = dict(zip(por_leer, e.map(lambda u: armar(u, carpeta, personas), por_leer)))
    # Primero los que ya estaban: si el mismo diario se publica otra vez con otra dirección, queda el primero.
    ahora, vistos = {}, set()
    for u in sorted(listado, key=lambda u: u not in antes):
        if u in descartados:
            continue
        d, motivo = leidos[u] if u in leidos else (antes[u], None)
        if d:
            d.pop("retirado", None)  # volvió a la lista
            for i in d["intervenciones"]:
                i["idLegislador"] = personas.buscar(i["encabezado"])
            huella = json.dumps([d["fecha"], d["intervenciones"]])
            motivo = "repite otro diario" if d["intervenciones"] and huella in vistos else None
            vistos.add(huella)
        if motivo:
            descartados[u] = motivo
        else:
            ahora[u] = d
    if len(ahora) < sum("retirado" not in d for d in antes.values()) * MINIMO:
        raise ValueError(f"trae {len(ahora)} diarios y había {len(antes)}")
    retirados, quitados, avisos = {}, [], []
    for u in (u for u in antes if u not in listado):
        if any(reemplaza(d, antes[u]) for d in ahora.values()):
            quitados.append(u)
            avisos.append(f"REVISAR, diario que ya no está en el listado, reemplazado por otra versión: {u}")
        elif no_existe(u.replace(" ", "%20")):
            quitados.append(u)
            avisos.append(f"REVISAR, diario que ya no está publicado, se quitó: {u}")
        else:
            retirados[u] = {**antes[u], "retirado": antes[u].get("retirado") or hoy()}
            for i in retirados[u]["intervenciones"]:
                i["idLegislador"] = personas.buscar(i["encabezado"])
            if "retirado" not in antes[u]:
                avisos.append(f"REVISAR, diario que ya no está en el listado, se conserva: {u}")
    ahora |= retirados
    de = lambda diarios: [u for u, d in diarios.items() if u not in quitados for _ in d["intervenciones"]]
    exigir_completo(list(antes), list({**dict.fromkeys(quitados), **ahora}), "diarios")
    exigir_completo(de(antes), de(ahora), "intervenciones")
    archivos = {nombre_de(u): d for u, d in ahora.items()}
    if len(archivos) < len(ahora):
        raise ValueError("dos diarios con el mismo nombre de archivo")

    SALIDA.mkdir(parents=True, exist_ok=True)
    for viejo in SALIDA.glob("*.json"):
        if viejo.stem not in archivos:
            viejo.unlink()
    for nombre, d in archivos.items():
        # Una intervención por línea, para que los cambios se puedan leer.
        cuerpo = json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace('{"encabezado"', '\n{"encabezado"')
        (SALIDA / f"{nombre}.json").write_text(cuerpo + "\n", "utf-8", newline="\n")

    largo = collections.Counter()
    for d in ahora.values():
        for i in d["intervenciones"]:
            largo["unidas" if i["idLegislador"] else "sin unir"] += sum(len(t.split()) for _, t in i["paginas"])
    print(f"Debates: {len(listado)} diarios publicados, {len(por_leer)} leídos ahora; {len(ahora)} en uso, hasta el "
          f"{max(d['fecha'] for d in ahora.values())}; palabras {dict(largo)}")
    for aviso in avisos:
        print(aviso)
    for u, motivo in descartados.items():
        if motivo == SIN_FECHA and u not in previo.get("descartados", {}):
            print("REVISAR, diario sin fecha legible, no se usa:", u)
    conocidos = {i["encabezado"] for d in antes.values() for i in d["intervenciones"] if not i["idLegislador"]}
    for u, d in ahora.items():
        if u not in antes and not d["intervenciones"]:
            print("REVISAR, diario sin intervenciones legibles:", u)
        for e in sorted({i["encabezado"] for i in d["intervenciones"] if not i["idLegislador"] and "DIPUTAD" in i["encabezado"]} - conocidos):
            print(f"REVISAR, orador sin identificar el {d['fecha']}: {e}")
    return json.dumps({"fuente": palabras.LISTADO, "leido": hoy(), "descartados": dict(sorted(descartados.items()))}, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.exit(ejecutar("debates", LECTURA, renovar))
