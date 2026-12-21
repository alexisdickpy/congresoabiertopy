"""Votaciones nominales (#145) y leyes (#152) de SILpy que la API de datos abiertos todavía no publica.

La API es la fuente principal. Desde noviembre de 2026 dejó de publicar votaciones nuevas que SILpy, el sistema
de información legislativa del Congreso, sí muestra. En cada sincronización se lee el listado de votaciones del
período parlamentario en curso de cada cámara y el detalle de las que faltan en la API. Cada una se arma con el
mismo formato que las de la API, con `_propio.fuente` = "SILpy", y se guarda en
fuente/{período}/votaciones-silpy.json, para no volver a pedirla. Cuando la API la publica, se usa la de la API.

SILpy pide en su robots.txt que solo lo recorran buscadores. Por eso se piden solo los dos listados y el detalle
de lo que falta, con PAUSA segundos entre pedidos y un identificador del proyecto, y nunca se vuelve a pedir una
votación guardada. Una votación cuyos votos individuales no suman los totales publicados no se usa.

Las leyes salen del buscador de leyes de SILpy, que es un formulario: un pedido para abrirlo y otro con la
búsqueda de las leyes cuya sanción, promulgación o publicación cae en los últimos DIAS_LEYES días. El resultado
ya trae número, fechas, expediente y título de cada ley, así que no se abre la ficha de cada una. Se toman las
sancionadas dentro del período que la API no publica, se guardan en fuente/{período}/leyes-silpy.json con
`_propio.fuente` = "SILpy", y se descartan cuando la API las publica (el identificador es el mismo).
"""

import html
import http.cookiejar
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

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
# Leyes (#152).
RUTA_LEYES = "leyes?tab=1"  # búsqueda avanzada, por fechas
DIAS_LEYES = 120  # se buscan las leyes con alguna fecha en estos últimos días
FILAS_POR_PAGINA = 100  # el resultado muestra hasta estas filas; si hay más, se parte el rango
PARTICIONES_MAXIMAS = 3  # veces que se puede partir el rango en dos
# Campos del proyecto que trae cada ley de la API; `proyecto/{id}` trae además autores, que van en autores.json.
CAMPOS_PROYECTO_LEY = ("_propio", "acapite", "appURL", "archivosAdjuntos", "descripcionEtapa", "descripcionSubEtapa",
                       "estadoProyecto", "expedienteCamara", "fechaIngresoExpediente", "idProyecto", "iniciativa",
                       "ministerios", "origenProyecto", "tipoProyecto", "urgencia")
# La sesión del formulario de leyes se guarda en una cookie.
_ABRIDOR = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


class ErrorSILpy(RuntimeError):
    """SILpy no respondió o respondió algo que no se pudo leer."""


def descargar(ruta, datos=None, pausa=PAUSA, reintentos=2):
    """HTML de una página de SILpy, con una pausa después de cada pedido. Con `datos`, envía un formulario."""
    cuerpo = urllib.parse.urlencode(datos).encode() if datos else None
    for intento in range(reintentos + 1):
        try:
            pedido = urllib.request.Request(f"{BASE}/{ruta}", data=cuerpo, headers={"User-Agent": USER_AGENT})
            with _ABRIDOR.open(pedido, timeout=90) as r:
                return r.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, OSError) as e:
            if intento == reintentos:
                raise ErrorSILpy(f"No se pudo obtener {BASE}/{ruta}: {type(e).__name__}") from e
        finally:
            time.sleep(pausa)


def con_memoria(pedir=descargar):
    """`pedir` que pide cada página (o cada envío de formulario) una sola vez."""
    memoria = {}

    def pedir_una_vez(ruta, datos=None):
        clave = (ruta, tuple(sorted(datos.items())) if datos else None)
        if clave not in memoria:
            memoria[clave] = pedir(ruta, datos) if datos else pedir(ruta)
        return memoria[clave]
    return pedir_una_vez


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



# --- Leyes (#152) ------------------------------------------------------------------------------------------------

def formulario_leyes(pagina):
    """Ruta y campos para enviar la búsqueda de leyes por fechas, con la cámara AMBOS.

    El nombre del selector de cámara lo genera SILpy, así que se lee de la página.
    """
    inicio = pagina.find('id="formMain"')
    if inicio < 0:
        raise ErrorSILpy("El buscador de leyes cambió de formato")
    form = pagina[pagina.rfind("<form", 0, inicio):]
    form = form[:form.find("</form>")]
    accion = re.search(r'action="([^"]+)"', form)
    camara = re.search(r'name="([^"]+)" type="radio" value="A"', form)
    vista = re.search(r'name="jakarta\.faces\.ViewState"[^>]*value="([^"]+)"', form)
    if not (accion and camara and vista):
        raise ErrorSILpy("El buscador de leyes cambió de formato")
    ruta = html.unescape(accion.group(1)).removeprefix("/web/")
    return ruta, {"formMain": "formMain", camara.group(1): "A", "formMain:cmdBuscar": "",
                  "jakarta.faces.ViewState": vista.group(1)}


def leer_leyes(pagina):
    """(cantidad de leyes que informa SILpy, registros leídos) del resultado de la búsqueda de leyes.

    Una ley con expedientes unificados tiene un registro por expediente, cada uno con su identificador, como
    en la API.
    """
    total = re.search(r"(\d+) ley/es recuperada", pagina)
    if not total:
        raise ErrorSILpy("El resultado de la búsqueda de leyes cambió de formato")
    leyes = []
    for fila in re.split(r'<tr data-ri="', pagina)[1:]:
        fila = fila.split("</tr>")[0]
        bloques = re.split(r'(?=<a href="https://silpy\.congreso\.gov\.py/web/ley/\d+")', fila)[1:]
        for bloque in bloques:
            fechas = dict(re.findall(r'outputlabel-label">(Sancionado|Promulgado|Publicado): </span></label>'
                                     r'<span class="pl-2">([^<]*)</span>', bloque))
            camara = re.search(r'<span class="font-bold color\w*">([^<]*)</span>', bloque)
            tipo = re.search(r'<span class="font-bold font-italic">([^<]*)</span>', bloque)
            acapite = re.search(r':acapite" href="[^"]*/expediente/(\d+)"[^>]*>(.*?)</a>', bloque, flags=re.S)
            expediente = re.search(r':expediente" href="[^"]*"[^>]*>(.*?)</a>', bloque, flags=re.S)
            leyes.append({
                "idLey": int(re.search(r"/web/ley/(\d+)", bloque).group(1)),
                "numeroLey": (re.search(r'title="Ley Nro\. ([^"]*)"', bloque) or [None, None])[1],
                "fechaSancion": fechas.get("Sancionado") or None,
                "fechaPromulgacion": fechas.get("Promulgado") or None,
                "fechaPublicacion": fechas.get("Publicado") or None,
                "origenProyecto": html.unescape(camara.group(1)).strip() if camara else None,
                "tipoProyecto": html.unescape(tipo.group(1)).strip() if tipo else None,
                "idProyecto": int(acapite.group(1)) if acapite else None,
                "acapite": " ".join(_textos(acapite.group(2))) if acapite else None,
                "expedienteCamara": " ".join(_textos(expediente.group(1))) if expediente else None,
            })
    return int(total.group(1)), leyes


def buscar_leyes(pedir, desde, hasta, particiones=0):
    """Leyes con alguna fecha entre `desde` y `hasta` (date). Si SILpy encuentra más de las que muestra, parte
    el rango en dos."""
    ruta, campos = formulario_leyes(pedir(RUTA_LEYES))
    campos.update({"formMain:fechaDesde_input": desde.strftime("%d/%m/%Y"),
                   "formMain:fechaHasta_input": hasta.strftime("%d/%m/%Y")})
    total, leyes = leer_leyes(pedir(ruta, campos))
    if total <= len({l["numeroLey"] for l in leyes}) or desde >= hasta:
        return leyes
    if particiones >= PARTICIONES_MAXIMAS:
        raise ErrorSILpy(f"La búsqueda de leyes del {desde} al {hasta} tiene más resultados de los que muestra SILpy")
    medio = desde + (hasta - desde) // 2
    return (buscar_leyes(pedir, desde, medio, particiones + 1)
            + buscar_leyes(pedir, medio + timedelta(days=1), hasta, particiones + 1))


def _fecha(texto):
    if not texto or not RE_FECHA.match(texto):
        return None
    dia, mes, anio = texto.split("/")
    try:
        return date(int(anio), int(mes), int(dia))
    except ValueError:
        return None


def armar_ley(fila, proyecto_api=None):
    """Ley con el formato de la API. `proyecto_api`, el registro de `proyecto/{id}`, tiene prioridad sobre lo que
    muestra SILpy. SILpy no muestra el tipo de promulgación ni la observación del decreto."""
    if proyecto_api:
        proyecto = {k: v for k, v in proyecto_api.items() if k in CAMPOS_PROYECTO_LEY}
    else:
        proyecto = {
            "idProyecto": fila["idProyecto"], "acapite": fila["acapite"], "expedienteCamara": fila["expedienteCamara"],
            "tipoProyecto": fila["tipoProyecto"], "origenProyecto": fila["origenProyecto"],
            "appURL": f"https://silpy.congreso.gov.py/expediente/{fila['idProyecto']}" if fila["idProyecto"] else None,
        }
    return {
        "idLey": fila["idLey"],
        "appURL": f"https://silpy.congreso.gov.py/ley/{fila['idLey']}",
        "numeroLey": fila["numeroLey"],
        "fechaSancion": fila["fechaSancion"],
        "fechaPromulgacion": fila["fechaPromulgacion"],
        "fechaPublicacion": fila["fechaPublicacion"],
        "proyecto": proyecto,
        "_propio": {"fuente": FUENTE},
    }


def leyes_faltantes(en_api, guardadas, inicio, fin, hoy, pedir=descargar, pedir_proyecto=None, salida_texto=print):
    """Leyes sancionadas entre `inicio` y `fin` (date) que están en SILpy y no en la API.

    `en_api` son los identificadores (idLey) que ya publica la API; `guardadas`, {idLey: ley} de la ejecución
    anterior. Se buscan las leyes con alguna fecha en los últimos DIAS_LEYES días hasta `hoy`; las guardadas que
    vuelven a aparecer se actualizan con lo que muestra SILpy. Devuelve (leyes vigentes, avisos). Si SILpy
    falla, se conservan las guardadas que la API todavía no publica.
    """
    vigentes = {i: l for i, l in guardadas.items() if i not in en_api}
    try:
        filas = buscar_leyes(pedir, hoy - timedelta(days=DIAS_LEYES), hoy)
    except ErrorSILpy as e:
        return dict(sorted(vigentes.items())), [f"SILpy: {e}. Se conservan las leyes ya guardadas."]
    for fila in filas:
        sancion = _fecha(fila["fechaSancion"])
        if fila["idLey"] in en_api or not fila["numeroLey"] or not sancion or not inicio <= sancion <= fin:
            continue
        nueva = fila["idLey"] not in vigentes
        proyecto = pedir_proyecto(fila["idProyecto"]) if pedir_proyecto and fila["idProyecto"] else None
        vigentes[fila["idLey"]] = armar_ley(fila, proyecto)
        if nueva:
            salida_texto(f"  ley {fila['numeroLey']} (idLey {fila['idLey']}) tomada de SILpy")
    return dict(sorted(vigentes.items())), []
