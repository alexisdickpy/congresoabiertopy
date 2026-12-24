"""Sesiones de Diputados y su control de quórum (#185), con páginas simuladas como las que exporta Word."""

import unittest
from datetime import date

from importador import diputados
from importador.diputados import LEVANTADA, LISTADOS, NINGUNA, SIN_QUORUM_AL_INICIO, direccion, leer_listado, leer_sesion

INICIO, FIN, HOY = date(2023, 7, 1), date(2028, 6, 30), date(2026, 12, 24)
CONTROL = "<p>Control de quorum</p> <p>Control de\nquorum</p>"


def pagina(cronologia, titulo="Sesión Ordinaria, 15 de diciembre de 2026", fin="16:43"):
    return (f"<html><head><style>p {{ color: red }}</style></head><!-- Formato abierto --><p>{titulo}</p>"
            f"<p>Presidente&nbsp;:</p><p>Formato PDF</p><p>Formato abierto</p>{cronologia}"
            f"<p>Hora de finalización: {fin} hs.</p></html>").encode("windows-1252")


def inicio(control, resto=""):
    return (f"<td>10:48</td><td>Inicio de la sesión y consideración del acta de la sesión anterior</td>"
            f"{CONTROL}<td>{control}</td>{CONTROL}{resto}")


def leer(cronologia, **kw):
    return leer_sesion("261215SO", date(2026, 12, 15), "ORDINARIA", pagina(cronologia, **kw))


def listado(*codigos):
    return "".join(f'<a href="https://diario-sesiones.diputados.gov.py/{c}/index.htm">x</a>' for c in codigos).encode()


class PaginaDeUnaSesion(unittest.TestCase):
    def test_sin_quorum_al_inicio(self):
        for texto, oficial in (
                ("No registra el quorum requerido. Se convoca a sesión extraordinaria.", None),
                ("No se reúne el quórum requerido. Se convoca sesión extraordinaria", None),
                ("No se registra el quorum requerido Se levanta la sesión", None),
                ("No se registra el quórum requerido Art. 38 del Reglamento Interno. Se levanta la sesión.", None)):
            r, aviso = leer(inicio(texto), fin="10:50")
            self.assertEqual(r["_propio"]["estado"], SIN_QUORUM_AL_INICIO, texto)
            self.assertEqual(r["controlInicial"], (oficial or texto).rstrip(".") + ".")
            self.assertIsNone(r["cierre"])
            self.assertIsNone(aviso)

    def test_levantada_despues(self):
        r, aviso = leer(inicio("Se reúne el quorum requerido.", "<p>Asuntos entrados</p><p>No registra el quorum "
                               "requerido.</p><p>Se levanta la sesión.</p>"))
        self.assertEqual(r, {
            "idSesion": "261215SO", "url": direccion("261215SO"),
            "titulo": "Sesión Ordinaria, 15 de diciembre de 2026", "horaInicio": "10:48", "horaFin": "16:43",
            "controlInicial": "Se reúne el quorum requerido.",
            "cierre": "No registra el quorum requerido. Se levanta la sesión.",
            "_propio": {"fecha": "2026-12-15", "tipo": "ORDINARIA", "estado": LEVANTADA, "fuente": diputados.FUENTE}})
        self.assertIsNone(aviso)

    def test_rotulo_en_el_medio(self):
        r, _ = leer(inicio("Se reúne el quorum requerido.", "<p>No registra el quorum requerido</p><p>A consideración</p>"
                           "<p>A consideración</p><p>Se levanta la sesión</p>"))
        self.assertEqual((r["_propio"]["estado"], r["cierre"]),
                         (LEVANTADA, "No registra el quorum requerido Se levanta la sesión."))

    def test_un_control_sin_quorum_a_mitad_de_sesion_no_es_un_cierre(self):
        r, aviso = leer(inicio("Se registra el quorum requerido.", "<p>No reúne el quorum requerido</p>"
                               "<p>Votación</p><p>Aprobado.</p>"))
        self.assertEqual((r["_propio"]["estado"], r["cierre"], aviso), (NINGUNA, None, None))

    def test_sin_control_publicado(self):
        r, _ = leer("<p>09:31</p><p>Inicio de la sesión</p><p>Asuntos entrados</p>")
        self.assertEqual((r["_propio"]["estado"], r["controlInicial"]), (NINGUNA, None))

    def test_un_cierre_que_no_se_reconoce_se_avisa(self):
        r, aviso = leer(inicio("Se reúne el quorum requerido.", "<p>Por falta de energía se levanta la sesión.</p>"))
        self.assertEqual(r["_propio"]["estado"], NINGUNA)
        self.assertIn("261215SO", aviso)

    def test_pagina_con_otro_formato(self):
        with self.assertRaises(diputados.ErrorDiputados):
            leer_sesion("261215SO", date(2026, 12, 15), "ORDINARIA", b"<html>otra cosa</html>")


class Listados(unittest.TestCase):
    def test_solo_ordinarias_y_extraordinarias(self):
        self.assertEqual(leer_listado(listado("261202SE2", "261215SO", "260303SP", "250304-SP")), ({
            "261202SE2": (date(2026, 12, 2), "EXTRAORDINARIA"), "261215SO": (date(2026, 12, 15), "ORDINARIA")}, []))

    def test_codigos_con_guion(self):
        self.assertEqual(leer_listado(listado("250122-SE", "250819SE-2", "250513-SO")), ({
            "250122-SE": (date(2025, 1, 22), "EXTRAORDINARIA"), "250819SE-2": (date(2025, 8, 19), "EXTRAORDINARIA"),
            "250513-SO": (date(2025, 5, 13), "ORDINARIA")}, []))

    def test_un_codigo_que_no_se_reconoce_se_avisa(self):
        registros, avisos, _ = self.correr({LISTADOS[0]: listado("2027_01_05_SO"), LISTADOS[1]: b""})
        self.assertEqual((registros, len(avisos)), ([], 1))
        self.assertIn("2027_01_05_SO", avisos[0])

    def correr(self, paginas, guardadas=()):
        pedidos = []

        def pedir(url):
            pedidos.append(url)
            if url not in paginas:
                raise diputados.ErrorDiputados(f"No se pudo obtener {url}")
            return paginas[url]
        registros, avisos = diputados.sesiones(list(guardadas), INICIO, FIN, HOY, pedir, lambda _: None)
        return registros, avisos, pedidos

    def test_pide_las_nuevas_y_relee_las_recientes(self):
        cuerpo = pagina(inicio("Se reúne el quorum requerido."))
        paginas = {LISTADOS[0]: listado("261215SO", "260804SO"), LISTADOS[1]: listado("250520SO", "230501SO"),
                   **{direccion(c): cuerpo for c in ("261215SO", "260804SO", "250520SO")}}
        registros, avisos, _ = self.correr(paginas)
        self.assertEqual([r["idSesion"] for r in registros], ["250520SO", "260804SO", "261215SO"])
        self.assertEqual(avisos, [])
        otra_vez, _, pedidos = self.correr(paginas, registros)
        self.assertEqual(otra_vez, registros)
        self.assertEqual(pedidos, [*LISTADOS, direccion("261215SO")])

    def test_si_la_fuente_falla_quedan_las_guardadas(self):
        guardadas, _, _ = self.correr({LISTADOS[0]: listado("261215SO"), LISTADOS[1]: b"",
                                       direccion("261215SO"): pagina(inicio("Se reúne el quorum requerido."))})
        registros, avisos, _ = self.correr({}, guardadas)
        self.assertEqual(registros, guardadas)
        self.assertEqual(len(avisos), 2)
        registros, avisos, _ = self.correr({LISTADOS[0]: b"<html></html>", LISTADOS[1]: b""}, guardadas)
        self.assertEqual((registros, len(avisos)), (guardadas, 1))


if __name__ == "__main__":
    unittest.main()
