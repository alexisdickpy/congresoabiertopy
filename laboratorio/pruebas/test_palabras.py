import json
import tempfile
import unittest
from pathlib import Path

from laboratorio import debates
from laboratorio import palabras as p

DIARIO = """HONORABLE CÁMARA DE DIPUTADOS
-SESIÓN ORDINARIA-
13 DE MAYO DEL 2025
SEÑOR PRESIDENTE: Tiene la palabra la Diputada Ana Pérez.
SEÑORA DIPUTADA ANA MARÍA PÉREZ
GÓMEZ: Gracias, señor Presidente. La caja de jubilaciones necesita agua. Agua potable.
1
HONORABLE CÁMARA DE DIPUTADOS
Que se cumpla el “HOMENAJE AL SEÑOR LUIS MORA”. El ministro dijo: agua para todos.
-APROBADO-
SEÑOR DIPUTADO RUIZ DÍAZ: Presidente, falta agua.
SEÑOR MINISTRO DE SALUD JUAN SOSA: Hay agua.
SECRETARIO (Administrativo): Nota sobre agua.
"""


def persona(id_, nombres, apellidos, camara="CAMARA DE DIPUTADOS"):
    return {"idLegislador": id_, "nombres": nombres, "apellidos": apellidos, "camaraParlamentario": camara}


GENTE = p.Personas([
    persona(1, "Ana María", "Pérez Gómez"),
    persona(2, "Graciela", "Aguilera Ruiz Díaz"),
    persona(3, "Raúl", "Benítez"),
    persona(4, "Raúl", "Benítez"),
    persona(5, "Juan", "Sosa", "CAMARA DE SENADORES"),
])


class Separar(unittest.TestCase):
    def test_une_encabezados_partidos_y_quita_los_de_pagina(self):
        partes = [(e, " ".join(t for _, t in paginas)) for e, paginas in debates.intervenciones(DIARIO)]
        self.assertEqual(
            [e for e, _ in partes],
            ["SEÑORA DIPUTADA ANA MARÍA PÉREZ GÓMEZ", "SEÑOR DIPUTADO RUIZ DÍAZ", "SEÑOR MINISTRO DE SALUD JUAN SOSA"],
        )
        self.assertIn("agua para todos", partes[0][1])
        self.assertNotIn("HONORABLE", partes[0][1])
        self.assertNotIn("APROBADO", partes[0][1])

    def test_fecha(self):
        self.assertEqual(p.fecha_de("SESIÓN ORDINARIA 13 DE MAYO DEL 2025"), "2025-05-13")
        self.assertEqual(p.fecha_de("SESION 1 de septiembre de 2026"), "2026-09-01")
        self.assertIsNone(p.fecha_de("sin fecha"))


class Personas(unittest.TestCase):
    def test_nombre_con_apellido(self):
        self.assertEqual(GENTE.buscar("SEÑORA DIPUTADA ANA PEREZ"), 1)

    def test_dos_apellidos(self):
        self.assertEqual(GENTE.buscar("SEÑORA DIPUTADA RUIZ DÍAZ"), 2)

    def test_no_adivina(self):
        self.assertIsNone(GENTE.buscar("DIPUTADA PÉREZ"))
        self.assertIsNone(GENTE.buscar("SEÑOR DIPUTADO RAÚL BENÍTEZ"))
        self.assertIsNone(GENTE.buscar("SEÑOR MINISTRO DE SALUD JUAN SOSA"))


class Contar(unittest.TestCase):
    def test_terminos(self):
        total, cuenta, _ = p.terminos("Gracias, señor Presidente. La caja de jubilaciones. Agua, agua del Paraná")
        self.assertEqual(total, 11)
        self.assertEqual(cuenta["agua"], 2)
        self.assertEqual(cuenta["caja de jubilaciones"], 1)
        self.assertEqual(cuenta["agua del parana"], 1)
        self.assertNotIn("presidente", cuenta)

    def test_frase_contenida_en_otra(self):
        general = {"instituto de prevision social": 9, "prevision social": 10, "instituto de prevision": 9, "salud": 50}
        self.assertEqual(p.partes_de_otra(general, list(general)), {"prevision social", "instituto de prevision"})

    def test_reparto_y_minimos(self):
        with tempfile.TemporaryDirectory() as t:
            archivo = Path(t, "a.json")
            dichas = [{"encabezado": e, "idLegislador": None, "paginas": paginas} for e, paginas in debates.intervenciones(DIARIO)]
            archivo.write_text(json.dumps({"fecha": "2025-05-13", "tipo": "ORDINARIA", "url": "u", "intervenciones": dichas}), "utf-8")
            docs = [p.leer_debate(archivo)] * 14
        datos, sin_unir = p.contar(docs, GENTE)
        # Agua: tres veces Ana Pérez y una Ruiz Díaz, por documento. No cuentan ni el ministro ni la secretaría.
        agua = next(t for t in datos["terminos"] if t[0] == "agua")
        self.assertEqual(agua[2], 4 * 14)
        self.assertEqual(datos["diputados"]["1"]["c"][:2], [0, 42])
        self.assertEqual(datos["diputados"]["1"]["sesiones"], 1)
        self.assertIn("SEÑOR MINISTRO DE SALUD JUAN SOSA", sin_unir)
        self.assertEqual(sum(datos["reparto"].values()), sum(t for d in docs for _, t, *_ in d["intervenciones"]))


if __name__ == "__main__":
    unittest.main()
