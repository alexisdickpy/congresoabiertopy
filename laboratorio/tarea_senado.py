"""Actualización semanal de los viajes del Senado desde una computadora (#215).

    python -m laboratorio.tarea_senado

La corre el Programador de tareas de Windows, porque el sitio del Senado rechaza los pedidos de GitHub. Usa una copia del
repositorio solo para esto, nunca una donde se trabaja. Trae la última versión de la rama, lee las listas nuevas y las
recientes, comprueba los datos y los sube. Si algo falla, no sube nada. Deja el detalle en tmp/tarea-senado.log.
"""

import os
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
REGISTRO = RAIZ / "tmp" / "tarea-senado.log"
DATOS = "laboratorio/datos/viajes.json"
RAMA = "laboratorio"
MARCA = "tarea.senado"  # configuración de git que identifica la copia propia de esta tarea


def correr(*orden):
    r = subprocess.run(orden, cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env={**os.environ, "PYTHONUTF8": "1", "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"})
    texto = (r.stdout + r.stderr).strip()
    if r.returncode:
        raise RuntimeError(f"{' '.join(orden[:4])}: {texto}")
    return texto


def actualizar():
    if subprocess.run(["git", "config", "--get", MARCA], cwd=RAIZ, capture_output=True).returncode:
        raise RuntimeError("esta no es la copia propia de la tarea")
    correr("git", "checkout", "--", DATOS)
    correr("git", "pull", "-q", "--rebase", "origin", RAMA)
    with tempfile.TemporaryDirectory() as carpeta:
        resumen = correr(sys.executable, "-m", "laboratorio.viajes", carpeta, "--camara", "senado", "--recientes")
    correr(sys.executable, "-m", "unittest", "laboratorio.pruebas.test_viajes")
    if correr("git", "status", "--porcelain", "--", DATOS):
        correr("git", "commit", "-q", "-m", "Viajes oficiales: datos del Senado actualizados", "--", DATOS)
    for intento in range(3):
        try:
            correr("git", "push", "-q", "origin", f"HEAD:{RAMA}")
            return resumen
        except RuntimeError:
            if intento == 2:
                raise
            correr("git", "pull", "-q", "--rebase", "origin", RAMA)


def principal():
    REGISTRO.parent.mkdir(exist_ok=True)
    try:
        resultado, codigo = "OK\n" + actualizar(), 0
    except Exception as e:
        resultado, codigo = f"ERROR, no se subió nada. {e}", 1
    with REGISTRO.open("a", encoding="utf-8") as f:
        f.write(f"{datetime.now():%Y-%m-%d %H:%M} {resultado}\n\n")
    return codigo


if __name__ == "__main__":
    if Path(sys.executable).stem.lower() == "pythonw":
        # Sin ventanas: python.exe con la consola oculta, que heredan git y curl.
        sys.exit(subprocess.run([str(Path(sys.executable).with_name("python.exe")), "-m", "laboratorio.tarea_senado"],
                                cwd=RAIZ, creationflags=subprocess.CREATE_NO_WINDOW).returncode)
    sys.exit(principal())
