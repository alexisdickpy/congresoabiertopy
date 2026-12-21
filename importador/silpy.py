"""Votaciones nominales de SILpy que la API de datos abiertos todavía no publica (#145).

La API es la fuente principal. Desde noviembre de 2026 dejó de publicar votaciones nuevas que SILpy, el sistema
de información legislativa del Congreso, sí muestra. En cada sincronización se lee el listado de votaciones del
período parlamentario en curso de cada cámara y el detalle de las que faltan en la API. Cada una se arma con el
mismo formato que las de la API, con `_propio.fuente` = "SILpy", y se guarda en
fuente/{período}/votaciones-silpy.json, para no volver a pedirla. Cuando la API la publica, se usa la de la API.

SILpy pide en su robots.txt que solo lo recorran buscadores. Por eso se piden solo los dos listados y el detalle
de lo que falta, con PAUSA segundos entre pedidos y un identificador del proyecto, y nunca se vuelve a pedir una
votación guardada. Una votación cuyos votos individuales no suman los totales publicados no se usa.
"""

import html
import re
import time
import urllib.error
import urllib.request

BASE = "https://silpy.congreso.gov.py/web"
PAUSA = 2.0  # segundos entre pedidos a SILpy
USER_AGENT = "congresoabiertopy/importador (+https://congresoabiertopy.com/contacto/)"
FUENTE = "SILpy"
CAMARAS = {"S": "CAMARA DE SENADORES", "D": "CAMARA DE DIPUTADOS"}
# Código de cada sentido de voto, el mismo que publica la API (votos.csv).
CODIGO_SENTIDO = {"SI": 272, "NO": 273, "ABSTENCIÓN/BLANCO": 274, "AUSENTE": 275, "NO VOTA": 276}
TOTALES = {"SI": "totalSI", "NO": "totalNO", "ABSTENCIÓN/BLANCO": "totalAbstencion", "AUSENTE": "totalAusente",
           "NO VOTA": "totalNoVota"}
# Campos del proyecto que trae cada votación de la API. `proyecto/{id}` trae además autores, ministerios y
# adjuntos, que en las votaciones no van.
CAMPOS_PROYECTO = ("_propio", "acapite", "appURL", "descripcionEtapa", "descripcionSubEtapa", "estadoProyecto",
                   "expedienteCamara", "fechaIngresoExpediente", "idProyecto", "iniciativa", "origenProyecto",
                   "tipoProyecto", "urgencia")
RE_MOCION = re.compile(r"^MOCIÓN (\d+)$")
RE_FECHA = re.compile(r"^\d{2}/\d{2}/\d{4}$")


class ErrorSILpy(RuntimeError):
    """SILpy no respondió o respondió algo que no se pudo leer."""


def descargar(ruta, pausa=PAUSA, reintentos=2):
    """HTML de una página de SILpy, con una pausa después de cada pedido."""
    for intento in range(reintentos + 1):
        try:
            pedido = urllib.request.Request(f"{BASE}/{ruta}", headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(pedido, timeout=90) as r:
                return r.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, OSError) as e:
            if intento == reintentos:
                raise ErrorSILpy(f"No se pudo obtener {BASE}/{ruta}: {type(e).__name__}") from e
        finally:
            time.sleep(pausa)


def _textos(fragmento):
    """Textos visibles de un fragmento de HTML, en orden y sin vacíos."""
    sin_scripts = re.sub(r"<script.*?</script>", " ", fragmento, flags=re.S)
    partes = (html.unescape(re.sub(r"\s+", " ", p)).strip() for p in re.split(r"<[^>]+>", sin_scripts))
    return [p for p in partes if p]


def _codigo(sentido):
    mocion = RE_MOCION.match(sentido)
    return 280 + int(mocion.group(1)) if mocion else CODIGO_SENTIDO.get(sentido)


def leer_listado(pagina):
    """Filas del listado de votaciones de un período parlamentario (votaciones/{cámara}/{período})."""
    filas = []
    for fila in re.split(r'<tr data-ri="', pagina)[1:]:
        fila = fila.split("</tr>")[0]
        id_votacion = re.search(r"/votacion/(\d+)", fila)
        if not id_votacion:
            continue
        descripcion = re.search(r'/votacion/\d+"[^>]*><span title="([^"]*)"', fila)
        resultado = re.search(r'resultado-tramite">([^<]*)<', fila)
        sesion = re.search(r'/sesion/(\d+)"[^>]*title="Ver SESIÓN (.+?) (\d+)"', fila)
        proyecto = re.search(r':acapite" href="[^"]*/expediente/(\d+)"[^>]*>(.*?)</a>', fila, flags=re.S)
        expediente = re.search(r':expediente" href="[^"]*"[^>]*>(.*?)</a>', fila, flags=re.S)
        textos = _textos(fila)
        fecha = next((t for t in textos if RE_FECHA.match(t)), None)
        posterior = _textos(fila[expediente.end():]) if expediente else []
        anterior = _textos(fila[:fila.rfind("<a", 0, proyecto.start())]) if proyecto else []
        resultado_texto = html.unescape(resultado.group(1)).strip() if resultado else None
        detalle_resultado = None
        if resultado_texto in textos and fecha in textos:
            entre = textos[textos.index(resultado_texto) + 1:textos.index(fecha)]
            detalle_resultado = " ".join(entre) or None
        filas.append({
            "idVotacion": int(id_votacion.group(1)),
            "descripcion": re.sub(r"^\d+\.\s*", "", html.unescape(descripcion.group(1)).strip()) if descripcion else None,
            "resultado": resultado_texto,
            "detalleResultado": detalle_resultado,
            "fecha": fecha,
            "idSesion": int(sesion.group(1)) if sesion else None,
            "tipoSesion": html.unescape(sesion.group(2)) if sesion else None,
            "numeroSesion": sesion.group(3) if sesion else None,
            "tipoProyecto": anterior[-1] if anterior else None,
            "idProyecto": int(proyecto.group(1)) if proyecto else None,
            "acapite": " ".join(_textos(proyecto.group(2))) if proyecto else None,
            "expedienteCamara": " ".join(_textos(expediente.group(1))) if expediente else None,
            "estadoProyecto": posterior[0] if len(posterior) > 0 else None,
            "camara": posterior[1] if len(posterior) > 1 else None,
            "etapa": posterior[2] if len(posterior) > 2 else None,
            "subEtapa": posterior[3] if len(posterior) > 3 else None,
        })
    return filas


def leer_detalle(pagina):
    """Totales publicados y voto de cada legislador de una votación (votacion/{id})."""
    textos = _textos(pagina)
    totales = {}
    if "Sumario de votos" in textos:
        resto = textos[textos.index("Sumario de votos") + 1:]
        for etiqueta, cantidad in zip(resto[::2], resto[1::2]):
            if etiqueta == "TOTAL" or not cantidad.isdigit():
                break
            totales[etiqueta] = int(cantidad)
    votos = []
    anclas = list(re.finditer(r'/web/legislador/(\d+)"', pagina))
    for i, ancla in enumerate(anclas):
        tramo = pagina[ancla.end():anclas[i + 1].start() if i + 1 < len(anclas) else len(pagina)]
        sentido = next((t for t in _textos(tramo) if t in CODIGO_SENTIDO or RE_MOCION.match(t)), None)
        votos.append((int(ancla.group(1)), sentido))
    return {"totales": totales, "votos": votos}


def proyecto_de_votacion(proyecto):
    """El proyecto con solo los campos que lleva una votación de la API."""
    return {k: v for k, v in proyecto.items() if k in CAMPOS_PROYECTO}


def armar_votacion(fila, detalle, periodo_parlamentario, proyecto_api=None):
    """Votación con el formato de la API, o None si sus votos no suman los totales publicados.

    `periodo_parlamentario` es el registro de la API (`periodo`); `proyecto_api`, el registro de `proyecto/{id}`,
    que tiene prioridad sobre lo que muestra SILpy. De cada legislador solo se guarda su identificador, que es el
    mismo de la API: sus datos están en legisladores.json.
    """
    votos = detalle["votos"]
    contados = {}
    for _, sentido in votos:
        contados[sentido] = contados.get(sentido, 0) + 1
    publicados = detalle["totales"]
    if not votos or None in contados or any(contados.get(s, 0) != publicados.get(s, 0) for s in set(contados) | set(publicados)):
        return None
    proyecto = proyecto_de_votacion(proyecto_api) if proyecto_api else {
        "idProyecto": fila["idProyecto"], "acapite": fila["acapite"], "expedienteCamara": fila["expedienteCamara"],
        "tipoProyecto": fila["tipoProyecto"], "estadoProyecto": fila["estadoProyecto"],
        "appURL": f"https://silpy.congreso.gov.py/expediente/{fila['idProyecto']}" if fila["idProyecto"] else None,
    }
    sesion = {
        "idSesion": fila["idSesion"], "fechaSesion": fila["fecha"], "numeroSesion": fila["numeroSesion"],
        "tipoSesion": fila["tipoSesion"], "camaraSesion": fila["camara"],
        "appURL": f"https://silpy.congreso.gov.py/sesion/{fila['idSesion']}" if fila["idSesion"] else None,
        "periodoParlamentarioDTO": periodo_parlamentario,
    }
    return {
        "idVotacion": fila["idVotacion"],
        "appURL": f"https://silpy.congreso.gov.py/votacion/{fila['idVotacion']}",
        "descripcion": fila["descripcion"],
        "observacion": fila["detalleResultado"],
        **{campo: publicados.get(sentido, 0) for sentido, campo in TOTALES.items()},
        "proyecto": proyecto,
        "tramitacion": {
            "idTramitacion": None, "camaraTramite": fila["camara"], "descripcionEtapa": fila["etapa"],
            "descripcionSubEtapa": fila["subEtapa"], "fechaTramite": fila["fecha"], "numeroSesion": fila["numeroSesion"],
            "resultadoTramite": fila["resultado"], "idSesion": sesion,
        },
        "votaciones": [
            {"idDetalleVotacion": None, "legislador": {"idLegislador": id_legislador},
             "idSentidoVotacion": _codigo(sentido), "sentidoVotacion": sentido, "observacion": None}
            for id_legislador, sentido in votos
        ],
        "_propio": {"fuente": FUENTE},
    }


def votaciones_faltantes(en_api, guardadas, periodo_parlamentario, pedir=descargar,
                         pedir_proyecto=None, salida_texto=print):
    """Votaciones del período parlamentario en curso que están en SILpy y no en la API.

    `en_api` son los identificadores que ya publica la API; `guardadas`, {idVotacion: votación} de la ejecución
    anterior, que no se vuelven a pedir. Devuelve (votaciones vigentes, avisos). Si SILpy falla, se conservan las
    guardadas que la API todavía no publica.
    """
    vigentes = {i: {**v, "proyecto": proyecto_de_votacion(v.get("proyecto") or {})}
                for i, v in guardadas.items() if i not in en_api}
    avisos = []
    id_parl = periodo_parlamentario["idPeriodoParlamentario"]
    for camara in CAMARAS:
        try:
            filas = leer_listado(pedir(f"votaciones/{camara}/{id_parl}"))
        except ErrorSILpy as e:
            avisos.append(f"SILpy: {e}. Se conservan las votaciones ya guardadas.")
            continue
        if not filas:
            avisos.append(f"SILpy: el listado de votaciones {camara}/{id_parl} vino vacío o cambió de formato.")
        for fila in filas:
            if fila["idVotacion"] in en_api or fila["idVotacion"] in vigentes:
                continue
            try:
                detalle = leer_detalle(pedir(f"votacion/{fila['idVotacion']}"))
            except ErrorSILpy as e:
                avisos.append(f"SILpy: {e}. Se reintenta en la próxima ejecución.")
                continue
            proyecto = pedir_proyecto(fila["idProyecto"]) if pedir_proyecto and fila["idProyecto"] else None
            votacion = armar_votacion(fila, detalle, periodo_parlamentario, proyecto)
            if votacion is None:
                avisos.append(f"SILpy: la votación {fila['idVotacion']} no se usa porque sus votos no suman los totales publicados.")
                continue
            vigentes[fila["idVotacion"]] = votacion
            salida_texto(f"  votación {fila['idVotacion']} tomada de SILpy")
    return dict(sorted(vigentes.items())), avisos
