"""Lo común a las pruebas que salen de Sesión Digital y se actualizan solas (#217): votaciones y audios.

- Con --recientes se leen las sesiones desde DIAS_ATRAS días antes de la última lectura, porque la Cámara completa sus
  páginas con demora. Las anteriores quedan como estaban. Si la tarea estuvo parada, el plazo se estira solo.
- Si falta algo que antes estaba, se avisa con un error y no se escribe nada: queda la última copia buena.
- Los avisos que empiezan con REVISAR son para una persona. Se dan una sola vez, cuando aparece el caso.
"""

import argparse
import json
import os
import subprocess
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DIAS_ATRAS = 60
# Menos que esta parte de lo que había es señal de una lectura incompleta.
MINIMO = 0.95


def hoy():
    """El día de hoy en Paraguay."""
    return datetime.now(timezone(timedelta(hours=-3))).date().isoformat()


def por_leer(sesiones, previo, recientes):
    """Las sesiones que hay que leer: todas o, con `recientes`, las del plazo."""
    if not (recientes and previo.get("leido")):
        return sesiones
    desde = (date.fromisoformat(previo["leido"]) - timedelta(days=DIAS_ATRAS)).isoformat()
    return [s for s in sesiones if s["_propio"]["fecha"] >= desde]


def no_existe(url):
    """Si el sitio contesta que ese archivo no está. Cualquier otra falla puede ser pasajera."""
    r = subprocess.run(["curl", "-sL", "--ssl-no-revoke", "-m", "60", "-o", os.devnull, "-w", "%{http_code}", url], capture_output=True, text=True)
    return r.stdout.strip() in ("404", "410")


def exigir_completo(antes, ahora, que):
    """`antes` y `ahora`: la sesión de cada elemento. Falla si una sesión quedó vacía o si se perdió más que un resto."""
    antes, ahora = Counter(antes), Counter(ahora)
    vacias = sorted(s for s in antes if not ahora[s])
    if vacias:
        raise ValueError(f"sesiones que tenían {que} y ahora no: {', '.join(vacias)}")
    if not ahora or ahora.total() < antes.total() * MINIMO:
        raise ValueError(f"trae {ahora.total()} {que} y había {antes.total()}")


def ejecutar(programa, archivo, renovar, argumentos=None):
    """Lee la copia anterior, la renueva y la escribe solo si todo salió bien. Devuelve el código de salida."""
    p = argparse.ArgumentParser(prog=f"python -m laboratorio.{programa}")
    p.add_argument("carpeta", type=Path)
    p.add_argument("--recientes", action="store_true")
    a = p.parse_args(argumentos)
    previo = json.loads(archivo.read_text("utf-8")) if archivo.exists() else {}
    try:
        texto = renovar(a.carpeta, previo, a.recientes)
    except Exception as e:
        print(f"ERROR en {programa}, se conserva la última copia. {type(e).__name__}: {e}")
        return 1
    archivo.write_text(texto + "\n", "utf-8", newline="\n")
    return 0
