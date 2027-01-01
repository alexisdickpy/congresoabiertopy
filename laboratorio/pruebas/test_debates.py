import json
import unittest

from laboratorio import debates as d
from laboratorio import palabras as p

DIARIO = (
    "HONORABLE CÁMARA DE DIPUTADOS\nSESIÓN ORDINARIA 13 DE MAYO DEL 2025\n1\n"
    "\fSEÑOR PRESIDENTE: Tiene la palabra.\nSEÑORA DIPUTADA ANA MARÍA PÉREZ\nGÓMEZ: Gracias. La caja de\n2\n"
    "\f\fHONORABLE CAMARA DE DIPUTADOS\n4\njubilaciones necesita agua.\n-APROBADO-\nSigue.\n"
    "\fSEÑOR MINISTRO DE SALUD JUAN SOSA: Hay agua.\nSECRETARIO: Nota.\n\f"
)


class Debates(unittest.TestCase):
    def test_cada_tramo_lleva_su_pagina(self):
        self.assertEqual(
            d.intervenciones(DIARIO),
            [
                ("SEÑORA DIPUTADA ANA MARÍA PÉREZ GÓMEZ", [[2, "Gracias. La caja de"], [4, "jubilaciones necesita agua. […] Sigue."]]),
                ("SEÑOR MINISTRO DE SALUD JUAN SOSA", [[5, "Hay agua."]]),
            ],
        )

    def test_mismo_texto_que_el_conteo_de_palabras(self):
        corrido, inicios = d.por_paginas(DIARIO)
        self.assertEqual(corrido, p.limpiar(DIARIO).strip())
        self.assertEqual(len(inicios), 5)

    def test_nombre_de_archivo(self):
        self.assertEqual(d.nombre_de("https://x/diarios/SO 13-05-2025%20(1).pdf"), "so-13-05-2025-1")

    def test_tipo_es_el_del_titulo(self):
        self.assertEqual(d.tipo_de("-SESIÓN ORDINARIA- 17 DE MARZO DEL 2026 PARA DAR INICIO A LA SESIÓN EXTRAORDINARIA"), "ORDINARIA")
        self.assertEqual(d.tipo_de("SESIÓN EXTRAORDINARIA"), "EXTRAORDINARIA")
        self.assertIsNone(d.tipo_de("DIARIO"))


class Archivos(unittest.TestCase):
    def test_cuadran_con_los_conteos(self):
        sesiones = json.loads(p.SALIDA.read_text("utf-8"))["sesiones"]
        archivos = [json.loads(a.read_text("utf-8")) for a in d.SALIDA.glob("*.json")]
        self.assertEqual(sorted((a["fecha"], a["url"]) for a in archivos), sorted((s["fecha"], s["url"]) for s in sesiones))
        for a in archivos:
            for i in a["intervenciones"]:
                paginas = [n for n, _ in i["paginas"]]
                self.assertEqual(paginas, sorted(set(paginas)), a["url"])
                self.assertTrue(all(n >= 1 and t for n, t in i["paginas"]), a["url"])


if __name__ == "__main__":
    unittest.main()
