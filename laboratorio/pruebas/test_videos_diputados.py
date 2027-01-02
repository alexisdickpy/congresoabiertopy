import json
import unittest
from datetime import datetime

from laboratorio import videos_diputados as v


def hora(texto):
    return datetime.fromisoformat(f"2026-05-05T{texto}")


def emision(id_, inicio, fin, duracion=None):
    a, b = hora(inicio), hora(fin)
    return {"id": id_, "inicio": a, "fin": b, "duracion": int((b - a).total_seconds()) if duracion is None else duracion}


def sesion(inicio, fin):
    return {"fecha": "2026-05-05", "inicio": inicio, "fin": fin}


class Horas(unittest.TestCase):
    def test_en_palabras(self):
        casos = {
            "-SON LAS NUEVE HORAS Y VEINTIDÓS MINUTOS -": ["09:22"], "SIENDO LAS DOCE HORAS Y VEINTISEIS MINUTOS. –": ["12:26"],
            "-SON LAS DIEZ HORAS- SEÑOR": ["10:00"], "SON TRECE HORAS Y CUARENTA Y UN MINUTOS": ["13:41"],
            "SON LAS NUEVE HORAS Y VIENTI CUATRO MINUTOS": ["09:24"], "SON LAS DIEZ Y SEIS HORAS Y SEIS MINUTOS": ["16:06"],
            "SON LAS QUINCE Y TREINTA Y NUEVE MINUTOS": ["15:39"], "SON LAS ONCE HORAS Y MINUTOS-": [], "SON LAS HORAS Y MINUTOS": [],
        }
        for texto, esperado in casos.items():
            self.assertEqual(v.horas_en(texto), esperado, texto)

    def test_de_utc_a_paraguay(self):
        for utc, local in {"2026-07-01T13:00:00Z": 10, "2024-07-01T13:00:00Z": 9, "2023-12-01T13:00:00Z": 10, "2024-10-08T13:00:00Z": 10}.items():
            self.assertEqual(v.en_paraguay(utc).hour, local, utc)

    def test_duracion(self):
        self.assertEqual([v.segundos(x) for x in ("PT4H12M3S", "PT58S", "P1DT1M", None)], [15123, 58, 86460, 0])


class Unir(unittest.TestCase):
    def ids(self, s, *emisiones):
        return [x["id"] for x in v.unir([s], list(emisiones))[0]["videos"]]

    def test_por_horario(self):
        manana, tarde = emision("m", "09:30", "12:00"), emision("t", "12:05", "14:00")
        self.assertEqual(self.ids(sesion("09:40", "14:00"), manana, tarde), ["m", "t"])
        self.assertEqual(self.ids(sesion("09:40", "12:08"), manana, tarde), ["m"])
        # Una sesión que no arrancó por falta de quórum no se lleva la transmisión siguiente.
        self.assertEqual(self.ids(sesion("09:20", "09:24"), manana), [])
        self.assertEqual(self.ids(sesion("09:28", "09:32"), manana), ["m"])

    def test_sin_hora_de_cierre_o_de_apertura(self):
        manana, tarde = emision("m", "09:30", "12:00"), emision("t", "12:05", "14:00")
        self.assertEqual(self.ids(sesion("09:40", None), manana, tarde), ["m"])
        self.assertEqual(self.ids(sesion(None, "12:00"), manana), [])

    def test_donde_empieza(self):
        desde = lambda e: v.unir([sesion("09:40", "12:00")], [e])[0]["videos"][0]["desde"]
        self.assertEqual(desde(emision("a", "09:30", "12:00")), 600)
        self.assertIsNone(desde(emision("a", "09:45", "12:00")))
        self.assertIsNone(desde(emision("a", "09:30", "12:00", 3600)))  # video recortado: no se sabe

    def test_titulos_genericos(self):
        for t in ("TV CÁMARA", "Emisión en directo de TV Cámara Paraguay", "TV Camara Paraguay EN DIRECTO"):
            self.assertTrue(v.GENERICO.match(t), t)
        self.assertFalse(v.GENERICO.match("COMISIÓN DE ENTES BINACIONALES HIDROELÉCTRICOS"))


class Datos(unittest.TestCase):
    def test_lo_guardado(self):
        d = json.loads(v.SALIDA.read_text("utf-8"))
        con = [s for s in d["sesiones"] if s["videos"]]
        self.assertGreater(len(con), 0.8 * len(d["sesiones"]))
        self.assertEqual([s["fecha"] for s in d["sesiones"]], sorted(s["fecha"] for s in d["sesiones"]))
        for s in con:
            self.assertTrue(s["inicio"] and s["fecha"] >= v.DESDE and len({x["id"] for x in s["videos"]}) == len(s["videos"]))


if __name__ == "__main__":
    unittest.main()
