import json
import unittest

from laboratorio import audios as a
from laboratorio.votaciones import Personas

URL = "https://x.gov.py/261215SO/index.htm"
PAGINA = """<table>
<tr><td>10:48</td><td><a href="audio/261215SOAC.mp3">oír</a></td><td>Inicio de la sesión y consideración del acta</td><td>Se reúne el quorum requerido.</td></tr>
<tr><td>10:51</td><td>Oradores</td><td><a href="audio/261215SOLO%2001%20APG.mp3">x</a></td><td>01 – Dip Ana Pérez</td></tr>
<tr><td><a href=audio/261215SOLO%2002%20LS.mp3></a></td><td></td><td>02 – Luis Sosaa</td></tr>
<!-- <tr><td><a href="viejo.mp3">x</a></td><td>03 – Dip Nadie</td></tr> -->
<tr><td>15:46</td><td><a href="audio\\261215SO01.mp3">x</a></td><td>1</td><td>S- 2603616</td><td>Consideración del Proyecto de Ley, “QUE APRUEBA”</td><td>A consideración</td><td>Sancionado.</td></tr>
<tr><td>Sin audio</td></tr>
</table>"""


def persona(id_, nombres, apellidos):
    return {"idLegislador": id_, "nombres": nombres, "apellidos": apellidos, "camaraParlamentario": "CAMARA DE DIPUTADOS"}


GENTE = Personas([persona(1, "Ana María", "Pérez Gómez"), persona(2, "Luis", "Sosa"), persona(3, "Lucas", "Sosa Ruiz"), persona(4, "Miguel Ángel", "Del Puerto")])


class Leer(unittest.TestCase):
    def test_oradores_y_temas(self):
        inicio, ana, luis, ley = a.leer_audios(PAGINA, URL)
        self.assertEqual((inicio["hora"], inicio["asunto"], inicio["resultado"]), ("10:48", "Inicio de la sesión y consideración del acta", "Se reúne el quorum requerido."))
        self.assertEqual((ana["orador"], ana["hora"]), ("Ana Pérez", "10:51"))
        self.assertEqual((luis["orador"], luis["hora"]), ("Luis Sosaa", None))
        self.assertEqual(ana["url"], "https://x.gov.py/261215SO/audio/261215SOLO%2001%20APG.mp3")
        self.assertEqual(ley["url"], "https://x.gov.py/261215SO/audio/261215SO01.mp3")
        self.assertEqual((ley["expediente"], ley["resultado"]), ("S-2603616", "Sancionado."))


class Unir(unittest.TestCase):
    def test_iniciales_contrarias_quedan_dudosas(self):
        self.assertEqual(a.unir("Ana Pérez", "x/261215SOLO%2001%20AP.mp3", GENTE), (1, False))
        self.assertEqual(a.unir("Ana Pérez", "x/261215SOLO%2001%20LS.mp3", GENTE), (None, True))
        self.assertEqual(a.unir("Miguel del Puerto", "x/261215SOLO%2008%20MDP.mp3", GENTE), (4, False))
        self.assertEqual(a.unir("Ana Pérez", "x/261215SOLO%2001%20APe.mp3", GENTE), (1, False))

    def test_errata_solo_si_las_iniciales_lo_confirman(self):
        self.assertEqual(a.unir("Luis Sosaa", "x/261215SOLO%2002%20LS.mp3", GENTE), (2, False))
        self.assertEqual(a.unir("Luis Sosaa", "x/261215SOLO%2002%20AP.mp3", GENTE), (None, False))
        self.assertEqual(a.unir("Luis Sosaa", "x/261215SOLO2.mp3", GENTE), (None, False))
        self.assertEqual(a.unir("Luis", "x/261215SOLO%2002%20LS.mp3", GENTE), (None, False))


class Codigo(unittest.TestCase):
    def test_sesion_y_diario(self):
        casos = {
            "261202SE2": ("SE", 2), "250819SE-2": ("SE", 2), "250422-SO": ("SO", 1), "261215SO": ("SO", 1),
            "SE2-02-12-2026.pdf": ("SE", 2), "SE1-07-07-2026.pdf": ("SE", 1), "SO-9-08-2023.pdf": ("SO", 1),
            "SO.22.04.25. Editado.pdf": ("SO", 1), "SO_01_04_2025.pdf": ("SO", 1), "SE-PGN2026-02-12-2025.pdf": ("SE", 1), "x.pdf": None,
        }
        for nombre, codigo in casos.items():
            self.assertEqual(a.codigo_de(nombre), codigo, nombre)


class Duracion(unittest.TestCase):
    CUADRO = bytes([0xFF, 0xFB, 0x90, 0xC4])  # 128 kbps, 44.100 Hz

    def test_por_cuadros_declarados(self):
        cabeza = self.CUADRO + bytes(17) + b"Xing" + (1).to_bytes(4, "big") + (2297).to_bytes(4, "big")
        self.assertEqual(a.duracion(b"ID3\x03\x00\x00\x00\x00\x00\x05" + bytes(5) + cabeza + bytes(50), 10**9), 60)

    def test_por_tasa(self):
        self.assertEqual(a.duracion(self.CUADRO + bytes(400), 16000 * 90), 90)
        self.assertIsNone(a.duracion(b"<html>", 6))


class Archivo(unittest.TestCase):
    def test_todos_los_audios_son_oficiales_y_distintos(self):
        sesiones = json.loads(a.SALIDA.read_text("utf-8"))["sesiones"]
        urls = [x["url"] for s in sesiones for x in s["audios"]]
        self.assertEqual(len(urls), len(set(urls)))
        for s in sesiones:
            for x in s["audios"]:
                self.assertTrue(x["url"].startswith("https://diario-sesiones.diputados.gov.py/"), x["url"])
                self.assertNotEqual("orador" in x, "asunto" in x)


if __name__ == "__main__":
    unittest.main()
