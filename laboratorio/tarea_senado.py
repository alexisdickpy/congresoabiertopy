"""Actualización semanal de los viajes (#215) y los salarios (#225) del Senado y de las declaraciones juradas de las dos
cámaras (#46), desde una computadora.

    python -m laboratorio.tarea_senado

La corre los jueves el Programador de tareas de Windows, un día antes de la tarea semanal de GitHub que publica (#261), porque el sitio del Senado rechaza los pedidos de GitHub y el portal de la
Contraloría no los contesta. Los videos los lee GitHub (#255). Usa una copia del repositorio solo para esto, nunca una donde se trabaja. Trae la última versión de la rama y los datos oficiales de main, lee lo nuevo,
comprueba los datos y los sube. Si una de las lecturas falla, queda su última copia y las demás se suben igual. Los salarios
necesitan el pdftotext de Xpdf, que viene con Git para Windows. Los PDF se
borran al terminar. Deja el detalle en tmp/tarea-senado.log.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
REGISTRO = RAIZ / "tmp" / "tarea-senado.log"
# (datos, lectura, pruebas, mensaje)
LECTURAS = [
    ("laboratorio/datos/viajes.json", ("viajes", "--camara", "senado", "--recientes"), "test_viajes", "Viajes oficiales: datos del Senado actualizados"),
    ("laboratorio/datos/salarios.json", ("salarios", "--camara", "senado", "--recientes"), "test_salarios", "Salarios: datos del Senado actualizados"),
    ("laboratorio/datos/declaraciones.json", ("declaraciones",), "test_declaraciones", "Declaraciones juradas actualizadas"),
]
RAMA = "laboratorio"
OFICIALES = "datos/fuente"  # se leen los de main, que se sincronizan a diario, y no se confirman en esta rama
MARCA = "tarea.senado"  # configuración de git que identifica la copia propia de esta tarea


def ruta_con_pdftotext():
    """El PATH y, al final, la carpeta de programas de Git para Windows: fuera de su consola, su pdftotext no se encuentra."""
    git = shutil.which("git")
    carpeta = Path(git).resolve().parents[1] / "mingw64" / "bin" if git else None
    return os.pathsep.join([os.environ.get("PATH", ""), *([str(carpeta)] if carpeta and carpeta.is_dir() else [])])


def correr(*orden):
    r = subprocess.run(orden, cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env={**os.environ, "PATH": ruta_con_pdftotext(), "PYTHONUTF8": "1", "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"})
    texto = (r.stdout + r.stderr).strip()
    if r.returncode:
        raise RuntimeError(f"{' '.join(orden[:4])}: {texto}")
    return texto


def leer(datos, programa, pruebas, mensaje):
    """Renueva y confirma unos datos. Si algo falla, los deja como estaban."""
    try:
        with tempfile.TemporaryDirectory() as carpeta:
            resumen = correr(sys.executable, "-m", f"laboratorio.{programa[0]}", carpeta, *programa[1:])
        correr(sys.executable, "-m", "unittest", f"laboratorio.pruebas.{pruebas}")
        if correr("git", "status", "--porcelain", "--", datos):
            correr("git", "commit", "-q", "-m", mensaje, "--", datos)
        return resumen
    except Exception:
        correr("git", "checkout", "--", datos)
        raise


def subir():
    for intento in range(3):
        try:
            return correr("git", "push", "-q", "origin", f"HEAD:{RAMA}")
        except RuntimeError:
            if intento == 2:
                raise
            correr("git", "pull", "-q", "--rebase", "origin", RAMA)


def actualizar():
    """(lo que pasó, si algo falló)."""
    if subprocess.run(["git", "config", "--get", MARCA], cwd=RAIZ, capture_output=True).returncode:
        raise RuntimeError("esta no es la copia propia de la tarea")
    correr("git", "checkout", "--", OFICIALES, *(datos for datos, *_ in LECTURAS))
    correr("git", "pull", "-q", "--rebase", "origin", RAMA)
    correr("git", "fetch", "-q", "origin", "main")
    correr("git", "restore", "--source=FETCH_HEAD", "--worktree", OFICIALES)
    textos, fallo = [], False
    for lectura in LECTURAS:
        try:
            textos.append(leer(*lectura))
        except Exception as e:
            textos.append(f"ERROR, queda la última copia. {e}")
            fallo = True
    correr("git", "restore", OFICIALES)
    subir()
    return "\n".join(textos), fallo


def principal():
    REGISTRO.parent.mkdir(exist_ok=True)
    try:
        texto, fallo = actualizar()
        resultado = ("CON ERRORES\n" if fallo else "OK\n") + texto
    except Exception as e:
        resultado, fallo = f"ERROR, no se subió nada. {e}", True
    with REGISTRO.open("a", encoding="utf-8") as f:
        f.write(f"{datetime.now():%Y-%m-%d %H:%M} {resultado}\n\n")
    return int(fallo)


if __name__ == "__main__":
    if Path(sys.executable).stem.lower() == "pythonw":
        # Sin ventanas: python.exe con la consola oculta, que heredan git y curl.
        sys.exit(subprocess.run([str(Path(sys.executable).with_name("python.exe")), "-m", "laboratorio.tarea_senado"],
                                cwd=RAIZ, creationflags=subprocess.CREATE_NO_WINDOW).returncode)
    sys.exit(principal())
