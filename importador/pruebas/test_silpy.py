"""Pruebas de las votaciones (#145) y leyes (#152) de SILpy que la API todavía no publica, sin conexión."""

import copy
import unittest
from datetime import date
from pathlib import Path

from importador.silpy import (PARTICIONES_MAXIMAS, RUTA_LEYES, ErrorSILpy, armar_ley, armar_votacion, con_memoria, formulario_leyes,
                              leer_detalle, leer_leyes, leer_listado, leyes_faltantes, votaciones_faltantes)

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


# --- Leyes (#152) --------------------------------------------------------------------------------------------------

INICIO, FIN, HOY = date(2023, 7, 1), date(2028, 6, 30), date(2026, 12, 21)
RUTA_BUSQUEDA = "leyes;jsessionid=0123456789abcdef"


class BuscadorSimulado:
    """Buscador de leyes de SILpy con las páginas guardadas. Anota cada pedido; lo que no tiene, falla."""

    def __init__(self, resultado=None, falla=False):
        self.resultado = resultado or pagina("leyes-01-12-2026-21-12-2026.html")
        self.falla, self.pedidos = falla, []

    def __call__(self, ruta, datos=None):
        self.pedidos.append((ruta, datos))
        if self.falla:
            raise ErrorSILpy(f"No se pudo obtener {ruta}")
        if ruta == RUTA_LEYES and datos is None:
            return pagina("leyes-formulario.html")
        if ruta == RUTA_BUSQUEDA and datos:
            return self.resultado
        raise ErrorSILpy(f"No se pudo obtener {ruta}")


def sin_texto(*_):
    pass


class LectorLeyes(unittest.TestCase):
    def test_formulario(self):
        ruta, campos = formulario_leyes(pagina("leyes-formulario.html"))
        self.assertEqual(ruta, RUTA_BUSQUEDA)
        self.assertEqual(campos["formMain:j_idt79"], "A")
        self.assertIn("jakarta.faces.ViewState", campos)
        with self.assertRaises(ErrorSILpy):
            formulario_leyes("<html></html>")

    def test_resultado(self):
        total, leyes = leer_leyes(pagina("leyes-01-12-2026-21-12-2026.html"))
        self.assertEqual(total, 5)
        self.assertEqual([l["numeroLey"] for l in leyes], ["7751", "7751", "7751", "7754", "7756", "7755", "7757"])
        ley = leyes[1]
        self.assertEqual((ley["idLey"], ley["idProyecto"], ley["expedienteCamara"]), (146924, 161391, "S-2604361"))
        self.assertEqual((ley["fechaSancion"], ley["fechaPromulgacion"], ley["fechaPublicacion"]),
                         ("02/12/2026", "03/12/2026", "04/12/2026"))
        self.assertEqual((ley["origenProyecto"], ley["tipoProyecto"]), ("CAMARA DE SENADORES", "PROYECTO DE LEY"))
        self.assertTrue(ley["acapite"].startswith("MENSAJE DEL PODER EJECUTIVO N.° 441"))
        with self.assertRaises(ErrorSILpy):
            leer_leyes("<html></html>")

    def test_formato_de_la_api(self):
        _, leyes = leer_leyes(pagina("leyes-01-12-2026-21-12-2026.html"))
        ley = armar_ley(leyes[1])
        self.assertEqual((ley["idLey"], ley["numeroLey"], ley["_propio"]), (146924, "7751", {"fuente": "SILpy"}))
        self.assertEqual(ley["appURL"], "https://silpy.congreso.gov.py/ley/146924")
        self.assertEqual(ley["proyecto"]["appURL"], "https://silpy.congreso.gov.py/expediente/161391")
        # El proyecto de la API tiene prioridad, con los mismos campos que en las leyes de la API.
        ley = armar_ley(leyes[1], {"idProyecto": 161391, "iniciativa": "PODER EJECUTIVO", "autores": []})
        self.assertEqual(ley["proyecto"], {"idProyecto": 161391, "iniciativa": "PODER EJECUTIVO"})


class LeyesFaltantes(unittest.TestCase):
    def test_dos_pedidos_y_solo_las_que_faltan(self):
        pedir = BuscadorSimulado()
        leyes, avisos = leyes_faltantes({146923}, {}, INICIO, FIN, HOY, pedir, salida_texto=sin_texto)
        self.assertEqual(list(leyes), [146924, 146925, 146943, 146944, 146945, 146953])
        self.assertEqual(avisos, [])
        self.assertEqual([r for r, _ in pedir.pedidos], [RUTA_LEYES, RUTA_BUSQUEDA])
        datos = pedir.pedidos[1][1]
        self.assertEqual((datos["formMain:fechaDesde_input"], datos["formMain:fechaHasta_input"]), ("23/08/2026", "21/12/2026"))

    def test_solo_las_sancionadas_en_el_periodo(self):
        leyes, _ = leyes_faltantes(set(), {}, INICIO, date(2026, 12, 10), HOY, BuscadorSimulado(), salida_texto=sin_texto)
        self.assertEqual(list(leyes), [146923, 146924, 146925])

    def test_proyecto_de_la_api(self):
        proyectos = {161391: {"idProyecto": 161391, "acapite": "Mensaje", "iniciativa": "PODER EJECUTIVO"}}
        leyes, _ = leyes_faltantes(set(), {}, INICIO, FIN, HOY, BuscadorSimulado(), proyectos.get, sin_texto)
        self.assertEqual(leyes[146924]["proyecto"]["acapite"], "Mensaje")
        self.assertEqual(leyes[146923]["proyecto"]["expedienteCamara"], "S-2604301")

    def test_descarta_las_que_publica_la_api_y_conserva_las_guardadas(self):
        guardadas, _ = leyes_faltantes(set(), {}, INICIO, FIN, HOY, BuscadorSimulado(), salida_texto=sin_texto)
        vieja = {**guardadas[146953], "idLey": 1}
        leyes, _ = leyes_faltantes({146953}, {**guardadas, 1: vieja}, INICIO, FIN, HOY, BuscadorSimulado(),
                                   salida_texto=sin_texto)
        self.assertNotIn(146953, leyes)
        self.assertIn(1, leyes)  # ya no aparece en la búsqueda, pero la API todavía no la publica

    def test_si_silpy_falla_se_conservan_las_guardadas(self):
        guardadas, _ = leyes_faltantes(set(), {}, INICIO, FIN, HOY, BuscadorSimulado(), salida_texto=sin_texto)
        leyes, avisos = leyes_faltantes(set(), guardadas, INICIO, FIN, HOY, BuscadorSimulado(falla=True),
                                        salida_texto=sin_texto)
        self.assertEqual(leyes, guardadas)
        self.assertEqual(len(avisos), 1)

    def test_parte_el_rango_si_hay_mas_resultados_de_los_que_muestra(self):
        recortado = pagina("leyes-01-12-2026-21-12-2026.html").replace("5 ley/es recuperada", "150 ley/es recuperada")
        pedir = BuscadorSimulado(recortado)
        leyes, avisos = leyes_faltantes(set(), {}, INICIO, FIN, HOY, pedir, salida_texto=sin_texto)
        self.assertEqual(leyes, {})
        self.assertTrue(avisos[0].startswith("SILpy: La búsqueda de leyes"))
        self.assertEqual(len(pedir.pedidos), 2 * (1 + PARTICIONES_MAXIMAS))  # se detiene en la primera que no alcanza

    def test_con_memoria_pide_una_sola_vez(self):
        pedir = BuscadorSimulado()
        una_vez = con_memoria(pedir)
        for _ in range(2):
            leyes_faltantes(set(), {}, INICIO, FIN, HOY, una_vez, salida_texto=sin_texto)
        self.assertEqual(len(pedir.pedidos), 2)


if __name__ == "__main__":
    unittest.main()
