"""Texto de los documentos de Word 97-2003 (.doc), sin programas ni dependencias (#204).

Sigue los formatos publicados por Microsoft: [MS-CFB], el contenedor, y [MS-DOC], la lista de tramos del texto.
No distingue el texto borrado con control de cambios.
"""

import re
import struct

FIRMA = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
ULTIMO = 0xFFFFFFFA


def _partes(datos):
    """{nombre: contenido} de las partes grandes del contenedor."""
    lado = 1 << struct.unpack_from("<H", datos, 30)[0]
    sector = lambda n: datos[(n + 1) * lado : (n + 2) * lado]
    numeros = lambda b: struct.unpack(f"<{len(b) // 4}I", b)
    tablas, siguiente = list(struct.unpack_from("<109I", datos, 76)), struct.unpack_from("<I", datos, 68)[0]
    while siguiente < ULTIMO:
        *mas, siguiente = numeros(sector(siguiente))
        tablas += mas
    cadena = [x for t in tablas if t < ULTIMO for x in numeros(sector(t))]

    def leer(n):
        salida, vistos = [], set()
        while n < ULTIMO and n not in vistos:
            vistos.add(n)
            salida.append(sector(n))
            n = cadena[n]
        return b"".join(salida)

    indice, partes = leer(struct.unpack_from("<I", datos, 48)[0]), {}
    minimo = struct.unpack_from("<I", datos, 56)[0]
    for i in range(0, len(indice), 128):
        largo, inicio, tamano = struct.unpack_from("<H", indice, i + 64)[0], *struct.unpack_from("<II", indice, i + 116)
        if largo and indice[i + 66] == 2 and tamano >= minimo:
            partes[indice[i : i + largo - 2].decode("utf-16-le")] = leer(inicio)[:tamano]
    return partes


def texto(datos):
    """El texto principal, con un salto de línea por párrafo."""
    partes = _partes(datos)
    d = partes["WordDocument"]
    tabla = partes["1Table" if struct.unpack_from("<H", d, 10)[0] & 0x200 else "0Table"]
    caracteres = struct.unpack_from("<I", d, 0x4C)[0]
    inicio, largo = struct.unpack_from("<II", d, 0x1A2)
    c = tabla[inicio : inicio + largo]
    while c[0] == 1:
        c = c[3 + struct.unpack_from("<H", c, 1)[0] :]
    if c[0] != 2:
        raise ValueError("no se encontró la lista de tramos del texto")
    n = (struct.unpack_from("<I", c, 1)[0] - 4) // 12
    limites, tramos = struct.unpack_from(f"<{n + 1}I", c, 5), []
    for i in range(n):
        lugar, cuantos = struct.unpack_from("<I", c, 5 + 4 * (n + 1) + 8 * i + 2)[0], limites[i + 1] - limites[i]
        if lugar & 0x40000000:
            lugar = (lugar & 0x3FFFFFFF) // 2
            tramos.append(d[lugar : lugar + cuantos].decode("cp1252", "replace"))
        else:
            tramos.append(d[lugar : lugar + 2 * cuantos].decode("utf-16-le", "replace"))
    todo = "".join(tramos)[:caracteres]
    # Campos: \x13 instrucción \x14 resultado \x15. Solo queda el resultado.
    todo = re.sub(r"\x13[^\x13-\x15]*\x14?|\x15", "", todo)
    return re.sub(r"[\r\x07\x0b\x0c]", "\n", todo).replace("\x1e", "-").replace("\x1f", "")
