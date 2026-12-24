import json
import unittest

from laboratorio import videos as v

ACTAS = """<a target="new" href="https://silpy.congreso.gov.py/sesion/9" title="ORDINARIA 211" class="x">1. ORDINARIA 211</a>
<span>Fecha: 16/12/2026 Hora: 09:00-00:00</span> <a href="https://silpy.congreso.gov.py/sesion/9/tab/2">Acta</a>
<a target="new" href="https://silpy.congreso.gov.py/sesion/8" title="EXTRAORDINARIA 210" class="x">2.</a>
<span>Fecha: 09/12/2026 Hora: 17:58-18:17</span>"""


class Titulos(unittest.TestCase):
    def test_formato(self):
        casos = {
            "2026 12 16 SO211": ("2026-12-16", "ORDINARIA", 211),
            "2026 11 26 SE205 PGN": ("2026-11-26", "EXTRAORDINARIA", 205),
            "2023-07-06 so 02": ("2023-07-06", "ORDINARIA", 2),
            "2025 09 10  SO(130)": ("2025-09-10", "ORDINARIA", 130),
            "2026 11 05 SC RENUNCIA": None,
            "2026 11 06 JURAMENTO": None,
            "Sesión del 16/12/2026": None,
            "2026 11 06 SOLEMNE 3": None,
        }
        for titulo, esperado in casos.items():
            self.assertEqual(v.leer_titulo(titulo), esperado, titulo)


class Sesiones(unittest.TestCase):
    def test_actas(self):
        s = v.leer_actas(ACTAS)
        self.assertEqual(s[211], {"numero": 211, "fecha": "2026-12-16", "tipo": "ORDINARIA", "inicio": "09:00", "fin": None, "url": "https://silpy.congreso.gov.py/sesion/9"})
        self.assertEqual((s[210]["tipo"], s[210]["fin"]), ("EXTRAORDINARIA", "18:17"))

    def test_fuentes_que_no_coinciden_detienen(self):
        s = v.leer_actas(ACTAS)
        self.assertEqual(v.reunir(s, {}), s)
        with self.assertRaises(ValueError):
            v.reunir(s, {211: {**s[211], "tipo": "EXTRAORDINARIA"}})


class Unir(unittest.TestCase):
    def test_solo_si_coincide_todo(self):
        videos = [("b", "2026 12 16 SO211 parte 2"), ("a", "2026 12 16 SO211"), ("c", "2026 12 09 SO210"), ("d", "2026 12 10 SE210"),
                  ("e", "2026 12 09 SE300"), ("f", "2026 11 06 JURAMENTO"), ("g", "2020 01 01 SO5")]
        unidas, sueltos = v.unir(videos, v.leer_actas(ACTAS))
        self.assertEqual([(s["numero"], s["videos"]) for s in unidas], [(211, ["a", "b"])])
        self.assertEqual({x["id"]: x["motivo"] for x in sueltos}, {"c": "no coincide", "d": "no coincide", "e": "sin sesión", "f": "formato"})


    def test_las_tramitaciones_confirman_fecha_y_numero(self):
        t = lambda fecha, n, camara="CAMARA DE SENADORES": {"tramitacion": {"camaraTramite": camara, "numeroSesion": n, "_propio": {"fechaTramite": fecha}}}
        tramitadas = v.confirmadas([t("2025-04-02", "101"), t("2025-04-09", "102", "CAMARA DE DIPUTADOS"), t("2025-04-02", "")])
        unidas, sueltos = v.unir([("a", "2025 04 02 SO101"), ("b", "2025 04 09 SO102"), ("c", "2025 04 03 SO101")], v.leer_actas(ACTAS), tramitadas)
        self.assertEqual([(s["numero"], s["tipoDelTitulo"], s["videos"]) for s in unidas], [(101, True, ["a"])])
        self.assertEqual([(x["id"], x["motivo"]) for x in sueltos], [("b", "sin sesión"), ("c", "no coincide")])


class Archivo(unittest.TestCase):
    def test_sin_repetidos(self):
        d = json.loads(v.SALIDA.read_text("utf-8"))
        ids = [i for s in d["sesiones"] for i in s["videos"]] + [x["id"] for x in d["sinUnir"]]
        self.assertEqual(len(ids), len(set(ids)))
        for i in ids:
            self.assertRegex(i, r"^[\w-]{11}$")


if __name__ == "__main__":
    unittest.main()
