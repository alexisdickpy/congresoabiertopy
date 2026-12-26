"""Videos de las sesiones de Diputados, del canal oficial TV Cámara en YouTube (#236).

    python -m laboratorio.videos_diputados CARPETA
    python -m laboratorio.videos_diputados --horas CARPETA_DE_DIARIOS

La primera forma escribe laboratorio/datos/videos-diputados.json, salvo que la lectura falle o venga incompleta. CARPETA no se
usa: está para que laboratorio/tarea_senado.py la corra como a las demás. Necesita la clave de YouTube, igual que
laboratorio/videos.py, y con ella pide solo títulos, horarios y duraciones: no descarga videos.

La segunda escribe laboratorio/datos/horas-diputados.json: la hora de apertura y de cierre que anotan los Diarios de Sesiones
anteriores a 2025. Lee los .txt que deja laboratorio.debates. Es un período cerrado, así que se corre una sola vez.

Criterios:
- Los títulos no dicen qué sesión es ("TV CÁMARA"): un video se une a una sesión por su horario. La transmisión tiene que
  coincidir con la sesión al menos MINUTOS minutos, o la mitad de la sesión si duró menos de esos dos tantos.
- Horario de la sesión: desde 2025, el de Sesión Digital; antes, el del Diario de Sesiones. Si al diario le falta el cierre,
  vale el de SILpy cuando es posterior a la apertura. SILpy no se usa para la apertura: muchas veces trae la hora
  de la convocatoria. Sin hora de cierre, se une solo la transmisión que estaba en el aire MINUTOS minutos después de abrir.
  Sin hora de apertura, ninguna.
- No se usan las transmisiones con un título propio, que son otros actos, ni los videos que no fueron en vivo.
- "desde" es el segundo del video en que empieza la sesión, y solo está si la duración del video es la de la transmisión.
"""

import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

from laboratorio import palabras
from laboratorio.audios import codigo_de
from laboratorio.renovacion import MINIMO, ejecutar, hoy
from laboratorio.videos import DESDE, pedir, pedir_videos
from laboratorio.votaciones import DATOS, RAIZ

SALIDA = RAIZ / "laboratorio" / "datos" / "videos-diputados.json"
HORAS = RAIZ / "laboratorio" / "datos" / "horas-diputados.json"
CANAL = "UCRVeQhiqhUAxRRUod7F-K3A"
DIGITAL_DESDE = "2025-01-01"
CAMARA = "CAMARA DE DIPUTADOS"
MINUTOS = 10
GENERICO = re.compile(r"^(emisi[oó]n en directo de )?tv c[aá]mara( paraguay)?( en directo)?$", re.I)

UNIDADES = {n: i for i, n in enumerate(
    "cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho "
    "diecinueve veinte veintiun veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split())}
UNIDADES |= {"una": 1, "uno": 1, "veintiuno": 21, "site": 7, "treinta": 30, "cuarenta": 40, "cincuenta": 50}
RE_HORA = re.compile(r"\b(?:son|siendo)(?: las?)? ([a-z ]{3,30}?),?(?: horas?(?! y)|(?: horas?)?,? y ([a-z ]{0,30}?) ?minutos?)\b")


def numero(texto):
    """El número escrito en palabras, o None. Los diarios traen erratas: "vienti cuatro", "diez y seis"."""
    t = re.sub(r"\bdiez y (seis|siete|ocho|nueve)\b", r"dieci\1", texto.replace("vienti", "veinti").strip())
    t = re.sub(r"\bveinti (\w)", r"veinti\1", t)
    partes = [UNIDADES.get(p) for p in t.split() if p != "y" and p != "las"]
    return sum(partes) if partes and None not in partes else None


def horas_en(texto):
    """["HH:MM", …] de las frases como "SON LAS NUEVE HORAS Y VEINTIDÓS MINUTOS"."""
    # "SON LAS DIEZ HORAS" es en punto; "ONCE HORAS Y MINUTOS" es un espacio sin completar: no se sabe.
    limpio = re.sub(r"\bdiez y (seis|siete|ocho|nueve)(?= horas?)", r"dieci\1", re.sub(r"\s+", " ", palabras.sin_tildes(texto)))
    leidas = [(numero(h), 0 if " y " not in frase else numero(m)) for frase, h, m in (
        (x[0], x[1], x[2] or "") for x in RE_HORA.finditer(limpio))]
    return [f"{h:02}:{m:02}" for h, m in leidas if h is not None and m is not None and h < 24 and m < 60]


def leer_horas(carpeta):
    """[{fecha, tipo, orden, inicio, fin}] de los diarios anteriores a Sesión Digital."""
    salida = []
    for ruta in sorted(carpeta.glob("*.txt")):
        texto = palabras.limpiar(ruta.read_text("utf-8", "replace"))
        fecha = palabras.fecha_de(texto)
        if not fecha or not DESDE <= fecha < DIGITAL_DESDE:
            continue
        titulo = texto[:300].upper()
        tipo = next((t for t in ("EXTRAORDINARIA", "ESPECIAL", "PREPARATORIA", "ORDINARIA") if t in titulo), None)
        inicio, fin = horas_en(texto[:900])[:1], horas_en(texto[-700:])[-1:]
        salida.append({"fecha": fecha, "tipo": tipo, "orden": (codigo_de(ruta.name) or ("", 1))[1],
                       "inicio": inicio[0] if inicio else None, "fin": fin[0] if fin and inicio and fin[0] > inicio[0] else None})
    return sorted(salida, key=lambda s: (s["fecha"], s["tipo"] or "", s["orden"], s["inicio"] or ""))


def de_silpy(registros):
    """{(fecha, tipo): [sesión]} de Diputados, según las votaciones y decisiones oficiales."""
    salida = {}
    for v in registros:
        s = v["tramitacion"].get("idSesion") or {}
        if s.get("camaraSesion") == CAMARA:
            dia = salida.setdefault((s["_propio"]["fechaSesion"], s["tipoSesion"]), {})
            dia[s["idSesion"]] = {"numero": s["numeroSesion"], "fin": s.get("horaFin"), "url": s["appURL"]}
    return {k: list(v.values()) for k, v in salida.items()}


def sesiones_de(digitales, horas, silpy):
    """Todas las sesiones del período, de la más antigua a la más nueva."""
    salida = []
    for h in horas:
        misma = [x for x in horas if (x["fecha"], x["tipo"]) == (h["fecha"], h["tipo"])]
        otra = silpy.get((h["fecha"], h["tipo"]), [])
        # Con dos sesiones del mismo tipo ese día no se sabe cuál es cuál.
        s = otra[0] if len(misma) == len(otra) == 1 else {}
        cierre = s.get("fin") or ""
        fin = h["fin"] or (cierre if h["inicio"] and cierre > h["inicio"] else None)
        salida.append({"id": None, "fecha": h["fecha"], "tipo": h["tipo"], "inicio": h["inicio"], "fin": fin, "url": s.get("url")})
    for d in digitales:
        inicio, fin = (x.zfill(5)[:5] if x else None for x in (d["horaInicio"], d["horaFin"]))
        salida.append({"id": d["idSesion"], "fecha": d["_propio"]["fecha"], "tipo": d["_propio"]["tipo"],
                       "inicio": inicio, "fin": fin if inicio and fin and fin > inicio else None, "url": d["url"]})
    return sorted(salida, key=lambda s: (s["fecha"], s["inicio"] or "", s["id"] or ""))


def en_paraguay(utc):
    """La hora de Paraguay de una hora UTC. Desde octubre de 2024 siempre es UTC-3; antes, en invierno era UTC-4."""
    t = datetime.fromisoformat(utc.replace("Z", "+00:00")).replace(tzinfo=None)
    invierno = any(desde <= t < hasta for desde, hasta in (
        (datetime(2023, 3, 26, 3), datetime(2023, 10, 1, 4)), (datetime(2024, 3, 24, 3), datetime(2024, 10, 6, 4))))
    return t - timedelta(hours=4 if invierno else 3)


def segundos(duracion):
    """Segundos de una duración como "PT4H12M3S"."""
    m = re.fullmatch(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", duracion or "")
    d, h, mi, s = (int(x or 0) for x in m.groups()) if m else (0, 0, 0, 0)
    return ((d * 24 + h) * 60 + mi) * 60 + s


def pedir_emisiones(clave, videos):
    """[{id, inicio, fin, duracion}] de las transmisiones en vivo ya terminadas."""
    salida = []
    for k in range(0, len(videos), 50):
        ids = ",".join(id_ for id_, _ in videos[k:k + 50])
        for x in pedir(clave, f"videos?part=liveStreamingDetails,contentDetails,status&maxResults=50&id={ids}")["items"]:
            v = x.get("liveStreamingDetails", {})
            if v.get("actualStartTime") and v.get("actualEndTime") and x["status"]["privacyStatus"] == "public":
                salida.append({"id": x["id"], "inicio": en_paraguay(v["actualStartTime"]), "fin": en_paraguay(v["actualEndTime"]),
                               "duracion": segundos(x["contentDetails"].get("duration"))})
    return sorted(salida, key=lambda v: v["inicio"])


def unir(sesiones, emisiones):
    """Las sesiones con sus "videos": [{id, desde}], en el orden en que se transmitieron."""
    salida = []
    for s in sesiones:
        videos = []
        if s["inicio"]:
            abre = datetime.fromisoformat(f"{s['fecha']}T{s['inicio']}")
            cierra = datetime.fromisoformat(f"{s['fecha']}T{s['fin']}") if s["fin"] else abre + timedelta(minutes=MINUTOS)
            minimo = min(timedelta(minutes=MINUTOS), (cierra - abre) / 2) if s["fin"] else timedelta()
            for e in emisiones:
                if min(cierra, e["fin"]) - max(abre, e["inicio"]) >= minimo:
                    entera = abs((e["fin"] - e["inicio"]).total_seconds() - e["duracion"]) <= 120
                    antes = int((abre - e["inicio"]).total_seconds())
                    videos.append({"id": e["id"], "desde": antes if entera and antes > 60 else None})
        salida.append({**s, "videos": videos})
    return salida


def oficial(archivo):
    """Un archivo de datos/fuente como está en main, que se sincroniza a diario. Si no se puede, el de esta copia."""
    # Sin --depth: recortaría el historial de la copia donde corre.
    r = subprocess.run(["git", "fetch", "-q", "origin", "main"], cwd=RAIZ, capture_output=True)
    if not r.returncode:
        r = subprocess.run(["git", "show", "FETCH_HEAD:" + (DATOS / archivo).relative_to(RAIZ).as_posix()], cwd=RAIZ, capture_output=True)
    return json.loads(r.stdout if not r.returncode else (DATOS / archivo).read_bytes())


def renovar(carpeta, previo, recientes):
    clave = os.environ.get("YOUTUBE_CLAVE")
    if not clave:
        raise RuntimeError("falta la variable de entorno YOUTUBE_CLAVE")
    videos = pedir_videos(clave, CANAL)
    emisiones = pedir_emisiones(clave, [(i, t) for i, t in videos if GENERICO.match(t.strip())])
    silpy = de_silpy(oficial("votaciones.json") + oficial("decisiones-plenario.json")["decisiones"])
    sesiones = unir(sesiones_de(oficial("sesiones-diputados.json"), json.loads(HORAS.read_text("utf-8")), silpy), emisiones)
    con = lambda lista: sum(bool(s["videos"]) for s in lista)
    if not con(sesiones) or con(sesiones) < con(previo.get("sesiones", [])) * MINIMO:
        raise ValueError(f"trae {con(sesiones)} sesiones con video; había {con(previo.get('sesiones', []))}")
    print(f"Videos de Diputados: {len(emisiones)} transmisiones; {con(sesiones)} de {len(sesiones)} sesiones con video")
    return json.dumps({"canal": f"https://www.youtube.com/channel/{CANAL}", "leido": hoy(), "sesiones": sesiones}, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--horas"]:
        HORAS.write_text(json.dumps(leer_horas(Path(sys.argv[2])), ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    else:
        sys.exit(ejecutar("videos_diputados", SALIDA, renovar))
