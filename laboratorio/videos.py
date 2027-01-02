"""Videos de las sesiones del Senado, del canal oficial del Diario de Sesiones en YouTube (#197).

    python -m laboratorio.videos CARPETA

CARPETA no se usa: está para correrlo como a los demás. La lista de videos se pide a la API de YouTube con la clave de la
variable de entorno YOUTUBE_CLAVE, que nunca se escribe. No descarga videos ni subtítulos. Escribe
laboratorio/datos/videos-senado.json, salvo que la lectura falle o venga incompleta (#217). La corre cada semana una tarea de
GitHub (#255): YouTube pide renovar o borrar estos datos a los 30 días.

Criterios:
- Un video se une a una sesión solo si coinciden la fecha, el tipo y el número de su título ("2026 12 16 SO211").
- Sesiones: el listado de SILpy del año parlamentario en curso y, para las anteriores, las que figuran en las votaciones
  nominales y en las decisiones del plenario de datos/, o en la última copia. Si SILpy y las otras no coinciden, se detiene.
- Hora: la de la página de cada sesión en SILpy. Solo se abre la de las sesiones de los últimos días que no la tengan completa.
- Si ninguna trae la sesión, alcanza con que las tramitaciones de datos/ confirmen la fecha y el número, que no se repite
  en el período. En ese caso el tipo es el del título y la sesión lleva "tipoDelTitulo".
- Los demás videos quedan sin unir, con el motivo y su título original.
"""

import json
import os
import re
import subprocess
import sys

from datetime import date, timedelta

from importador import silpy
from laboratorio.debates_senado import LISTADO, listar
from laboratorio.renovacion import DIAS_ATRAS, MINIMO, ejecutar, hoy
from laboratorio.votaciones import DATOS, RAIZ

SALIDA = RAIZ / "laboratorio" / "datos" / "videos-senado.json"
SESION = "https://silpy.congreso.gov.py/sesion/"
CANAL = "UC2jP0uAygswKIUPqxG6Rw3A"
YOUTUBE = "https://www.googleapis.com/youtube/v3/"
DESDE = "2023-07-01"
TIPOS = {"O": "ORDINARIA", "E": "EXTRAORDINARIA", "P": "PREPARATORIA"}

RE_TITULO = re.compile(r"\s*(20\d\d)[ ._/-]+(\d\d)[ ._/-]+(\d\d)\s+S\.?\s?([OEP])\.?\s*(?:N[°º.]*\s*)?\(?0*(\d+)\b", re.I)
RE_FECHA = re.compile(r"\s*(20\d\d)[ ._/-]+(\d\d)[ ._/-]+(\d\d)\b")
RE_HORA = re.compile(r"Hora: ?(\d\d:\d\d) ?- ?(\d\d:\d\d)")


def leer_titulo(titulo):
    """(fecha, tipo, número) o None si el título no sigue el formato."""
    m = RE_TITULO.match(titulo)
    return (f"{m[1]}-{m[2]}-{m[3]}", TIPOS[m[4].upper()], int(m[5])) if m else None


def leer_horas(pagina):
    """(apertura, cierre) de la página de una sesión en SILpy. "00:00" es una hora sin completar."""
    m = RE_HORA.search(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", pagina)))
    return tuple(None if h == "00:00" else h for h in m.groups()) if m else (None, None)


def de_silpy(previo):
    """{número: sesión} de SILpy, desde el año parlamentario de unos días antes de la última lectura."""
    desde = (date.fromisoformat(previo["leido"]) - timedelta(days=DIAS_ATRAS)).isoformat() if previo.get("leido") else DESDE
    guardadas = {s["numero"]: s for s in previo.get("sesiones", [])}
    salida = {}
    for s in listar(int(desde[:4]) - (desde[5:7] < "07")):
        if s["fecha"] < DESDE:
            continue
        g = guardadas.get(s["numero"], {})
        horas = (g.get("inicio"), g.get("fin")) if (g.get("fecha"), g.get("tipo")) == (s["fecha"], s["tipo"]) else (None, None)
        if None in horas and s["fecha"] >= desde:
            horas = leer_horas(silpy.descargar(f"sesion/{s['id']}"))
        salida[s["numero"]] = {"numero": s["numero"], "fecha": s["fecha"], "tipo": s["tipo"], "inicio": horas[0], "fin": horas[1], "url": f"{SESION}{s['id']}"}
    return salida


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


def reunir(listadas, votadas):
    for n in listadas.keys() & votadas.keys():
        if any(listadas[n][k] != votadas[n][k] for k in ("fecha", "tipo", "url")):
            raise ValueError(f"Las fuentes no coinciden en la sesión {n}")
    return {**votadas, **listadas}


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


def pedir(clave, pedido):
    """Una respuesta de la API de YouTube."""
    # La clave va por la entrada estándar y en un encabezado: así no queda en la dirección ni en la lista de procesos.
    r = subprocess.run(
        ["curl", "-sS", "--ssl-no-revoke", "--retry", "2", "-m", "30", "-K", "-", YOUTUBE + pedido],
        input=f'header = "X-Goog-Api-Key: {clave}"\n'.encode(), capture_output=True, check=True)
    d = json.loads(r.stdout)
    if "error" in d:
        raise RuntimeError(f"YouTube respondió: {d['error'].get('message')}")
    return d


def pedir_videos(clave, canal=CANAL):
    """Todos los (id, título) del canal, del más nuevo al más viejo, hasta el comienzo del período."""
    # La lista de todo lo que subió un canal lleva su mismo código, con UU en lugar de UC.
    lista = f"playlistItems?part=snippet&maxResults=50&playlistId=UU{canal[2:]}"
    videos, pagina = [], ""
    while True:
        d = pedir(clave, lista + pagina)
        videos += [(x["snippet"]["resourceId"]["videoId"], x["snippet"]["title"]) for x in d["items"]]
        if not d.get("nextPageToken") or d["items"][-1]["snippet"]["publishedAt"][:10] < DESDE:
            return videos
        pagina = "&pageToken=" + d["nextPageToken"]


def anteriores(previo, votadas):
    """{número: sesión} de la última copia: de SILpy solo se leen las del último año y las anteriores se
    conservan. Si los datos abiertos dicen otra cosa, valen los datos abiertos."""
    guardadas = {s["numero"]: {k: x for k, x in s.items() if k != "videos"} for s in previo.get("sesiones", []) if not s.get("tipoDelTitulo")}
    return {n: s for n, s in guardadas.items() if all(votadas.get(n, s)[k] == s[k] for k in ("fecha", "tipo", "url"))}


def renovar(carpeta, previo, recientes):
    """El contenido nuevo de SALIDA. Siempre se lee la lista entera: son unos pocos pedidos."""
    clave = os.environ.get("YOUTUBE_CLAVE", "").strip()
    if not clave:
        raise RuntimeError("falta la variable de entorno YOUTUBE_CLAVE")
    videos = pedir_videos(clave)
    listadas = de_silpy(previo)
    if not listadas:
        raise ValueError("SILpy no trae sesiones")
    datos = lambda archivo: json.loads((DATOS / archivo).read_text("utf-8"))
    votadas = sesiones_de_datos(datos("votaciones.json") + datos("decisiones-plenario.json")["decisiones"])
    sesiones = {**reunir(listadas, votadas), **anteriores(previo, votadas), **listadas}
    unidas, sueltos = unir(videos, sesiones, confirmadas(datos("tramitaciones.json")))
    cuantos = lambda unidas, sueltos: sum(len(s["videos"]) for s in unidas) + len(sueltos)
    hay, habia = cuantos(unidas, sueltos), cuantos(previo.get("sesiones", []), previo.get("sinUnir", []))
    if not unidas or hay < habia * MINIMO or len(unidas) < len(previo.get("sesiones", [])) * MINIMO:
        raise ValueError(f"trae {hay} videos y {len(unidas)} sesiones; había {habia} y {len(previo.get('sesiones', []))}")
    print(f"Videos: {hay} del período; {len(listadas)} en el listado de SILpy; {len(sesiones)} sesiones conocidas; {len(unidas)} con video")
    antes = {s["numero"] for s in previo.get("sesiones", [])} - {s["numero"] for s in unidas}
    if antes:
        print("REVISAR, sesiones que tenían video y ahora no:", *sorted(antes))
    conocidos = {(x["id"], x["motivo"]) for x in previo.get("sinUnir", [])}
    for x in sueltos:
        if (x["id"], x["motivo"]) not in conocidos:
            print("REVISAR, video sin unir:", x["motivo"], "|", x["titulo"])
    return json.dumps({
        "canal": f"https://www.youtube.com/channel/{CANAL}", "listado": LISTADO, "leido": hoy(),
        "ultima": max(sesiones), "sesiones": unidas, "sinUnir": sueltos,
    }, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.exit(ejecutar("videos", SALIDA, renovar))
