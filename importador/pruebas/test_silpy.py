"""Pruebas de las votaciones de SILpy que la API todavía no publica (#145), sin conexión."""

import copy
import unittest
from pathlib import Path

from importador.silpy import ErrorSILpy, armar_votacion, leer_detalle, leer_listado, votaciones_faltantes

PAGINAS = Path(__file__).parent / "silpy"
PERIODO = {"idPeriodoParlamentario": 100267, "periodoParlamentario": "2026-2027", "periodoLegislativo": "2023-2028",
           "fechaInicio": "01/07/2026", "fechaTermino": "30/06/2027"}


def pagina(nombre):
    return (PAGINAS / nombre).read_text(encoding="utf-8")


class SILpySimulado:
    """Responde con las páginas guardadas y anota cada pedido. Lo que no tiene, falla."""

    def __init__(self, paginas):
        self.paginas, self.pedidos = paginas, []

    def __call__(self, ruta):
        self.pedidos.append(ruta)
        if ruta not in self.paginas:
            raise ErrorSILpy(f"No se pudo obtener {ruta}")
        return self.paginas[ruta]


def silpy_simulado():
    return SILpySimulado({"votaciones/S/100267": pagina("listado-S-100267.html"),
                          "votaciones/D/100267": "<html><body></body></html>",
                          "votacion/109595": pagina("votacion-109595.html")})


class Lector(unittest.TestCase):
    def test_listado(self):
        filas = {f["idVotacion"]: f for f in leer_listado(pagina("listado-S-100267.html"))}
        self.assertEqual(sorted(filas), [109588, 109595])
        f = filas[109595]
        self.assertEqual((f["fecha"], f["resultado"], f["tipoProyecto"]), ("16/12/2026", "APROBADO", "PROYECTO DE LEY"))
        self.assertEqual((f["idProyecto"], f["expedienteCamara"], f["camara"]), (162221, "D-2697220", "CAMARA DE SENADORES"))
        self.assertEqual((f["idSesion"], f["tipoSesion"], f["numeroSesion"]), (113042, "ORDINARIA", "211"))
        self.assertEqual((f["etapa"], f["subEtapa"]), ("Segundo trámite constitucional", "Discusión Plenario"))
        self.assertEqual(f["descripcion"], "La Presidencia somete a votación electrónica el Proyecto de Ley en general.")
        self.assertTrue(f["detalleResultado"].startswith("Sancionado."))

    def test_detalle(self):
        detalle = leer_detalle(pagina("votacion-109595.html"))
        self.assertEqual(detalle["totales"], {"SI": 35, "NO": 0, "ABSTENCIÓN/BLANCO": 0, "AUSENTE": 10, "NO VOTA": 0})
        self.assertEqual(len(detalle["votos"]), 45)
        self.assertEqual(detalle["votos"][0], (101378, "SI"))


class Armado(unittest.TestCase):
    def setUp(self):
        self.fila = next(f for f in leer_listado(pagina("listado-S-100267.html")) if f["idVotacion"] == 109595)
        self.detalle = leer_detalle(pagina("votacion-109595.html"))

    def test_formato_de_la_api(self):
        v = armar_votacion(self.fila, self.detalle, PERIODO)
        self.assertEqual((v["totalSI"], v["totalAusente"], v["_propio"]["fuente"]), (35, 10, "SILpy"))
        self.assertEqual(v["tramitacion"]["idSesion"]["periodoParlamentarioDTO"]["idPeriodoParlamentario"], 100267)
        self.assertIsNone(v["tramitacion"]["idTramitacion"])
        self.assertEqual(v["votaciones"][0]["legislador"], {"idLegislador": 101378})
        self.assertEqual(v["votaciones"][0]["idSentidoVotacion"], 272)
        self.assertEqual(v["proyecto"]["appURL"], "https://silpy.congreso.gov.py/expediente/162221")

    def test_proyecto_de_la_api_tiene_prioridad(self):
        proyecto = {"idProyecto": 162221, "iniciativa": "PARLAMENTARIA", "autores": [{"idLegislador": 1}], "ministerios": []}
        v = armar_votacion(self.fila, self.detalle, PERIODO, proyecto)
        # Solo los campos que lleva una votación de la API, sin autores ni ministerios.
        self.assertEqual(v["proyecto"], {"idProyecto": 162221, "iniciativa": "PARLAMENTARIA"})

    def test_votos_que_no_suman_los_totales_no_se_usan(self):
        detalle = copy.deepcopy(self.detalle)
        detalle["votos"].pop()
        self.assertIsNone(armar_votacion(self.fila, detalle, PERIODO))
        detalle = copy.deepcopy(self.detalle)
        detalle["votos"][0] = (101378, None)
        self.assertIsNone(armar_votacion(self.fila, detalle, PERIODO))


class Faltantes(unittest.TestCase):
    def test_solo_pide_lo_que_falta(self):
        pedir = silpy_simulado()
        votaciones, avisos = votaciones_faltantes({109588}, {}, PERIODO, pedir, salida_texto=lambda *_: None)
        self.assertEqual(list(votaciones), [109595])
        self.assertEqual(pedir.pedidos, ["votaciones/S/100267", "votacion/109595", "votaciones/D/100267"])
        self.assertTrue(any("vino vacío" in a for a in avisos))

    def test_no_vuelve_a_pedir_las_guardadas_y_descarta_las_de_la_api(self):
        pedir = silpy_simulado()
        guardada, _ = votaciones_faltantes({109588}, {}, PERIODO, pedir, salida_texto=lambda *_: None)
        pedir = silpy_simulado()
        votaciones, _ = votaciones_faltantes({109588}, guardada, PERIODO, pedir, salida_texto=lambda *_: None)
        self.assertEqual(list(votaciones), [109595])
        self.assertNotIn("votacion/109595", pedir.pedidos)
        votaciones, _ = votaciones_faltantes({109588, 109595}, guardada, PERIODO, pedir, salida_texto=lambda *_: None)
        self.assertEqual(votaciones, {})

    def test_si_silpy_falla_se_conservan_las_guardadas(self):
        guardada, _ = votaciones_faltantes({109588}, {}, PERIODO, silpy_simulado(), salida_texto=lambda *_: None)
        votaciones, avisos = votaciones_faltantes({109588}, guardada, PERIODO, SILpySimulado({}),
                                                  salida_texto=lambda *_: None)
        self.assertEqual(list(votaciones), [109595])
        self.assertEqual(len(avisos), 2)


if __name__ == "__main__":
    unittest.main()
