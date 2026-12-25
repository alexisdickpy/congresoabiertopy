"""Remuneraciones mensuales de los legisladores, según las nóminas de la Ley 5189/2014 de cada cámara (#52).

    python -m laboratorio.salarios CARPETA [--camara diputados|senado] [--recientes]

CARPETA guarda, fuera del repositorio, las listas y los PDF ya leídos: con una carpeta vacía se lee todo de nuevo. Con
--recientes se leen solo las nóminas nuevas, las que cambiaron de enlace y las de los últimos meses. Necesita el pdftotext
de Xpdf, no el de Poppler. Escribe laboratorio/datos/salarios.json.

Si una cámara no responde, cambia el formato o falta algo que antes estaba, se conserva su última copia y el programa
termina con error.

Criterios:
- Los PDF traen a todo el personal, con su número de cédula. Solo se guarda, de cada legislador: mes, concepto y montos.
  La cédula se usa en memoria para juntar las filas de una misma persona y no se escribe ni se muestra.
- Es legislador quien cobra dieta (objeto del gasto 112), que es solo de ellos. Su nombre tiene que corresponder a una
  única persona del período: si uno no se identifica, no se guarda nada de esa cámara.
- El concepto es el objeto del gasto de la nómina (CONCEPTOS). El sueldo (111) no se guarda: es de otro cargo público, con
  permiso. Un objeto nuevo tampoco: queda su número en
  sinReconocer y se avisa con REVISAR.
- Los montos van como figuran, también los que están en 0. Si la nómina dice que un pago corresponde a otro mes, queda
  anotado. Un mes sin nómina publicada queda sin datos.
- Las cámaras van por separado: el "devengado" no es lo mismo en las dos. En Diputados es siempre el presupuestado menos un
  porcentaje igual para todos; en el Senado es el mismo monto, salvo en pocos casos, en que es menor o 0.
- Quien solo cobra un pago de antes de DESDE es del período anterior y no se guarda.
"""

import argparse
import html
import json
import re
import subprocess
import sys
import time
from pathlib import Path

from laboratorio.debates import exigir_xpdf
from laboratorio.viajes import bajar_lista, enlace, leida
from laboratorio.votaciones import DATOS, RAIZ, Personas, bajar, plano, sin_tildes

SALIDA = RAIZ / "laboratorio" / "datos" / "salarios.json"
DIPUTADOS = "https://diputados.gov.py/transparencia/ley-5189"
SENADO = "https://www.senado.gov.py/index.php/enlaces-adicionales/menu-transparencia-activa/sub-menu-nominas-y-listados.html"
# El título de la nómina de Diputados cambió varias veces: "Nomina de Funcionarios", "Altas - Bajas y Bacancias".
BUSQUEDAS = ("NOMINA", "BAJAS")
MESES = "enero febrero marzo abril mayo junio julio agosto setiembre octubre noviembre diciembre".split()
DESDE = "2023-07"
MESES_RECIENTES = 2
PAUSA = 2  # segundos entre pedidos
RENGLONES = 3  # de más que puede ocupar una fila partida
DIETA = 112
CONCEPTOS = {DIETA: "dieta", 113: "gastos de representación", 114: "aguinaldo", 133: "bonificación por responsabilidad",
             199: "otros gastos del personal", 232: "pasajes y viáticos"}
SUELDO = 111
# Nombres que no entran en su celda y salen mezclados con la de al lado.
MEZCLADOS = {r"FRANCISCO OSVALDO MANUE.*VEILUVA": 101408, r"VIRINA MAURICIA VILLANUEVA VDA.*": 101393}
# Nombres de las nóminas que no alcanzan para reconocer a la persona, cada uno con una sola posible en su cámara.
EQUIVALENCIAS = {
    "MARIA CRISTINA VILLALBA LOPEZ": 101413,  # María Cristina Villalba de Abente
    "RAMON JUAN MANUEL ACEVEDO AYALA": 101414,  # Juan Manuel Acevedo Ayala
    "ENRIQUE SALYN CONCEPC BUZARQUIS CACERES": 101340,  # Enrique Salyn Concepción; el diputado es Enrique Antonio
    "DERLIS HERNNAN MAIDANA ZARZA": 101341,  # Derlis Hernán Maidana Zarza
    "COLYN GREGORIO SOROKA BENITEZ": 101364,  # Colym Gregorio Soroka Benítez
    "REGINA LIZARELLA VALIENTE CABRERA": 101349,  # Regina Lizarella Valiente de Rodríguez
}
# Nóminas publicadas sin todos los legisladores, comprobado en el PDF: la de julio de 2026 empieza por la mitad de la lista.
INCOMPLETAS = {("diputados", "2026-07")}
BANCAS = {"diputados": 80, "senado": 45}

# Año, mes, nivel, entidad, dependencia, línea (no siempre), cédula, nombre, estado, total (no siempre), objeto, fuente,
# categoría (no siempre), presupuestado, devengado, concepto y lo demás.
RE_INICIO = re.compile(r"20\d\d \d{1,2} 11 ")
RE_FILA = re.compile(
    r"(?P<anio>20\d\d) (?P<mes>\d{1,2}) 11 (?:\d+ )*?(?P<cedula>\d{4,8}) (?P<nombre>\D+?) (?:(?P<total>[\d.]+) )?"
    r"(?P<objeto>[1-9]\d\d) (?:\d\d )?(?:\S+ )?(?P<presupuestado>[\d.]+) (?P<devengado>[\d.]+) (?P<concepto>\D.*)$")
RE_ESTADO = re.compile(r"\s*(PERMANENTE|COMISIONAD[OA]|CONTRATAD[OA])\b.*$")


def mes_de(titulo):
    """AAAA-MM del título de una nómina, o None."""
    m = re.search(rf"({'|'.join(MESES)})\W*?_?\W*(20\d\d)", sin_tildes(titulo).replace("septiembre", "setiembre"))
    return f"{m[2]}-{MESES.index(m[1]) + 1:02}" if m else None


def iso(fecha):
    d, m, a = fecha.split("/")
    return f"{a if len(a) == 4 else '20' + a}-{m}-{d}"


def filas_html(pagina):
    """[(textos de las celdas, primer enlace)] de las tablas de la página."""
    for f in re.findall(r"<tr\b.*?</tr>", pagina, re.S):
        url = re.search(r'href="([^"]+)"', f)
        yield [plano(c) for c in re.findall(r"<td\b.*?</td>", f, re.S)], enlace(html.unescape(url[1])) if url else None


def indice_diputados(paginas):
    """{mes: (enlace, día de publicación)}. Si un mes figura dos veces, vale la publicación más nueva."""
    salida = {}
    for pagina in paginas:
        for celdas, url in filas_html(pagina):
            if len(celdas) < 2 or not url or not re.search(r"nomina|altas.*bajas", sin_tildes(celdas[1])):
                continue
            mes, dia = mes_de(celdas[1]), iso(celdas[0])
            if mes and mes >= DESDE and dia > salida.get(mes, ("", ""))[1]:
                salida[mes] = (url, dia)
    return salida


def indice_senado(pagina):
    """{mes: (enlace, None)}. La lista no dice qué día se publicó cada nómina."""
    salida = {}
    for celdas, url in filas_html(pagina):
        if len(celdas) < 5 or not url or not celdas[1].upper().startswith("NOMINA DE SENADORES"):
            continue
        mes = f"{celdas[3]}-{celdas[2][:2]}"
        if mes >= DESDE:
            salida.setdefault(mes, (url, None))
    return salida


def renglones(texto):
    """Las filas de la nómina que se pudieron leer. Una celda larga puede partir una fila en varios renglones."""
    actual, quedan = "", 0
    for linea in texto.splitlines():
        if RE_INICIO.match(linea):
            actual, quedan = linea, RENGLONES
        elif quedan:
            actual, quedan = f"{actual} {linea}", quedan - 1
        else:
            continue
        if m := RE_FILA.match(actual):
            yield m
            quedan = 0


def de_otro_mes(concepto, mes):
    """AAAA-MM si la nómina dice "correspondiente al mes de" otro mes, siempre anterior. A veces aclara el propio mes."""
    m = re.search(rf"correspondiente al? mes de ({'|'.join(MESES)})", sin_tildes(concepto).replace("septiembre", "setiembre"))
    if not m:
        return None
    n, anio = MESES.index(m[1]) + 1, int(mes[:4])
    otro = f"{anio if n <= int(mes[5:]) else anio - 1}-{n:02}"
    return otro if otro != mes else None


def identificar(nombre, personas):
    mezclado = next((i for patron, i in MEZCLADOS.items() if re.fullmatch(patron, nombre)), None)
    return mezclado or EQUIVALENCIAS.get(nombre) or next((i for p in personas if (i := p.buscar(nombre))), None)


def leer_nomina(texto, mes, *personas):
    """(filas, [nombres que no se identifican], {objetos que no se conocen}) de los legisladores.

    Cada fila: [idLegislador, objeto, presupuestado, devengado] y, si el pago es de otro mes, ese mes.
    """
    filas = list(renglones(texto))
    del_mes = lambda m: f"{m['anio']}-{int(m['mes']):02}"
    # Una nómina puede traer, además, unas pocas filas de un mes anterior.
    if sum(del_mes(m) == mes for m in filas) <= len(filas) * 0.9:
        raise ValueError(f"la nómina de {mes} trae {', '.join(sorted({del_mes(m) for m in filas} - {mes})) or 'otro formato'}")
    otro_mes = lambda m: de_otro_mes(m["concepto"], mes) or (del_mes(m) if del_mes(m) != mes else None)
    dietas = {m["cedula"]: RE_ESTADO.sub("", m["nombre"]) for m in filas
              if int(m["objeto"]) == DIETA and (otro_mes(m) or mes) >= DESDE}
    ids = {c: identificar(n, personas) for c, n in dietas.items()}
    numero = lambda x: int(x.replace(".", ""))
    salida, nuevos = [], set()
    for m in filas:
        id_, objeto = ids.get(m["cedula"]), int(m["objeto"])
        if objeto not in CONCEPTOS:
            if id_ and objeto != SUELDO:
                nuevos.add(objeto)
        elif id_:
            otro = otro_mes(m)
            salida.append([id_, objeto, numero(m["presupuestado"]), numero(m["devengado"]), *([otro] if otro else [])])
    return sorted(salida), [n for c, n in dietas.items() if not ids[c]], nuevos


def comprobar(filas, mes, bancas):
    """Si la lectura es creíble: una dieta por banca, más quienes entraron o salieron ese mes."""
    con_dieta = [f[0] for f in filas if f[1] == DIETA]
    if not bancas * 0.95 <= len(set(con_dieta)) <= bancas * 1.1:
        raise ValueError(f"la nómina de {mes} trae la dieta de {len(set(con_dieta))} legisladores")


def bajar_pdf(url, archivo):
    """El PDF, si llegó entero. Los sitios fallan a ratos: se reintenta con pausa."""
    if archivo.exists():
        return archivo
    for espera in (PAUSA, 5, 20, 40):
        time.sleep(espera)
        try:
            bajar(url, archivo)
        except subprocess.CalledProcessError:
            continue
        datos = archivo.read_bytes()
        if datos.startswith(b"%PDF") and b"%%EOF" in datos[-2048:]:
            return archivo
        archivo.unlink()
    raise RuntimeError(f"No responde: {url}")


def texto_de(pdf):
    # Con -layout, las celdas de una misma fila pueden quedar en renglones distintos; con -raw, mezcladas con las de otra.
    r = subprocess.run(["pdftotext", "-simple2", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, check=True)
    return re.sub(r"(?m)^ +| +$", "", re.sub(r" +", " ", r.stdout.decode("utf-8", "replace")))


def listas_diputados(carpeta):
    for busqueda in BUSQUEDAS:
        for n in range(1, 30):
            archivo = carpeta / f"diputados-{busqueda.lower()}-{n}.html"
            if not archivo.exists():
                time.sleep(PAUSA)
            pagina = bajar_lista(f"{DIPUTADOS}?search={busqueda}&page={n}", archivo, "<tbody")
            yield pagina
            if 'rel="next"' not in pagina:
                break


def leer_indice(camara, carpeta):
    """(índice, día en que se leyó)."""
    if camara == "diputados":
        indice = indice_diputados(listas_diputados(carpeta))
        return indice, leida(carpeta / f"diputados-{BUSQUEDAS[0].lower()}-1.html")
    archivo = carpeta / "senado.html"
    return indice_senado(bajar_lista(SENADO, archivo, "NOMINA DE SENADORES")), leida(archivo)


def por_leer(indice, previos, recientes):
    """Los meses que hay que leer: todos o, con `recientes`, los nuevos, los que cambiaron de enlace y los últimos."""
    if not recientes:
        return sorted(indice)
    ultimos = sorted(indice)[-MESES_RECIENTES:]
    return sorted(m for m in indice if m in ultimos or previos.get(m, {}).get("nomina") != indice[m][0])


def renovar_camara(camara, carpeta, legisladores, previo, recientes):
    indice, dia = leer_indice(camara, carpeta)
    previos = {n["mes"]: n for n in previo.get("nominas", [])}
    faltan = sorted(set(previos) - set(indice))
    if faltan or not indice:
        raise ValueError(f"la lista ya no trae las nóminas de: {', '.join(faltan) or 'ningún mes'}")
    personas = Personas(legisladores, "SENADORES" if camara == "senado" else "DIPUTADOS"), Personas(legisladores, "")
    nominas, leer = dict(previos), por_leer(indice, previos, recientes)
    for mes in leer:
        url, publicada = indice[mes]
        filas, sin_unir, nuevos = leer_nomina(texto_de(bajar_pdf(url, carpeta / f"{camara}-{mes}.pdf")), mes, *personas)
        if sin_unir:
            raise ValueError(f"legisladores sin identificar en {mes}: {'; '.join(sin_unir)}")
        incompleta = (camara, mes) in INCOMPLETAS
        if not incompleta:
            comprobar(filas, mes, BANCAS[camara])
        if nuevos:
            print(f"REVISAR, {camara} {mes}: conceptos que no se conocen, objeto del gasto {sorted(nuevos)}")
        nominas[mes] = {"mes": mes, "nomina": url, **({"publicada": publicada} if publicada else {}),
                        **({"incompleta": True} if incompleta else {}), **({"sinReconocer": sorted(nuevos)} if nuevos else {}), "filas": filas}
    print(f"{camara}: {len(nominas)} nóminas, de {min(nominas)} a {max(nominas)}; {len(leer)} leídas ahora")
    return {"fuente": SENADO if camara == "senado" else DIPUTADOS, "leido": dia, "nominas": [nominas[m] for m in sorted(nominas)]}


def renovar(datos, camaras, carpeta, legisladores, recientes=False):
    """(datos nuevos, {cámara: error}). La cámara que falla conserva su última copia."""
    salida, errores = dict(datos), {}
    for camara in camaras:
        try:
            salida[camara] = renovar_camara(camara, carpeta, legisladores, datos.get(camara, {}), recientes)
        except Exception as e:
            errores[camara] = f"{type(e).__name__}: {e}"
    return salida, errores


def escribir(datos):
    """El JSON, con una fila de la nómina por línea para que se lean los cambios."""
    en_linea = lambda m: "[" + " ".join(m[1].split()) + "]"
    return re.sub(r"\[(\s+\d+,[^\[\]]*)\]", en_linea, json.dumps(datos, ensure_ascii=False, indent=1)) + "\n"


def principal(argumentos=None):
    p = argparse.ArgumentParser(prog="python -m laboratorio.salarios")
    p.add_argument("carpeta", type=Path)
    p.add_argument("--camara", choices=BANCAS)
    p.add_argument("--recientes", action="store_true")
    a = p.parse_args(argumentos)
    exigir_xpdf()
    a.carpeta.mkdir(parents=True, exist_ok=True)
    legisladores = json.loads((DATOS / "legisladores.json").read_text("utf-8"))
    datos = json.loads(SALIDA.read_text("utf-8")) if SALIDA.exists() else {}
    salida, errores = renovar(datos, [a.camara] if a.camara else list(BANCAS), a.carpeta, legisladores, a.recientes)
    if salida != datos:
        SALIDA.write_text(escribir(salida), "utf-8", newline="\n")
    for camara, error in errores.items():
        print(f"ERROR en {camara}, se conserva la última copia. {error}")
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(principal())
