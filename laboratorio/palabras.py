"""Cuenta las palabras de los debates de Diputados a partir de los Diarios de Sesiones (#194).

Uso, desde la raíz del repositorio:

    python -m laboratorio.palabras CARPETA_DE_PDF

Descarga en esa carpeta (fuera del repositorio) los diarios que falten, separa las intervenciones por
orador y escribe laboratorio/datos/palabras-diputados.json. Guarda solo conteos, no el texto. Necesita
el programa pdftotext.
"""

import collections
import json
import re
import subprocess
import sys
import unicodedata
import urllib.parse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PERIODO = "2023-2028"
DESDE = "2023-07-01"
LISTADO = "https://diputados.gov.py/sesiones/diario-sesiones"
SALIDA = RAIZ / "laboratorio" / "datos" / "palabras-diputados.json"
#: Usos mínimos, entre todos los diputados, para que un término entre en el archivo.
MINIMO_PALABRA = 40
MINIMO_FRASE = 40
#: Una frase se descarta si casi siempre es parte de otra más larga ("Previsión Social").
PARTE_DE_OTRA = 0.7

MESES = "enero febrero marzo abril mayo junio julio agosto setiembre octubre noviembre diciembre".split()

# Encabezado de cada intervención: "SEÑOR DIPUTADO NOMBRE Y APELLIDO:", "SEÑOR PRESIDENTE:"…
_MAYUSCULAS = "A-ZÁÉÍÓÚÜÑ"
ENCABEZADO = re.compile(
    rf"(?<![{_MAYUSCULAS}])((?:SEÑORA?|SECRETARI[OA]|PROSECRETARI[OA]|PRESIDENT[EA]|VICEPRESIDENT[EA]|DIPUTAD[OA])"
    rf"(?:[ ][{_MAYUSCULAS}.’'\-]+){{0,14}}(?: ?\([^)]{{1,60}}\))?) ?:"
)
CONDUCCION = re.compile(r"PRESIDENT|SECRETARI")

# Palabras sin contenido propio: nexos, pronombres, verbos auxiliares y muletillas.
VACIAS = set(
    """a al algo alguien algun alguna algunas alguno algunos alla alli ambos ante antes aquel aquella aquellas aquello
    aquellos aqui aca ahi ahora asi aun aunque bajo bastante bien cada casi como con contra cosa cosas cual cuales cualquier
    cuando cuanto cuanta cuantos cuantas cuyo cuya cuyos cuyas da dado dan dar de debe deben decir decimos del demas dentro desde despues dia dias
    dice dicen dicho dijo dijeron digo donde dos durante e el ella ellas ello ellos en encima entonces entre era eran eramos
    es esa esas ese eso esos esta estaba estaban estado estamos estan estar estara estas este esto estos estoy etc ex fue fueron
    fuera fui gran grande grandes ha haber habia habian habiendo habla hablando hablar hace hacen hacer haciendo hacemos hacia hago han
    hasta hay haya hayan he hecho hemos hice hicieron hizo hoy igual incluso ir ya la las le les lo los luego mas me mejor menos mi mis
    misma mismas mismo mismos momento mucha muchas mucho muchos muy nada nadie ni ningun ninguna ninguno no nos nosotros nosotras nuestra nuestras
    nuestro nuestros nunca o os otra otras otro otros para parece parte pero poco poca pocos pocas poder podemos podria podrian por porque pude pueda
    puedan puede pueden puedo pues que quien quienes quiere quieren quiero quisiera realmente saber sabe saben sabemos se sea sean seguir segun ser sera seran si sido siempre siendo
    simplemente sin sino sobre solamente solo somos son soy su sus tal tales tambien tampoco tan tanta tantas tanto tantos te tener tenemos
    tenga tengan tengo tenia tenian ti tiene tienen toda todas todavia todo todos tras tu tuvo tuvieron un una unas uno unos usted ustedes va vamos van
    vaya ve vemos ver vez veces viene vienen voy vos y yo cierto claro caso manera forma tema temas punto puntos obviamente justamente tipo creo decia dentro
    primer primera primero segundo segunda tercer tercero cuatro cinco seis siete ocho nueve diez tres mil cien ciento veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa
    fueran fuese hubiera hubiese seria serian estaria iba iban vino hubo sigue siguen tenido puesto dando debemos deberia través respecto sentido embargo ejemplo supuesto nuevamente
    siguiente lastimosamente prácticamente siquiera seguramente principalmente absolutamente inclusive además solicito solicitar pido pedir
    solicitamos podamos teniendo varios diferentes existe corresponde darle poner llevar dejar pasar disculpe adelante entiendo usar uso
    nombre fin nivel mal ayer mañana buen usd art aún acá allá quizás quizá tampoco ustedes empezar terminar decirle decirles necesitamos necesita
    haga hagan hagamos hicimos quería puse pone ponen tomar toma toman trata tratar tratando través cuestión cuestiones posible mayor alto lugar cuenta
    ese aquel nomas nomás digamos verdad bueno buena buenos buenas dije diciendo queremos queria llegar lado medio pasa paso sola solos""".split()
)
# Fórmulas de cortesía y trámite de la sesión, que todos repiten.
FORMULAS = set(
    """presidente presidenta señor señora señores señoras diputado diputada diputados diputadas colega colegas gracias muchas
    honorable camara palabra palabras sala sesion plenaria plenario pleno compañero compañera compañeros compañeras tarde tardes noches
    favor permiso saludo saludos querido querida queridos secretario secretaria nacional nacionales mocion mocionar consideracion tratamiento orden""".split()
)
# Partículas frecuentes del guaraní.
GUARANI = set(
    """ko la niko ningo ha haʼe ha'e pe upe upea upéa umi peteĩ petei che nde ñande ore chupe pende hina hína oi oĩ ndaipori ndaipóri avei mba'e
    haguã hagua rehe gua guive peve kuri vaekue va'ekue va upeicha péicha peicha koa kóa ko'a ko'ã voi nte katu jey hikuái hikuai heta mba'eicha ramo
    oiko oje ndoje ndo nda upépe upepe ápe ape kova upeva haku ndaha'ei ndahaei mba péva pea ekue kue oho oñe oje'e aguyje maitei opa opavave ndaje ha'ete py'a oikuaa oguereko ñandéve oreve chéve ndéve hese ichupe hetave""".split()
)


def sin_tildes(texto):
    """En minúsculas y sin tildes, pero con la ñ."""
    texto = texto.lower().replace("ñ", "\0").replace("’", "'").replace("ʼ", "'").replace("´", "'").replace("‘", "'").replace("`", "'")
    texto = "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")
    return texto.replace("\0", "ñ")


EXCLUIDAS = {sin_tildes(p) for p in VACIAS | FORMULAS | GUARANI}
NEXOS = {"de", "del", "la", "las", "los", "el", "y", "a", "al", "en"}


def limpiar(texto):
    """Texto corrido, sin encabezados ni números de página."""
    lineas = []
    for linea in texto.replace("\f", "\n").split("\n"):
        linea = linea.strip()
        if re.fullmatch(r"\d{1,3}|HONORABLE C[ÁA]MARA DE DIPUTADOS(?: \d{1,3})?|", linea):
            continue
        lineas.append(linea)
    return re.sub(r"\s+", " ", " ".join(lineas))


def separar(texto):
    """[(encabezado, texto de la intervención)], en orden. `texto` ya limpio."""
    partes = ENCABEZADO.split(texto)
    # Las decisiones ("-APROBADO-") las anota el diario, no las dice el orador.
    return [(e.strip(), re.sub(r"-[A-ZÁÉÍÓÚÑ ,.]{4,}-", " ", t)) for e, t in zip(partes[1::2], partes[2::2])]


def fecha_de(texto):
    """Fecha de la sesión según el título del diario, en ISO."""
    m = re.search(r"(\d{1,2})\s*(?:º|°)?\s+(?:de\s+)?([a-z]+)\s+(?:de\s+|del\s+)+(?:año\s+)?(20\d\d)", texto[:1500], re.I)
    if not m:
        return None
    mes = sin_tildes(m[2]).replace("septiembre", "setiembre")
    return f"{m[3]}-{MESES.index(mes) + 1:02}-{int(m[1]):02}" if mes in MESES else None


class Personas:
    """Une el nombre de un encabezado con un diputado de datos/. Si no hay una sola opción, no une."""

    def __init__(self, legisladores):
        self.lista = [
            (x["idLegislador"], set(self._partes(x["nombres"])), set(self._partes(x["apellidos"])))
            for x in legisladores
            if "DIPUTADOS" in x["camaraParlamentario"]
        ]

    @staticmethod
    def _partes(nombre):
        return [p for p in re.findall(r"[a-zñ]+", sin_tildes(nombre)) if p not in {"de", "del", "la", "los", "las", "y"}]

    def buscar(self, encabezado):
        nombre = re.sub(r"^(SEÑORA?|DIPUTAD[OA]|NACIONAL)\b", "", encabezado)
        partes = set(self._partes(re.sub(r"\b(SEÑORA?|DIPUTAD[OA]|NACIONAL)\b", " ", nombre)))
        puntos = [
            (len(partes & nombres) + 2 * len(partes & apellidos), id_)
            for id_, nombres, apellidos in self.lista
            # Alcanza con un nombre y un apellido, o con dos apellidos ("DIPUTADO URBIETA CUEVAS").
            if (partes & nombres and partes & apellidos) or (len(partes) == 2 and partes <= apellidos)
        ]
        if not puntos:
            return None
        mayor = max(puntos)[0]
        iguales = [id_ for p, id_ in puntos if p == mayor]
        return iguales[0] if len(iguales) == 1 else None


def terminos(texto):
    """(cantidad de palabras, términos contados, forma escrita de cada término)."""
    total, cuenta, formas = 0, collections.Counter(), {}
    for tramo in re.split(r"[.,;:!?¡¿()«»“”\"…]|--| - ", texto):
        escritas = re.findall(r"[^\W\d_]+(?:['’ʼ´‘`][^\W\d_]+)*", tramo)
        total += len(escritas)
        claves = [sin_tildes(p) for p in escritas]
        llenas = [i for i, c in enumerate(claves) if len(c) > 2 and c not in EXCLUIDAS]
        for i in llenas:
            cuenta[claves[i]] += 1
            formas.setdefault(claves[i], collections.Counter())[escritas[i]] += 1
        # Frases: de dos a cuatro palabras con contenido, juntas o unidas por nexos ("caja de jubilaciones").
        for k, i in enumerate(llenas):
            anterior = i
            for j in llenas[k + 1 : k + 4]:
                if j - anterior > 3 or any(c not in NEXOS for c in claves[anterior + 1 : j]):
                    break
                clave = " ".join(claves[i : j + 1])
                cuenta[clave] += 1
                formas.setdefault(clave, collections.Counter())[" ".join(escritas[i : j + 1])] += 1
                anterior = j
    return total, cuenta, formas


def partes_de_otra(general, candidatos):
    """Frases que casi siempre se dicen dentro de una más larga, que ya las representa."""
    sobran = set()
    for larga in candidatos:
        palabras = larga.split()
        for i in range(len(palabras)):
            for j in range(i + 2, len(palabras) + 1):
                corta = " ".join(palabras[i:j])
                if corta != larga and corta in general and general[larga] >= PARTE_DE_OTRA * general[corta]:
                    sobran.add(corta)
    return sobran


def analizar(texto):
    """Intervenciones de un diario ya contadas: [(encabezado, palabras, términos, formas)]."""
    return [(encabezado, *terminos(dicho)) for encabezado, dicho in separar(texto)]


def contar(documentos, personas):
    """Resume los documentos [{fecha, tipo, url, intervenciones}] en el archivo que usa el sitio."""
    formas = collections.defaultdict(collections.Counter)
    general = collections.Counter()
    por_persona = collections.defaultdict(lambda: {"palabras": 0, "intervenciones": 0, "sesiones": set(), "c": collections.Counter(), "s": collections.Counter()})
    por_mes = collections.defaultdict(lambda: {"palabras": 0, "c": collections.Counter()})
    sesiones, sin_unir = [], collections.Counter()
    reparto = collections.Counter()
    for doc in documentos:
        propias = 0
        en_sesion = collections.defaultdict(collections.Counter)
        for encabezado, total, cuenta, escritas in doc["intervenciones"]:
            if CONDUCCION.search(encabezado):
                reparto["conduccion"] += total
                continue
            id_ = personas.buscar(encabezado)
            if id_ is None:
                reparto["otros"] += total
                sin_unir[encabezado] += total
                continue
            reparto["diputados"] += total
            propias += total
            p = por_persona[id_]
            p["palabras"] += total
            p["intervenciones"] += 1
            p["sesiones"].add(doc["url"])
            en_sesion[id_].update(cuenta)
            mes = por_mes[doc["fecha"][:7]]
            mes["palabras"] += total
            mes["c"].update(cuenta)
            general.update(cuenta)
            for clave, f in escritas.items():
                formas[clave].update(f)
        for id_, cuenta in en_sesion.items():
            por_persona[id_]["c"].update(cuenta)
            por_persona[id_]["s"].update(cuenta.keys())
        sesiones.append({"fecha": doc["fecha"], "tipo": doc["tipo"], "url": doc["url"], "palabras": propias})
    pasan = [t for t, n in general.items() if n >= (MINIMO_FRASE if " " in t else MINIMO_PALABRA)]
    elegidos = sorted(
        set(pasan) - partes_de_otra(general, pasan),
        key=lambda t: (-general[t], t),
    )
    lugar = {t: i for i, t in enumerate(elegidos)}
    datos = {
        "periodo": PERIODO,
        "camara": "CAMARA DE DIPUTADOS",
        "fuente": LISTADO,
        "minimos": {"palabra": MINIMO_PALABRA, "frase": MINIMO_FRASE},
        "reparto": dict(reparto),
        "sesiones": sorted(sesiones, key=lambda s: (s["fecha"], s["url"])),
        # Cada término: [clave de búsqueda, forma más usada, usos].
        "terminos": [[t, _forma(formas[t]), general[t]] for t in elegidos],
        # Conteos en una sola lista: por mes, lugar del término y usos; por diputado, lugar, usos y sesiones.
        "meses": {
            m: {"palabras": v["palabras"], "c": [x for t, n in _en_orden(v["c"], lugar) for x in (lugar[t], n)]}
            for m, v in sorted(por_mes.items())
        },
        "diputados": {
            str(i): {
                "palabras": v["palabras"],
                "intervenciones": v["intervenciones"],
                "sesiones": len(v["sesiones"]),
                "c": [x for t, n in _en_orden(v["c"], lugar) for x in (lugar[t], n, v["s"][t])],
            }
            for i, v in sorted(por_persona.items())
        },
    }
    return datos, sin_unir


def _en_orden(cuenta, lugar):
    return sorted(((t, n) for t, n in cuenta.items() if t in lugar), key=lambda x: lugar[x[0]])


def _forma(cuenta):
    """Forma escrita más usada; en minúscula si alguna vez aparece así en el medio de una oración."""
    minuscula = collections.Counter()
    for f, n in cuenta.items():
        minuscula[f.lower()] += n
    mejor = minuscula.most_common(1)[0][0]
    en_minuscula = cuenta.get(mejor, 0)
    if en_minuscula * 5 >= sum(cuenta.values()):
        return mejor
    return max((n, f) for f, n in cuenta.items() if f.lower() == mejor)[1]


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
        html = _curl(f"{LISTADO}?page={n}").decode("utf-8")
        return re.findall(r'https://[^"]*?/storage/diarios/[^"]+\.pdf', html), [int(x) for x in re.findall(r"\?page=(\d+)", html)]

    primera, otras = pagina(1)
    with ThreadPoolExecutor(4) as e:
        resto = list(e.map(lambda n: pagina(n)[0], range(2, max(otras, default=1) + 1)))
    return list(dict.fromkeys(u for lista in [primera, *resto] for u in lista))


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
    texto = limpiar(txt.read_text("utf-8", "replace"))
    titulo = texto[:300].upper()
    tipo = next((t for t in ("EXTRAORDINARIA", "ESPECIAL", "PREPARATORIA", "ORDINARIA") if t in titulo), None)
    return {"url": url, "fecha": fecha_de(texto), "tipo": tipo, "texto": texto, "txt": str(txt)}


def diputados():
    return Personas(json.loads((RAIZ / "datos" / "fuente" / PERIODO / "legisladores.json").read_text("utf-8")))


def diarios(carpeta):
    """(diarios del período que se usan, cantidad publicada). Descarga los que falten."""
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as e:
        documentos = list(e.map(lambda u: leer(u, carpeta), direcciones()))
    sin_fecha = [d["url"] for d in documentos if not d["fecha"]]
    if sin_fecha:
        print("Sin fecha legible (no se usan):", *sin_fecha, sep="\n  ")
    usados, vistos = [], set()
    for d in documentos:
        huella = d["texto"]
        if d["fecha"] and d["fecha"] >= DESDE and huella not in vistos:
            vistos.add(huella)
            usados.append(d)
    return usados, len(documentos)


def principal(carpeta):
    usados, publicados = diarios(carpeta)
    with ProcessPoolExecutor(4) as e:
        for d, intervenciones in zip(usados, e.map(analizar, [d["texto"] for d in usados])):
            d["intervenciones"] = intervenciones
    datos, sin_unir = contar(usados, diputados())
    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8", newline="\n")
    r = datos["reparto"]
    print(f"{len(usados)} diarios de {publicados}; {len(datos['terminos'])} términos; reparto {r}")
    print("Más texto sin unir a un diputado:", sin_unir.most_common(25))


if __name__ == "__main__":
    principal(sys.argv[1])
