"""Asistencia a las sesiones de Diputados, según las planillas publicadas en Sesión Digital (#200).

    python -m laboratorio.asistencia CARPETA [--recientes]

CARPETA guarda, fuera del repositorio, las páginas de sesión (la misma que usa laboratorio/votaciones.py) y las planillas.
Necesita el pdftotext de Xpdf. Con --recientes se leen solo las últimas sesiones (laboratorio/renovacion.py).
Va después de laboratorio.votaciones, porque compara con quienes votaron.
Escribe laboratorio/datos/asistencia-diputados.json, salvo que la lectura falle o venga incompleta.

Criterios:
- Una planilla se usa solo si es de esa sesión, si nombra a los 80 diputados, si la cantidad de presentes y de ausentes
  es la que ella misma declara y si cada nombre se pudo unir a un único diputado.
- Si alguien figura ausente y votó en esa sesión, la planilla no se usa.
- Si dos sesiones traen la misma planilla, vale solo para la primera.
- "Raúl Latorre Jorge Avalos" en una sola casilla no se le atribuye a ninguno de los dos.
- Las demás sesiones quedan en "excluidas", con el motivo. No se deduce la asistencia de nadie.
- "Presente" es quien se registró en algún momento: el registro electrónico se suele cerrar al terminar la sesión.
"""

import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, unquote, urljoin

from laboratorio.debates import exigir_xpdf
from laboratorio.renovacion import MINIMO, ejecutar, exigir_completo, hoy, no_existe, por_leer
from laboratorio.votaciones import DATOS, NO_ESTA, RAIZ, RE_ENLACE, SIN_UNIR, Personas, bajar, sin_tildes

SALIDA = RAIZ / "laboratorio" / "datos" / "asistencia-diputados.json"
VOTACIONES = RAIZ / "laboratorio" / "datos" / "votaciones-diputados.json"
BANCAS = 80
SIN_ENLACE = "la página de la sesión no enlaza una planilla"
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "se(?:p)?tiembre", "octubre", "noviembre", "diciembre"]

RE_GRUPO = re.compile(r"^(presente|presentad[oae]|ausente)s?\s*\((\d+)\)$", re.I)
RE_PIE = re.compile(r"\bPage\b|\d{1,2}:\d{2}|registro|c[aá]mara|sesi[oó]n", re.I)
RE_CASILLA = re.compile(r"(?:^|\s)(\d{1,2})\s+([^\W\d][^\d]*?)\s{2,}([A-Z]{2,5})(?=\s|$)")
RE_MARCA = re.compile(r"(?<!\S)1(?!\S)")


def enlace_de(pagina, url):
    """Dirección de la planilla de asistencia que enlaza la página de una sesión, o None."""
    pagina = re.sub(r"<!--.*?-->", "", pagina, flags=re.S)
    for a, b, _ in RE_ENLACE.findall(pagina):
        u = (a or b).replace("\\", "/")
        if u.lower().endswith(".pdf") and re.search("asistencia|presencia", unquote(u), re.I):
            return urljoin(url, quote(unquote(u)))
    return None


def fecha_de(texto):
    """La fecha de la sesión que dice la planilla, o None."""
    # Una planilla dice "12 DE AGOSTO DE 026".
    if m := re.search(r"SESI[OÓ]N.*?(\d{1,2})\s+DE\s+([a-z]+)\s+DEL?\s+\d*(\d\d)\b", texto, re.I):
        for n, mes in enumerate(MESES, 1):
            if re.fullmatch(mes, m[2], re.I):
                return f"20{m[3]}-{n:02}-{int(m[1]):02}"
    if m := re.search(r"Fin Registro:\s*(\d{1,2})/(\d{1,2})/(\d{4})", texto):
        return f"{m[3]}-{int(m[2]):02}-{int(m[1]):02}"
    return None


def leer_registro(lineas):
    """({"P": n, "A": n}, {"P": [nombres], "A": [nombres]}) del registro electrónico: dos listas en tres columnas."""
    declarados, nombres, grupo = {}, {"P": [], "A": []}, None
    for linea in lineas:
        # Un apellido compuesto puede quedar partido entre dos columnas ("Giménez de   Ovando").
        for celda in re.split(r"\s{2,}", re.sub(r"\b(de|del|la)\s{2,}", r"\1 ", linea.strip())):
            if m := RE_GRUPO.match(celda):
                grupo = m[1][0].upper()
                declarados[grupo] = int(m[2])
            elif grupo and RE_PIE.search(linea):
                break
            elif grupo and re.search(r"[^\W\d]{2}", celda):
                nombres[grupo].append(celda)
    return declarados, nombres


def leer_casillas(lineas):
    """Lo mismo, de la planilla con casillas: tres bloques, con un 1 en la columna de presentes o en la de ausentes."""
    declarados, nombres, columnas = {}, {"P": [], "A": []}, None
    for linea in lineas:
        if not columnas:
            for m in re.finditer(r"(Presentes?|Ausentes?)\s+(\d+)\s+Diputados", linea):
                declarados[m[1][0]] = int(m[2])
            if "Diputado Nacional" in linea:
                columnas = [((m.start() + m.end()) / 2, m[1][0]) for m in re.finditer(r"(Presente|Ausente)s?", linea)]
            continue
        filas = [m for m in RE_CASILLA.finditer(linea) if m[2].strip()]
        for m, siguiente in zip(filas, [*filas[1:], None]):
            # En el último renglón, después de la última fila, están los totales.
            fin = linea.find("TOTALES", m.end())
            hasta = siguiente.start(1) if siguiente else fin if fin > 0 else len(linea)
            marcas = [min(columnas, key=lambda c: abs(c[0] - x.start()))[1] for x in RE_MARCA.finditer(linea, m.end(), hasta)]
            if len(marcas) > 1:
                raise ValueError(f"{m[2]} tiene dos marcas")
            if marcas:
                nombres[marcas[0]].append(m[2].strip())
    return declarados, nombres


def leer_planilla(texto):
    """{fecha, tipo, texto, declarados, nombres} de una planilla de cualquiera de los formatos."""
    lineas = texto.splitlines()
    declarados, nombres = (leer_casillas if "Diputado Nacional" in texto else leer_registro)(lineas)
    tipo = re.search(r"\b(EXTRA)?ORDINARIA\b", texto, re.I)
    return {
        "fecha": fecha_de(texto),
        "tipo": tipo[0].upper() if tipo else None,
        "texto": " ".join(texto.split()),
        "declarados": declarados,
        "nombres": nombres,
    }


def armar(sesion, planilla, personas, votaron):
    """({"P": [ids], "A": [ids]}, None) o (None, motivo)."""
    propio, declarados, nombres = sesion["_propio"], planilla["declarados"], planilla["nombres"]
    if "P" not in declarados:
        return None, "no se pudo leer"
    if planilla["fecha"] != propio["fecha"]:
        return None, f"la planilla dice {planilla['fecha'] or 'otra fecha'} y la sesión es del {propio['fecha']}"
    if planilla["tipo"] and sin_tildes(planilla["tipo"]) != sin_tildes(propio["tipo"]):
        return None, f"la planilla es de una sesión {planilla['tipo'].lower()}"
    cuenta = {k: len(v) for k, v in nombres.items()}
    if any(cuenta[k] != declarados.get(k, 0) for k in cuenta):
        return None, f"declara {declarados['P']} presentes y {declarados.get('A', 0)} ausentes, y nombra a {cuenta['P']} y {cuenta['A']}"
    if sum(cuenta.values()) != BANCAS:
        return None, f"nombra a {sum(cuenta.values())} diputados"
    ids, dudosos, vistos = {"P": [], "A": []}, [], set()
    for grupo, lista in nombres.items():
        for n in lista:
            id_ = personas.buscar(n)
            if id_ is None:
                dudosos.append(n)
            elif id_ in vistos:
                return None, f"{n} figura dos veces"
            else:
                vistos.add(id_)
                ids[grupo].append(id_)
    if dudosos:
        return None, SIN_UNIR + ", ".join(dudosos)
    if contradicen := sum(i in votaron for i in ids["A"]):
        return None, f"da por ausentes a {contradicen} que votaron en esa sesión"
    return {k: sorted(v) for k, v in ids.items()}, None


def leer_sesiones(carpeta, sesiones, personas, votaron):
    """(usadas, excluidas) de esas sesiones."""
    def una(s):
        pagina = bajar(s["url"], carpeta / "sd" / f"{s['idSesion']}.htm").read_bytes().decode("windows-1252", errors="replace")
        url = enlace_de(pagina, s["url"])
        if not url:
            return None, SIN_ENLACE
        try:
            pdf = bajar(url, carpeta / "asistencia" / f"{s['idSesion']}.pdf")
        except subprocess.CalledProcessError:
            if no_existe(url):
                return url, NO_ESTA
            raise RuntimeError(f"no responde: {url}") from None
        r = subprocess.run(["pdftotext", "-table", "-enc", "UTF-8", str(pdf), "-"], capture_output=True)
        try:
            return url, leer_planilla(r.stdout.decode("utf-8", "replace"))
        except ValueError as e:
            return url, f"no se pudo leer: {e}"

    with ThreadPoolExecutor(4) as hilos:
        leidas = list(hilos.map(una, sesiones))
    usadas, excluidas, vistas = [], [], {}
    for s, (url, p) in zip(sesiones, leidas):
        base = {"sesion": s["idSesion"], "fecha": s["_propio"]["fecha"], "url": url}
        ids, motivo = (None, p) if isinstance(p, str) else armar(s, p, personas, votaron.get(s["idSesion"], set()))
        if ids:
            otra = vistas.setdefault(p["texto"], s["idSesion"])
            if otra != s["idSesion"]:
                ids, motivo = None, f"es la misma planilla que la de la sesión {otra}"
        if ids:
            usadas.append({**base, "presentes": ids["P"], "ausentes": ids["A"]})
        else:
            excluidas.append({**base, "motivo": motivo})
    return usadas, excluidas


def para_revisar(excluidas, previo):
    """Las que antes se usaban y las nuevas con un nombre sin unir, un formato ilegible o un archivo que falta."""
    usadas = {x["sesion"] for x in previo.get("sesiones", [])}
    conocidas = {(x["sesion"], x["motivo"]) for x in previo.get("excluidas", [])}
    return [
        x for x in excluidas if x["sesion"] in usadas
        or (x["sesion"], x["motivo"]) not in conocidas and (x["motivo"] == NO_ESTA or x["motivo"].startswith((SIN_UNIR, "no se pudo leer")))
    ]


def renovar(carpeta, previo, recientes):
    """El contenido nuevo de SALIDA."""
    exigir_xpdf()
    for c in ("sd", "asistencia"):
        (carpeta / c).mkdir(parents=True, exist_ok=True)
    leer = lambda ruta: json.loads(ruta.read_text("utf-8"))
    todas, personas = leer(DATOS / "sesiones-diputados.json"), Personas(leer(DATOS / "legisladores.json"))
    votaron = {}
    for v in leer(VOTACIONES)["votaciones"]:
        votaron.setdefault(v["sesion"], set()).update(map(int, v["votos"]))
    sesiones = por_leer(todas, previo, recientes)
    leidas = {s["idSesion"] for s in sesiones}
    quedan = lambda clave: [x for x in previo.get(clave, []) if x["sesion"] not in leidas] if len(sesiones) < len(todas) else []
    nuevas, otras = leer_sesiones(carpeta, sesiones, personas, votaron)
    usadas, excluidas = quedan("sesiones") + nuevas, quedan("excluidas") + otras
    con_planilla = lambda *listas: [x["sesion"] for lista in listas for x in lista if x["url"]]
    exigir_completo(con_planilla(previo.get("sesiones", []), previo.get("excluidas", [])), con_planilla(usadas, excluidas), "planilla")
    if len(usadas) < len(previo.get("sesiones", [])) * MINIMO:
        raise ValueError(f"se pueden usar {len(usadas)} planillas y antes {len(previo['sesiones'])}")
    # La fuente no publicaba planillas antes de esta fecha: esas sesiones no cuentan como faltantes.
    desde = min(x["fecha"] for x in usadas)
    excluidas = [x for x in excluidas if x["fecha"] >= desde]
    for lista in (usadas, excluidas):
        lista.sort(key=lambda x: (x["fecha"], x["sesion"]))
    print(f"{len(todas)} sesiones, {len(sesiones)} leídas ahora; {len(usadas)} planillas usadas; {len(excluidas)} sesiones sin una planilla que se pueda usar")
    for x in para_revisar(excluidas, previo):
        print(f"REVISAR, asistencia sin usar del {x['fecha']}: {x['motivo']} {x['url']}")
    # Una sesión por renglón, para que se vea qué cambió.
    renglones = lambda lista: "[\n" + ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in lista) + "\n ]"
    return (
        f'{{\n "fuente": "https://diputados.gov.py/sesiones/sesion-digital",\n "leido": "{hoy()}",\n'
        f' "sesiones": {renglones(usadas)},\n "excluidas": {renglones(excluidas)}\n}}'
    )


if __name__ == "__main__":
    sys.exit(ejecutar("asistencia", SALIDA, renovar))
