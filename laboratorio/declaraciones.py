"""Declaraciones juradas de bienes y rentas de los legisladores, del portal de la Contraloría General de la República (#46).

    python -m laboratorio.declaraciones [--completa]

La corre los domingos laboratorio.tarea_senado, desde una computadora: el portal no contesta a los servidores de GitHub.

Busca a cada legislador del período por su nombre y guarda, de cada declaración presentada en el cargo: su número en el
portal (con él se arma el enlace al PDF oficial), el día, el motivo, el cargo y la institución. Escribe
laboratorio/datos/declaraciones.json. Las declaraciones ya guardadas no se vuelven a abrir, salvo con --completa.

Si el portal no responde o faltan más del 5 % de las declaraciones que había, queda la última copia y el programa termina
con error.

Criterios:
- La declaración trae datos personales y familiares. Se lee en memoria y solo se guarda lo de arriba: ni cédula, ni bienes,
  ni montos, ni familiares. La cédula se usa en memoria para no confundir a personas con el mismo nombre.
- Una persona se reconoce si su nombre no contradice al de la API del Congreso y, además, la propia declaración dice que
  ocupa un cargo electivo en el Congreso. Si dos personas distintas cumplen, no se guarda ninguna y se avisa con REVISAR.
- Solo las cargadas en el sistema del portal, donde la Contraloría tapa teléfono, domicilio y cuentas. Las escaneadas son
  anteriores y no se enlazan.
- Solo las presentadas desde DESDE. No encontrar una declaración no prueba que no se haya presentado.
"""

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

from laboratorio.votaciones import DATOS, RAIZ, Personas, sin_tildes

SALIDA = RAIZ / "laboratorio" / "datos" / "declaraciones.json"
API = "https://portaldjbr.contraloria.gov.py/portal-djbr/api/consultas/"
DESDE = "2023-06-30"
PAUSA = 1  # segundos entre pedidos
POR_PAGINA, PAGINAS = 50, 4
MINIMO = 0.95
MOTIVOS = {"ASUNCION AL CARGO": "asuncion", "BAJA DEL CARGO": "baja", "OTRO": "otro"}
# Quienes figuran en el portal con otro apellido, y cómo.
EQUIVALENCIAS = {101349: "REGINA LIZARELLA VALIENTE CABRERA", 101350: "CELESTE JOSEFINA AMARILLA VIUDA DE BOCCIA"}
RE_CONGRESO = re.compile(r"camara de (senadores|diputados)|congreso|senado")
RE_CARGO = re.compile(r"^(honorable )?(senador|diputad)")


def pedir(ruta, **parametros):
    url = API + ruta + ("?" + urllib.parse.urlencode(parametros) if parametros else "")
    for intento in range(3):
        try:
            with urllib.request.urlopen(url, timeout=40) as r:
                datos = json.load(r)
            time.sleep(PAUSA)
            return datos
        except (OSError, ValueError) as e:
            # Sin la dirección completa: el registro de la tarea es público.
            error = f"{ruta.split('/')[0]}: {type(e).__name__} {getattr(e, 'code', '')}".strip()
            time.sleep(PAUSA * 5 * (intento + 1))
    raise RuntimeError(f"el portal no respondió ({error})")


def buscar(nombre):
    """Las declaraciones del sistema, de este período, de quienes tienen esas palabras en el nombre, en ese orden."""
    filas = []
    for pagina in range(PAGINAS):
        d = pedir("declaraciones-djb", inicio=pagina * POR_PAGINA, cantidad=POR_PAGINA, orderBy=1, orderDir="desc",
                  filtros=json.dumps({"nombres": nombre}, ensure_ascii=False))
        if not isinstance(d.get("total"), int):
            raise RuntimeError("el portal cambió el formato de la lista")
        filas += d.get("lista") or []
        if len(filas) >= d["total"]:
            break
    return [f for f in filas if not f["fisico"] and f["fecha"][:10] >= "2023-06-01"]


def consultas(persona):
    """(las que se hacen siempre, las de repuesto). El portal distingue las tildes: va con ellas y sin ellas."""
    if otro := EQUIVALENCIAS.get(persona["idLegislador"]):
        return [otro], []
    n, a = persona["nombres"].upper().split(), [p for p in persona["apellidos"].upper().split() if len(p) > 3]
    sin = lambda t: re.sub("[ÁÉÍÓÚÜ]", lambda m: "AEIOUU"["ÁÉÍÓÚÜ".index(m[0])], t)
    dos = lambda *partes: list(dict.fromkeys([sin(" ".join(partes)), " ".join(partes)]))
    repuesto = dos(n[0], a[0]) + (dos(n[1], a[0]) if len(n) > 1 else []) + (dos(*a[:2]) if len(a) > 1 else [])
    return dos(n[0], *a[:2]), repuesto


def mismo_nombre(nombre, persona):
    """Si el nombre del portal no contradice al de la persona. A veces el portal junta las palabras."""
    if nombre == EQUIVALENCIAS.get(persona["idLegislador"]):
        return True
    n, a, t = Personas.partes(persona["nombres"]), Personas.partes(persona["apellidos"]), Personas.partes(nombre)
    if "".join(t) == "".join(n + a):
        return True
    return bool(set(n) & set(t) and a[0] in t and (set(t) <= set(n + a) or set(n + a) <= set(t)))


def leer_declaracion(d):
    """Lo que se guarda de una declaración, o None si no es de un cargo electivo en el Congreso."""
    if d.get("descEstado") != "CONFIRMADO" or not d.get("fechaConfirmacion"):
        return None
    for f in d.get("detalleFuncionarios") or []:
        cargo, institucion = (sin_tildes(f.get(k) or "").strip() for k in ("cargo", "institucionActual"))
        electo = (f.get("tipoCargo") or "").startswith("ELECTO")
        if RE_CONGRESO.search(institucion) and (electo or RE_CARGO.match(cargo)):
            # La hora viene en UTC; Paraguay está tres horas atrás.
            dia = (datetime.fromisoformat(d["fechaConfirmacion"]) - timedelta(hours=3)).date().isoformat()
            return {"fecha": dia, "motivo": MOTIVOS.get(d.get("descTipoPresentacion"), "otro"),
                    "cargo": f["cargo"].strip(), "institucion": f["institucionActual"].strip()} if dia >= DESDE else None
    return None


def de_persona(persona, conocidas):
    """(declaraciones, aviso) de un legislador. `conocidas`: {número: declaración ya guardada}."""
    siempre, repuesto = consultas(persona)
    vistas, elegidas, cedulas = {}, {}, {}
    for i, consulta in enumerate(siempre + repuesto):
        if i >= len(siempre) and elegidas:
            break
        filas = [f for f in buscar(consulta) if f["id"] not in vistas]
        vistas.update((f["id"], f) for f in filas)
        for f in filas:
            if not (f["cedula"] in cedulas or mismo_nombre(f["nombres"], persona)):
                continue
            d = conocidas.get(f["id"]) or leer_declaracion(pedir(f"djb-descargarjson/{f['id']}"))
            if d:
                elegidas[f["id"]] = {"id": f["id"], **d}
                cedulas.setdefault(f["cedula"], f["nombres"])
    if len(cedulas) > 1:
        return [], f"REVISAR, más de una persona posible: {persona['nombres']} {persona['apellidos']} ({persona['idLegislador']})"
    return sorted(elegidas.values(), key=lambda x: (x["fecha"], x["id"])), None


def leer(personas, anterior, completa=False):
    antes = (anterior or {}).get("legisladores", {})
    salida, avisos = {}, []
    for n, p in enumerate(personas, 1):
        clave = str(p["idLegislador"])
        conocidas = {} if completa else {d["id"]: {k: v for k, v in d.items() if k != "id"} for d in antes.get(clave, [])}
        lista, aviso = de_persona(p, conocidas)
        if aviso:
            avisos.append(aviso)
        elif lista:
            salida[clave] = lista
        if n % 20 == 0:
            print(f"{n} de {len(personas)}", file=sys.stderr, flush=True)
    cuantas = lambda x: sum(map(len, x.values()))
    if cuantas(salida) < cuantas(antes) * MINIMO:
        raise RuntimeError(f"lectura incompleta: {cuantas(salida)} declaraciones y antes había {cuantas(antes)}")
    return {"leido": date.today().isoformat(), "legisladores": dict(sorted(salida.items(), key=lambda x: int(x[0])))}, avisos


def principal():
    a = argparse.ArgumentParser()
    a.add_argument("carpeta", nargs="?", help="no se usa: la tarea semanal se la pasa a todos los lectores")
    a.add_argument("--completa", action="store_true")
    completa = a.parse_args().completa
    personas = json.loads((DATOS / "legisladores.json").read_text(encoding="utf-8"))
    anterior = json.loads(SALIDA.read_text(encoding="utf-8")) if SALIDA.exists() else None
    try:
        datos, avisos = leer(personas, anterior, completa)
    except RuntimeError as e:
        sys.exit(f"ERROR, queda la última copia. {e}")
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Declaraciones: {sum(map(len, datos['legisladores'].values()))} de {len(datos['legisladores'])} legisladores; "
          f"sin ninguna, {len(personas) - len(datos['legisladores'])}.")
    print("\n".join(avisos))


if __name__ == "__main__":
    principal()
