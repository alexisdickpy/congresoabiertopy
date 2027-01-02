import unittest

from laboratorio import asistencia as a
from laboratorio.votaciones import Personas

REGISTRO = """                 REGISTRO PRELIMINAR DE ASISTENCIA
SESION ORDINARIA - 29 DE SETIEMBRE DE 2026
Fin Registro: 29/9/2026 09:35:33
Presentades (3)
Ana Pérez              Luis Sosa      Jorge Ávalos M.
Ausentes (1)
Carmen Giménez de        Ovando
29/9/2026 09:36:17                              Page  1  of  1
"""
CASILLAS = """         Hora de  inicio: 11:56                                   Presentes    3     Diputados
         SESION EXTRAORDINARIA: 2 de setiembre de 2025            Ausentes     1     Diputados
N    Diputado Nacional     Bancada   Presentes   Ausentes   N    Diputado Nacional     Bancada   Presentes   Ausentes
1    Ana Pérez             ANR           1                  3    Jorge Ávalos          PLRA                      1
2    Luis Sosa             IND           1                  4    Carmen Giménez        ANR           1
                                                                 TOTALES                             3   0  0    1
"""


def persona(id_, nombres, apellidos):
    return {"idLegislador": id_, "nombres": nombres, "apellidos": apellidos, "camaraParlamentario": "CAMARA DE DIPUTADOS"}


GENTE = Personas([persona(1, "Ana", "Pérez"), persona(2, "Luis", "Sosa"), persona(3, "Jorge", "Ávalos Mariño"), persona(4, "Carmen", "Giménez de Ovando")])
SESION = {"idSesion": "260929SO", "_propio": {"fecha": "2026-09-29", "tipo": "ORDINARIA"}}


class Leer(unittest.TestCase):
    def test_registro_electronico(self):
        p = a.leer_planilla(REGISTRO)
        self.assertEqual((p["fecha"], p["tipo"], p["declarados"]), ("2026-09-29", "ORDINARIA", {"P": 3, "A": 1}))
        self.assertEqual(p["nombres"], {"P": ["Ana Pérez", "Luis Sosa", "Jorge Ávalos M."], "A": ["Carmen Giménez de Ovando"]})

    def test_casillas(self):
        p = a.leer_planilla(CASILLAS)
        self.assertEqual((p["fecha"], p["tipo"], p["declarados"]), ("2025-09-02", "EXTRAORDINARIA", {"P": 3, "A": 1}))
        self.assertEqual({k: sorted(v) for k, v in p["nombres"].items()}, {"P": ["Ana Pérez", "Carmen Giménez", "Luis Sosa"], "A": ["Jorge Ávalos"]})

    def test_fecha(self):
        self.assertEqual(a.fecha_de("SESION EXTRAORDINARIA - 12 DE AGOSTO DE 026"), "2026-08-12")
        self.assertEqual(a.fecha_de("SESION EXTRAORDINARIA – SEGUNDA\nFin Registro: 2/12/2026 11:54:25"), "2026-12-02")
        self.assertIsNone(a.fecha_de("REGISTRO"))

    def test_enlace(self):
        url = "https://x.gov.py/260929SO/index.htm"
        self.assertEqual(a.enlace_de('<a href="votos\\ASISTENCIA SO.pdf">x</a>', url), "https://x.gov.py/260929SO/votos/ASISTENCIA%20SO.pdf")
        self.assertIsNone(a.enlace_de('<!-- <a href="asistencia.pdf">x</a> --><a href="acta.pdf">x</a>', url))


class Armar(unittest.TestCase):
    def setUp(self):
        self.bancas, a.BANCAS = a.BANCAS, 4

    def tearDown(self):
        a.BANCAS = self.bancas

    def armar(self, texto=REGISTRO, sesion=SESION, votaron=()):
        return a.armar(sesion, a.leer_planilla(texto), GENTE, set(votaron))

    def test_sirve(self):
        self.assertEqual(self.armar(votaron=[1]), ({"P": [1, 2, 3], "A": [4]}, None))

    def test_no_sirve(self):
        self.assertIn("votaron", self.armar(votaron=[4])[1])
        self.assertIn("declara 3", self.armar(REGISTRO.replace("Luis Sosa ", ""))[1])
        self.assertIn("nombres sin un único", self.armar(REGISTRO.replace("Luis Sosa", "Luis Nadie"))[1])
        self.assertIn("dos veces", self.armar(REGISTRO.replace("Luis Sosa", "Ana Pérez"))[1])
        self.assertIn("la planilla dice", self.armar(sesion={**SESION, "_propio": {"fecha": "2026-10-06", "tipo": "ORDINARIA"}})[1])
        self.assertIn("extraordinaria", self.armar(REGISTRO.replace("ORDINARIA", "EXTRAORDINARIA"))[1])


if __name__ == "__main__":
    unittest.main()
