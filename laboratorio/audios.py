"""Audios de las sesiones de Diputados publicados en Sesión Digital (#196).

    python -m laboratorio.audios CARPETA

CARPETA guarda, fuera del repositorio, las páginas de sesión (la misma que usa laboratorio/votaciones.py) y el
comienzo de cada audio, de donde sale su duración. No descarga los audios: el sitio enlaza los oficiales.
Escribe laboratorio/datos/audios-diputados.json.

Criterios:
- Orador: el que anuncia la página. Se une a un diputado si hay una sola opción. Una errata de escritura se acepta solo
  si, además, las iniciales del nombre del archivo son las de esa persona. Si no, queda sin unir.
- Si las iniciales del archivo no pueden ser las del orador anunciado, el audio lleva "dudoso" y
  queda sin unir: puede estar mal enlazado.
- Asunto, hora y resultado: como los publica la página.
- Transcripción: el Diario de Sesiones con la misma fecha y el mismo código en el nombre del archivo (SO, SE, SE2).
"""

import collections
import difflib
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, unquote, urljoin

from laboratorio.votaciones import DATOS, RAIZ, RE_ENLACE, RE_EXPEDIENTE, RE_FILA, Personas, bajar, plano, sin_tildes

SALIDA = RAIZ / "laboratorio" / "datos" / "audios-diputados.json"
DIARIOS = RAIZ / "laboratorio" / "datos" / "palabras-diputados.json"
RE_ORADOR = re.compile(r"(\d+)\s*[–-]\s*(?:Dip?o?\b\.?\s*)?(\D+)$")


def leer_audios(pagina, url):
    """[{url, hora, orador | asunto, expediente, resultado}] de la página de una sesión, en orden."""
    pagina = re.sub(r"<!--.*?-->|<style.*?</style>", "", pagina, flags=re.S)
    salida, vistos = [], set()
    for fila in RE_FILA.findall(pagina):
        enlaces = [(a or b).replace("\\", "/") for a, b, _ in RE_ENLACE.findall(fila)]
        audio = next((u for u in enlaces if u.lower().endswith(".mp3")), None)
        if not audio:
            continue
        direccion = urljoin(url, quote(unquote(audio)))
        if direccion in vistos:
            continue
        vistos.add(direccion)
        celdas = [c for x in re.findall(r"<td\b.*?</td>", fila, re.S | re.I) if (c := plano(x))]
        a = {"url": direccion, "hora": next((c for c in celdas if re.fullmatch(r"\d{1,2}:\d{2}", c)), None)}
        orador = next((m[2].strip() for c in celdas if (m := RE_ORADOR.match(c))), None)
        if orador:
            a["orador"] = orador
        else:
            # El asunto es la celda más larga; el resultado, la última, si viene después y dice algo propio.
            asunto = max((c for c in celdas if c != a["hora"]), key=len, default=None)
            a["asunto"] = asunto
            e = RE_EXPEDIENTE.search(" ".join(celdas))
            a["expediente"] = re.sub(r"\s", "", e[0]) if e else None
            ultima = celdas[-1] if celdas else None
            propio = ultima not in (asunto, a["hora"]) and not re.match(r"a consideraci[oó]n|control de qu[oó]rum|oradores|lectura", ultima or "", re.I)
            a["resultado"] = ultima if propio and len(ultima) > 5 and not RE_EXPEDIENTE.fullmatch(ultima) else None
        salida.append(a)
    return salida


def iniciales_de(url):
    """Iniciales del orador en el nombre del archivo ("261215SOLO 08 MDP.mp3"), o None."""
    m = re.search(r"\d\s*([A-Za-zÑñ]{2,5})\.mp3$", unquote(url))
    # "AVi" distingue a dos personas con las mismas iniciales: cuentan solo las mayúsculas.
    return sin_tildes(re.sub(r"[a-zñ]", "", m[1]) or m[1]) if m else None


def puede_ser(iniciales, nombres, apellidos):
    """Las iniciales salen de palabras de su nombre, y alguna es de un apellido. Valen las de partículas ("D" en "MDP")."""
    todas = [p[0] for p in nombres + apellidos]
    return len(iniciales) >= 2 and all(i in todas or i in "dl" for i in iniciales) and any(i in {p[0] for p in apellidos} for i in iniciales)


def unir(nombre, url, personas):
    """(idLegislador o None, dudoso)."""
    iniciales = iniciales_de(url)
    id_ = personas.buscar(nombre)
    if id_ is not None:
        _, nombres, apellidos = next(x for x in personas.lista if x[0] == id_)
        dudoso = bool(iniciales and not puede_ser(iniciales, nombres, apellidos))
        return (None if dudoso else id_), dudoso
    if not iniciales:
        return None, False
    parecida = lambda p, opciones: bool(difflib.get_close_matches(p, opciones, 1, 0.8))
    partes = [p for p in personas.partes(nombre) if p != "dio"]
    posibles = [
        i for i, nombres, apellidos in personas.lista
        if len(partes) > 1 and all(parecida(p, nombres + apellidos) for p in partes)
        and any(parecida(p, apellidos) for p in partes) and any(parecida(p, nombres) for p in partes)
        and puede_ser(iniciales, nombres, apellidos)
    ]
    return (posibles[0] if len(posibles) == 1 else None), False


def duracion(comienzo, tamano):
    """Segundos de un MP3 a partir de sus primeros bytes: por la cantidad de cuadros que declara o por su tasa."""
    i = 0
    if comienzo[:3] == b"ID3":
        i = 10 + sum((b & 0x7F) << s for b, s in zip(comienzo[6:10], (21, 14, 7, 0)))
    while i + 4 < len(comienzo) and not (comienzo[i] == 0xFF and comienzo[i + 1] & 0xE6 == 0xE2):
        i += 1
    if i + 4 >= len(comienzo):
        return None
    version, tasa, frecuencia = comienzo[i + 1] >> 3 & 3, comienzo[i + 2] >> 4, comienzo[i + 2] >> 2 & 3
    if frecuencia == 3 or version == 1 or tasa in (0, 15):
        return None
    hz = (44100, 48000, 32000)[frecuencia] // {3: 1, 2: 2, 0: 4}[version]
    muestras = 1152 if version == 3 else 576
    x = max(comienzo.find(b"Xing", i, i + 200), comienzo.find(b"Info", i, i + 200))
    if x > 0 and comienzo[x + 7] & 1:
        return round(int.from_bytes(comienzo[x + 8:x + 12]) * muestras / hz)
    if comienzo.find(b"VBRI", i, i + 200) > 0:
        v = comienzo.find(b"VBRI", i, i + 200)
        return round(int.from_bytes(comienzo[v + 14:v + 18]) * muestras / hz)
    kbps = (
        (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320) if version == 3
        else (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)
    )[tasa]
    return round((tamano - i) * 8 / (kbps * 1000))


def archivo_de(url, carpeta):
    return carpeta / re.sub(r"[^\w.-]+", "_", unquote(url).split(".gov.py/", 1)[1])


def bajar_comienzos(urls, carpeta):
    """Guarda el tamaño y los primeros 8 KB de cada audio que falte, todos por la misma conexión."""
    faltan = [u for u in urls if not archivo_de(u, carpeta).exists()]
    if not faltan:
        return
    parcial = lambda u: Path(str(archivo_de(u, carpeta)) + ".t")
    pedidos = "\n".join(f'url = "{u}"\noutput = "{parcial(u).as_posix()}"' for u in faltan)
    # --max-filesize corta si el servidor ignorara el pedido parcial.
    r = subprocess.run(
        ["curl", "-sL", "--ssl-no-revoke", "--retry", "2", "-m", "120", "-r", "0-8191", "--max-filesize", "100000", "-w", "%{http_code} %header{content-range}\n", "-K", "-"],
        input=f"{pedidos}\n".encode(), capture_output=True,
    )
    for u, linea in zip(faltan, r.stdout.decode().splitlines()):
        codigo, _, rango = linea.partition(" ")
        if codigo == "206" and parcial(u).exists():
            archivo_de(u, carpeta).write_bytes(rango.rsplit("/", 1)[1].encode() + b"\n" + parcial(u).read_bytes())
        elif codigo in ("404", "410"):
            archivo_de(u, carpeta).write_bytes(b"0\n")
        # Con cualquier otra falla no se guarda nada y se reintenta la próxima vez.
        parcial(u).unlink(missing_ok=True)


def medir(url, carpeta):
    """(segundos, bytes) de un audio, o (None, None) si el enlace no funciona."""
    archivo = archivo_de(url, carpeta)
    if not archivo.exists():
        return None, None
    tamano, _, comienzo = archivo.read_bytes().partition(b"\n")
    return (duracion(comienzo, int(tamano)), int(tamano)) if int(tamano) else (None, None)


def codigo_de(nombre):
    """("SE", 2) de "261202SE2", "250819SE-2" o "SE2-02-12-2026.pdf". La primera del día puede no llevar número."""
    m = re.match(r"(?:\d{6}-?)?(S[A-Z])(?:-?([1-9])(?!\d|-\d\d-\d{4}))?", nombre.upper())
    return (m[1], int(m[2] or 1)) if m else None


def principal(carpeta):
    carpeta = Path(carpeta)
    for c in ("sd", "mp3"):
        (carpeta / c).mkdir(parents=True, exist_ok=True)
    leer = lambda n: json.loads((DATOS / n).read_text("utf-8"))
    sesiones, personas = leer("sesiones-diputados.json"), Personas(leer("legisladores.json"))
    proyecto_de = {
        x["expedienteCamara"]: x["idProyecto"]
        for archivo in ("expedientes.json", "proyectos.json", "proyectos-recientes.json") for x in leer(archivo) if x.get("expedienteCamara")
    }
    diarios = collections.defaultdict(list)
    for d in json.loads(DIARIOS.read_text("utf-8"))["sesiones"]:
        diarios[d["fecha"], codigo_de(unquote(d["url"]).rsplit("/", 1)[1])].append(d["url"])
    salida, sin_unir, dudosos = [], collections.Counter(), []
    with ThreadPoolExecutor(4) as hilos:
        paginas = list(hilos.map(lambda s: bajar(s["url"], carpeta / "sd" / f"{s['idSesion']}.htm"), sesiones))
        leidas = [leer_audios(p.read_bytes().decode("windows-1252", errors="replace"), s["url"]) for s, p in zip(sesiones, paginas)]
        list(hilos.map(lambda audios: bajar_comienzos([a["url"] for a in audios], carpeta / "mp3"), leidas))
        for s, audios in zip(sesiones, leidas):
            clave = s["_propio"]["fecha"], s["_propio"]["tipo"]
            suyos = diarios[clave[0], codigo_de(s["idSesion"])]
            for a in audios:
                a["segundos"], a["bytes"] = medir(a["url"], carpeta / "mp3")
                if "orador" in a:
                    a["idLegislador"], a["dudoso"] = unir(a["orador"], a["url"], personas)
                    if a["idLegislador"] is None:
                        sin_unir[a["orador"]] += 1
                    if a["dudoso"]:
                        dudosos.append((a["orador"], unquote(a["url"]).rsplit("/", 1)[1]))
                else:
                    a["proyecto"] = proyecto_de.get(a["expediente"])
            if audios:
                salida.append({
                    "id": s["idSesion"], "fecha": clave[0], "tipo": clave[1], "titulo": s["titulo"], "url": s["url"],
                    "diario": suyos[0] if len(suyos) == 1 else None, "audios": audios,
                })
    salida.sort(key=lambda s: (s["fecha"], s["id"]))
    datos = {"fuente": "https://diputados.gov.py/sesiones/sesion-digital", "sesiones": salida}
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    todos = [a for s in salida for a in s["audios"]]
    print(f"{len(salida)} sesiones; {len(todos)} audios; {sum('orador' in a for a in todos)} de oradores; con diario: {sum(bool(s['diario']) for s in salida)}")
    print("No responden:", [a["url"] for a in todos if a["bytes"] is None], "sin duración:", sum(a["segundos"] is None and a["bytes"] is not None for a in todos))
    print("Sin unir:", dict(sin_unir))
    print("Dudosos:", dudosos)


if __name__ == "__main__":
    principal(sys.argv[1])
