"""Sesiones de la Cámara de Diputados y su control de quórum (#185), desde Sesión Digital.

La API de datos abiertos no registra el quórum. La Cámara de Diputados publica una página por sesión, con su
cronología: horas, control de quórum y cierre. Los dos listados de Sesión Digital (el del año y el de años
anteriores) enlazan esas páginas. Las sesiones guardadas no se vuelven a pedir, salvo las de los últimos
DIAS_RELECTURA días, que la Cámara puede completar después. Se conservan aunque el listado deje de enlazarlas.

Se guardan los textos oficiales del primer control y del cierre. El estado de cada sesión es un dato propio que
sale de esos textos. Si una página dice que la sesión se levanta y no se reconoce el motivo, se avisa.

Un fallo de esta fuente no interrumpe la sincronización: quedan las sesiones ya guardadas y un aviso.
"""

import html
import re
import time
import urllib.error
import urllib.request
from datetime import date, timedelta

LISTADOS = ("https://diputados.gov.py/sesiones/sesion-digital",
            "https://diputados.gov.py/sesiones/sesion-digital/anos-anteriores")
BASE = "https://diario-sesiones.diputados.gov.py"
PAUSA = 1.0  # segundos entre pedidos
USER_AGENT = "congresoabiertopy/importador (+https://congresoabiertopy.com/contacto/)"
FUENTE = "Cámara de Diputados, Sesión Digital"
DIAS_RELECTURA = 15
# Código al final de la dirección de cada sesión. Los demás (la sesión preparatoria, SP) no se incluyen.
TIPOS = {"SO": "ORDINARIA", "SE": "EXTRAORDINARIA"}
SIN_QUORUM_AL_INICIO = "sin quórum al inicio"
LEVANTADA = "levantada por falta de quórum"
NINGUNA = "ninguna de las dos"

# "261202SE2", "250819SE-2" o "250122-SE": la fuente cambió la forma del código en mayo de 2025.
RE_CODIGO = re.compile(r"(\d{2})(\d{2})(\d{2})-?(S[A-Z])-?\d*")
RE_ENLACE = re.compile(r"diario-sesiones\.diputados\.gov\.py/([^/\"']+)/index\.html?")
QUORUM = r"qu[oó]rum"
SIN_QUORUM = rf"No\s+(?:se\s+)?(?:re[uú]ne|registra)\s+(?:el\s+)?{QUORUM}(?:\s+(?:requerido|necesario))?"
CONTROL = "§"  # reemplaza a "Control de quorum" o "Verificación de quorum", que es el rótulo y no el resultado
ROTULO = r"A consideraci[oó]n"  # rótulo de la columna de la moción, que a veces corta el resultado en dos
ENTRE = rf"(?:[\s.,{CONTROL}]|{ROTULO})*(?:Art\.\s*\d+\s+del\s+Reglamento\s+Interno\.\s*)?"
CONSECUENCIA = r"Se\s+(?:levanta\s+la\s+sesi[oó]n|(?:convoca|llama)\s+(?:a\s+)?sesi[oó]n\s+extraordinaria)"
RE_INICIO = re.compile(
    rf"\s*[\d:-]+\s*Inicio de la sesi[oó]n[^{CONTROL}]{{0,90}}{CONTROL}[\s{CONTROL}]*"
    rf"({SIN_QUORUM}(?:{ENTRE}{CONSECUENCIA})*)", re.I)
RE_CONTROL_INICIAL = re.compile(
    rf"\s*[\d:-]+\s*Inicio de la sesi[oó]n[^{CONTROL}]{{0,90}}{CONTROL}[\s{CONTROL}]*"
    rf"(Se\s+(?:re[uú]ne|registra)\s+(?:el\s+)?{QUORUM}(?:\s+(?:requerido|necesario))?)", re.I)
RE_CIERRE = re.compile(rf"{SIN_QUORUM}{ENTRE}Se\s+levanta\s+la\s+sesi[oó]n", re.I)
RE_LEVANTA = re.compile(r"se\s+levanta\s+la\s+sesi[oó]n", re.I)


class ErrorDiputados(RuntimeError):
    """El sitio de la Cámara no respondió o respondió algo que no se pudo leer."""


def descargar(url, pausa=PAUSA, reintentos=1):
    for intento in range(reintentos + 1):
        try:
            pedido = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return r.read()
        except (urllib.error.URLError, OSError) as e:
            if intento == reintentos:
                raise ErrorDiputados(f"No se pudo obtener {url}: {type(e).__name__}") from e
        finally:
            time.sleep(pausa)


def direccion(codigo):
    return f"{BASE}/{codigo}/index.htm"


def leer_listado(pagina):
    """({código: (fecha, tipo)} de las sesiones ordinarias y extraordinarias que enlaza un listado, códigos que no
    se reconocen)."""
    sesiones, desconocidos = {}, []
    for codigo in RE_ENLACE.findall(pagina.decode("utf-8", errors="replace")):
        partes = RE_CODIGO.fullmatch(codigo)
        if not partes:
            desconocidos.append(codigo)
        elif partes[4] in TIPOS:
            sesiones[codigo] = (date(2000 + int(partes[1]), int(partes[2]), int(partes[3])), TIPOS[partes[4]])
    return sesiones, desconocidos


def _texto(pagina):
    """Texto visible de la página, que se exporta desde Word en windows-1252."""
    sin_marcas = re.sub(r"<!--.*?-->|<style.*?</style>|<xml.*?</xml>|<[^>]+>", " ",
                        pagina.decode("windows-1252", errors="replace"), flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(sin_marcas)).strip()


def _oficial(texto):
    """Un texto oficial recortado, sin los rótulos de control que quedan en el medio."""
    return re.sub(r"\s+", " ", re.sub(rf"{ROTULO}|{CONTROL}", " ", texto)).strip(" .,") + "."


def leer_sesion(codigo, fecha, tipo, pagina):
    """(registro, aviso) de la página de una sesión."""
    texto = _texto(pagina)
    corte = texto.find("Formato abierto")
    if corte < 0:
        raise ErrorDiputados(f"La página de la sesión {codigo} no tiene la cronología esperada")
    titulo = re.search(r"Sesi[oó]n\s+(?:Extrao|O)rdinaria[^:]*?\d{4}", texto[:corte], re.I)
    cronologia = re.sub(rf"(?:Control|Verificaci[oó]n) de {QUORUM}", CONTROL, texto[corte + len("Formato abierto"):], flags=re.I)
    hora_inicio = re.match(r"\s*(\d{1,2}:\d{2})", cronologia)
    hora_fin = re.search(r"Hora de finalizaci[oó]n:\s*(\d{1,2}:\d{2})", cronologia)
    sin_inicio = RE_INICIO.match(cronologia)
    control = sin_inicio or RE_CONTROL_INICIAL.match(cronologia)
    cierres = [] if sin_inicio else RE_CIERRE.findall(cronologia)
    registro = {
        "idSesion": codigo,
        "url": direccion(codigo),
        "titulo": titulo.group(0) if titulo else None,
        "horaInicio": hora_inicio.group(1) if hora_inicio else None,
        "horaFin": hora_fin.group(1) if hora_fin else None,
        "controlInicial": _oficial(control.group(1)) if control else None,
        "cierre": _oficial(cierres[-1]) if cierres else None,
        "_propio": {
            "fecha": fecha.isoformat(),
            "tipo": tipo,
            "estado": SIN_QUORUM_AL_INICIO if sin_inicio else LEVANTADA if cierres else NINGUNA,
            "fuente": FUENTE,
        },
    }
    aviso = None
    if not sin_inicio and not cierres and RE_LEVANTA.search(cronologia):
        aviso = f"La sesión {codigo} de Diputados se levantó por un motivo que no se reconoció: revisar {direccion(codigo)}"
    return registro, aviso


def sesiones(guardadas, inicio, fin, hoy, pedir=descargar, progreso=print):
    """(registros ordenados, avisos): las sesiones guardadas más las nuevas y las recientes, releídas."""
    registros = {s["idSesion"]: s for s in guardadas}
    avisos, enlazadas = [], {}
    for listado in LISTADOS:
        try:
            nuevas, desconocidos = leer_listado(pedir(listado))
            enlazadas.update(nuevas)
            avisos += [f"Sesiones de Diputados: enlace con un código que no se reconoce, {c}" for c in desconocidos]
        except ErrorDiputados as e:
            avisos.append(f"Sesiones de Diputados: {e}")
    if not enlazadas and not avisos:
        avisos.append("Sesiones de Diputados: los listados no enlazan ninguna sesión")
    for codigo, (fecha, tipo) in sorted(enlazadas.items()):
        if not inicio <= fecha <= fin:
            continue
        if codigo in registros and fecha < hoy - timedelta(days=DIAS_RELECTURA):
            continue
        try:
            registros[codigo], aviso = leer_sesion(codigo, fecha, tipo, pedir(direccion(codigo)))
        except ErrorDiputados as e:
            aviso = f"Sesiones de Diputados: {e}"
        if aviso:
            avisos.append(aviso)
    progreso(f"Sesiones de Diputados con su control de quórum: {len(registros)}")
    return [registros[c] for c in sorted(registros)], avisos
