"""Videos de las sesiones del Senado, del canal oficial del Diario de Sesiones en YouTube (#197).

    python -m laboratorio.videos CARPETA

CARPETA guarda, fuera del repositorio, la página de actas del Senado (actas.html) y la lista de videos (videos.json).
Para renovarlas, borrarlas de ahí. La lista de videos se pide a la API de YouTube con la clave de la variable de
entorno YOUTUBE_CLAVE, que nunca se escribe. Sin clave y sin videos.json, se detiene.
No descarga videos ni subtítulos. Escribe laboratorio/datos/videos-senado.json.

Criterios:
- Un video se une a una sesión solo si coinciden la fecha, el tipo y el número de su título ("2026 12 16 SO211").
- Sesiones: la página de actas del Senado (las 50 más recientes) y, para las anteriores, las que figuran en las
  votaciones nominales y en las decisiones del plenario de datos/. Si las fuentes no coinciden, se detiene.
- Si ninguna trae la sesión, alcanza con que las tramitaciones de datos/ confirmen la fecha y el número, que no se repite
  en el período. En ese caso el tipo es el del título y la sesión lleva "tipoDelTitulo".
- Los demás videos quedan sin unir, con el motivo y su título original.
"""

import html
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from laboratorio.votaciones import DATOS, RAIZ, bajar

SALIDA = RAIZ / "laboratorio" / "datos" / "videos-senado.json"
ACTAS = "https://www.senado.gov.py/index.php/menu-sesiones/sub-menu-actas.html"
CANAL = "UC2jP0uAygswKIUPqxG6Rw3A"
# La lista de todo lo que subió un canal lleva su mismo código, con UU en lugar de UC.
LISTA = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=UU" + CANAL[2:]
DESDE = "2023-07-01"
TIPOS = {"O": "ORDINARIA", "E": "EXTRAORDINARIA", "P": "PREPARATORIA"}

RE_TITULO = re.compile(r"\s*(20\d\d)[ ._/-]+(\d\d)[ ._/-]+(\d\d)\s+S\.?\s?([OEP])\.?\s*(?:N[°º.]*\s*)?\(?0*(\d+)\b", re.I)
RE_FECHA = re.compile(r"\s*(20\d\d)[ ._/-]+(\d\d)[ ._/-]+(\d\d)\b")
RE_ACTA = re.compile(
    r'href="(https://silpy\.congreso\.gov\.py/sesion/\d+)" title="(\w+) (\d+)".*?'
    r"Fecha: (\d\d)/(\d\d)/(\d{4}) Hora: (\d\d:\d\d)-(\d\d:\d\d)", re.S)


def leer_titulo(titulo):
    """(fecha, tipo, número) o None si el título no sigue el formato."""
    m = RE_TITULO.match(titulo)
    return (f"{m[1]}-{m[2]}-{m[3]}", TIPOS[m[4].upper()], int(m[5])) if m else None


def leer_actas(pagina):
    """{número: sesión} de la página de actas."""
    return {
        int(n): {"numero": int(n), "fecha": f"{a}-{m}-{d}", "tipo": tipo, "inicio": inicio, "fin": None if fin == "00:00" else fin, "url": url}
        for url, tipo, n, d, m, a, inicio, fin in RE_ACTA.findall(html.unescape(pagina))
    }


def sesiones_de_datos(registros):
    """{número: sesión} de las votaciones o decisiones del Senado."""
    salida = {}
    for v in registros:
        s = v["tramitacion"].get("idSesion") or {}
        if s.get("camaraSesion") == "CAMARA DE SENADORES" and s.get("numeroSesion"):
            n = int(s["numeroSesion"])
            nueva = {"numero": n, "fecha": s["_propio"]["fechaSesion"], "tipo": s["tipoSesion"], "inicio": None, "fin": None, "url": s["appURL"]}
            if salida.setdefault(n, nueva) != nueva:
                raise ValueError(f"La sesión {n} del Senado figura con dos fechas o tipos")
    return salida


def reunir(actas, votadas):
    for n in actas.keys() & votadas.keys():
        if any(actas[n][k] != votadas[n][k] for k in ("fecha", "tipo", "url")):
            raise ValueError(f"Las fuentes no coinciden en la sesión {n}")
    return {**votadas, **actas}


def confirmadas(tramitaciones):
    """{(fecha, número)} de las sesiones del Senado que nombran las tramitaciones."""
    return {
        (t["_propio"]["fechaTramite"], int(t["numeroSesion"])) for t in (x["tramitacion"] for x in tramitaciones)
        if t.get("camaraTramite") == "CAMARA DE SENADORES" and str(t.get("numeroSesion") or "").isdigit() and t["_propio"]["fechaTramite"] >= DESDE
    }


def unir(videos, sesiones, tramitadas=frozenset()):
    """(sesiones con sus videos, videos sin unir con su motivo). Los videos llegan como (id, título)."""
    unidos, sueltos, sesiones = {}, [], dict(sesiones)
    for id_, titulo in videos:
        fecha = RE_FECHA.match(titulo)
        if fecha and "-".join(fecha.groups()) < DESDE:
            continue
        leido = leer_titulo(titulo)
        if leido and leido[2] not in sesiones and (leido[0], leido[2]) in tramitadas:
            sesiones[leido[2]] = {"numero": leido[2], "fecha": leido[0], "tipo": leido[1], "inicio": None, "fin": None, "url": None, "tipoDelTitulo": True}
        sesion = leido and sesiones.get(leido[2])
        if sesion and (sesion["fecha"], sesion["tipo"]) == leido[:2]:
            unidos.setdefault(leido[2], []).append(id_)
        else:
            motivo = "formato" if not leido else "sin sesión" if not sesion else "no coincide"
            sueltos.append({"id": id_, "titulo": titulo, "fecha": "-".join(fecha.groups()) if fecha else None, "motivo": motivo})
    # Varios videos de una misma sesión: en el orden en que se subieron. La lista llega del más nuevo al más viejo.
    return [{**sesiones[n], "videos": unidos[n][::-1]} for n in sorted(unidos)], sueltos


def pedir_videos(clave):
    """Todos los (id, título) del canal, del más nuevo al más viejo, hasta el comienzo del período."""
    videos, pagina = [], ""
    while True:
        # La clave va por la entrada estándar y en un encabezado: así no queda en la dirección ni en la lista de procesos.
        r = subprocess.run(
            ["curl", "-sS", "--ssl-no-revoke", "--retry", "2", "-m", "30", "-K", "-", LISTA + pagina],
            input=f'header = "X-Goog-Api-Key: {clave}"\n'.encode(), capture_output=True, check=True)
        d = json.loads(r.stdout)
        if "error" in d:
            raise SystemExit(f"YouTube respondió: {d['error'].get('message')}")
        videos += [(x["snippet"]["resourceId"]["videoId"], x["snippet"]["title"]) for x in d["items"]]
        if not d.get("nextPageToken") or d["items"][-1]["snippet"]["publishedAt"][:10] < DESDE:
            return videos
        pagina = "&pageToken=" + d["nextPageToken"]


def principal(carpeta):
    carpeta = Path(carpeta)
    lista = carpeta / "videos.json"
    if not lista.exists():
        clave = os.environ.get("YOUTUBE_CLAVE")
        if not clave:
            raise SystemExit("Falta la variable de entorno YOUTUBE_CLAVE")
        lista.write_text(json.dumps({"completa": True, "videos": pedir_videos(clave)}, ensure_ascii=False), "utf-8")
    d = json.loads(lista.read_text("utf-8"))
    actas = leer_actas(bajar(ACTAS, carpeta / "actas.html").read_text("utf-8"))
    datos = lambda archivo: json.loads((DATOS / archivo).read_text("utf-8"))
    votadas = sesiones_de_datos(datos("votaciones.json") + datos("decisiones-plenario.json")["decisiones"])
    sesiones = reunir(actas, votadas)
    unidas, sueltos = unir(d["videos"], sesiones, confirmadas(datos("tramitaciones.json")))
    salida = {
        "canal": f"https://www.youtube.com/channel/{CANAL}", "actas": ACTAS, "completa": d["completa"],
        "ultima": max(sesiones), "sesiones": unidas, "sinUnir": sueltos,
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    print(f"{len(d['videos'])} videos; {len(actas)} actas; {len(sesiones)} sesiones conocidas; {len(unidas)} con video")
    for x in sueltos:
        print("Sin unir:", x["motivo"], "|", x["titulo"])


if __name__ == "__main__":
    principal(sys.argv[1])
