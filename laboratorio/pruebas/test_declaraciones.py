import copy
import json
import re
import unittest
from unittest import mock

from laboratorio import declaraciones as d

PERSONA = {"idLegislador": 1, "nombres": "Ana Belén", "apellidos": "Núñez Benítez"}
CARGO = {"institucionActual": "HONORABLE CAMARA DE SENADORES", "cargo": "SENADORA DE LA NACIÓN", "tipoCargo": "ELECTO/A"}
OTRO_CARGO = {"institucionActual": "MINISTERIO DE SALUD", "cargo": "SERVICIOS GENERALES", "tipoCargo": "CONTRATADO/A"}


def fila(id_, nombre, cedula, fecha="2023-07-10 12:00:00", fisico=False):
    return {"id": id_, "nombres": nombre, "cedula": cedula, "fecha": fecha, "fisico": fisico, "periodo": 2023}


def documento(*cargos, **cambios):
    return {"descEstado": "CONFIRMADO", "fechaConfirmacion": "2023-07-12 01:30:00", "descTipoPresentacion": "ASUNCION AL CARGO",
            "cedula": "123", "totalActivo": 5, "detalleFuncionarios": list(cargos), **cambios}


class Portal:
    """El portal de mentira: responde lo mismo a cualquier nombre y cuenta los documentos que se abren."""

    def __init__(self, filas, documentos):
        self.filas, self.documentos, self.abiertos = filas, documentos, []

    def __call__(self, ruta, **parametros):
        if ruta == "declaraciones-djb":
            return {"total": len(self.filas), "lista": copy.deepcopy(self.filas)}
        self.abiertos.append(int(ruta.split("/")[1]))
        return self.documentos[self.abiertos[-1]]


class Nombres(unittest.TestCase):
    def test_no_contradice(self):
        for nombre in ("ANA BELEN NUÑEZ BENITEZ", "ANABELEN NUÑEZBENITEZ", "ANA BELÉN,NÚÑEZ,BENÍTEZ", "ANA NUÑEZ"):
            self.assertTrue(d.mismo_nombre(nombre, PERSONA), nombre)
        for nombre in ("ANA BELEN NUÑEZ VERA", "ANA BENITEZ", "CARLOS NUÑEZ BENITEZ", "ANA LUZ NUÑEZ"):
            self.assertFalse(d.mismo_nombre(nombre, PERSONA), nombre)

    def test_consultas_con_y_sin_tildes(self):
        self.assertEqual(d.consultas(PERSONA)[0], ["ANA NUÑEZ BENITEZ", "ANA NÚÑEZ BENÍTEZ"])


class Lectura(unittest.TestCase):
    def leer(self, filas, documentos, anterior=None, completa=False):
        portal = Portal(filas, documentos)
        with mock.patch.object(d, "pedir", portal):
            return (*d.leer([PERSONA], anterior, completa), portal.abiertos)

    def test_solo_cargos_del_congreso_y_sin_datos_personales(self):
        filas = [fila(7, "ANA BELEN NUÑEZ BENITEZ", 123), fila(8, "ANA NUÑEZ BENITEZ", 999), fila(9, "ANA BELEN NUÑEZ BENITEZ", 123, fisico=True)]
        datos, avisos, _ = self.leer(filas, {7: documento(OTRO_CARGO, CARGO), 8: documento(OTRO_CARGO)})
        # Las 01:30 en UTC son las 22:30 del día anterior.
        self.assertEqual(datos["legisladores"], {"1": [{"id": 7, "fecha": "2023-07-11", "motivo": "asuncion", "cargo": CARGO["cargo"], "institucion": CARGO["institucionActual"]}]})
        self.assertEqual(avisos, [])

    def test_dos_personas_posibles_no_se_guardan(self):
        datos, avisos, _ = self.leer([fila(7, "ANA NUÑEZ", 123), fila(8, "ANA NUÑEZ", 999)], {7: documento(CARGO), 8: documento(CARGO)})
        self.assertEqual(datos["legisladores"], {})
        self.assertRegex(avisos[0], "^REVISAR")
        self.assertNotRegex(avisos[0], "123|999")

    def test_no_abre_las_conocidas_y_no_pierde_datos(self):
        filas, documentos = [fila(7, "ANA NUÑEZ", 123)], {7: documento(CARGO)}
        datos, _, _ = self.leer(filas, documentos)
        self.assertEqual(self.leer(filas, documentos, datos)[2], [])
        self.assertEqual(self.leer(filas, documentos, datos, completa=True)[2], [7])
        with self.assertRaises(RuntimeError):
            self.leer([], {}, datos)

    def test_sin_confirmar_o_de_antes(self):
        self.assertIsNone(d.leer_declaracion(documento(CARGO, descEstado="PENDIENTE")))
        self.assertIsNone(d.leer_declaracion(documento(CARGO, fechaConfirmacion="2022-07-12 12:00:00")))

    def test_la_revisada_a_mano_se_marca(self):
        with mock.patch.object(d, "A_MANO", {1: {7}}):
            datos, _, _ = self.leer([fila(7, "ANA BELEN NUÑEZ BENITEZ", 123), fila(8, "ANA BELEN NUÑEZ BENITEZ", 123)], {7: documento(OTRO_CARGO), 8: documento(OTRO_CARGO)})
        self.assertEqual(datos["legisladores"], {"1": [{"id": 7, "fecha": "2023-07-11", "motivo": "asuncion", "aMano": True}]})

    def test_cuenta_la_fecha_de_presentacion_y_no_la_de_inicio(self):
        datos, _, _ = self.leer([fila(7, "ANA NUÑEZ", 123, fecha="2018-08-07 14:30:50")], {7: documento(CARGO)})
        self.assertEqual(datos["legisladores"]["1"][0]["fecha"], "2023-07-11")

    def test_el_portal_no_responde(self):
        with mock.patch.object(d.urllib.request, "urlopen", side_effect=OSError("https://portal/?filtros=ANA")), mock.patch.object(d.time, "sleep"):
            with self.assertRaises(RuntimeError) as e:
                d.buscar("ANA")
        self.assertNotIn("ANA", str(e.exception))


class Datos(unittest.TestCase):
    def test_lo_guardado(self):
        datos = json.loads(d.SALIDA.read_text(encoding="utf-8"))
        conocidos = {str(p["idLegislador"]) for p in json.loads((d.DATOS / "legisladores.json").read_text(encoding="utf-8"))}
        self.assertEqual(set(datos), {"leido", "legisladores"})
        self.assertLessEqual(set(datos["legisladores"]), conocidos)
        ids = [x["id"] for lista in datos["legisladores"].values() for x in lista]
        self.assertEqual(len(ids), len(set(ids)))
        for lista in datos["legisladores"].values():
            for x in lista:
                self.assertEqual(set(x) - {"id", "fecha", "motivo"}, {"aMano"} if x.get("aMano") else {"cargo", "institucion"})
                self.assertIn(x["motivo"], d.MOTIVOS.values())
                self.assertTrue(d.DESDE <= x["fecha"] <= datos["leido"], x)
                self.assertFalse(re.search(r"\d{5}", x.get("cargo", "") + x.get("institucion", "")), x)


if __name__ == "__main__":
    unittest.main()
