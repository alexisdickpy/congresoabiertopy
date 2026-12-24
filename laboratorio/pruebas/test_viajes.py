import json
import unittest

from laboratorio import viajes as v
from laboratorio.votaciones import Personas

PERSONAS = [
    {"idLegislador": 1, "nombres": "Lilian Graciela", "apellidos": "Samaniego González", "camaraParlamentario": "CAMARA DE SENADORES"},
    {"idLegislador": 2, "nombres": "Carlos", "apellidos": "Núñez Agüero", "camaraParlamentario": "CAMARA DE SENADORES"},
    {"idLegislador": 3, "nombres": "Carlos Alberto", "apellidos": "Núñez Salinas", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
    {"idLegislador": 4, "nombres": "Rodrigo Daniel", "apellidos": "Gamarra Krayacich", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
]


def fila(*celdas, enlace="https://ejemplo.py/a b.pdf"):
    return "<tr>" + "".join(f"<td>{c}</td>" for c in celdas) + f'<td><a href="{enlace}">Informe</a></td></tr>'


class Diputados(unittest.TestCase):
    def leer(self, *filas):
        return v.leer_diputados("<tbody>" + "".join(filas), Personas(PERSONAS), Personas(PERSONAS, ""))

    def test_nombres(self):
        viajes, funcionarios, sin_unir = self.leer(
            fila("01/12/26", "Dip. Carlos Núñez", "Foro", "Lima", enlace="https://e.py/1.pdf"),
            fila("02/12/26", "DIP RODRIGO GAMARRA - Dip. Nac. Carlos Núñez", "Foro", "Lima", enlace="https://e.py/2.pdf"),
            fila("03/12/26", "Dip. Lilian Samaniego", "Foro", "Lima", enlace="https://e.py/3.pdf"),
            fila("04/12/26", "Varios Diputados", "Foro", "Lima"),
            fila("05/12/26", "Funcionaria Ana Pérez", "Foro", "Lima"),
            fila("06/12/26", "Dip. Rodrigo Gamarra, Dip. Ana Pérez", "Foro", "Lima"),
        )
        self.assertEqual([x["legisladores"] for x in viajes], [[3], [4, 3], [1], []])
        self.assertEqual(viajes[3]["grupo"], "Varios Diputados")
        self.assertEqual(viajes[3]["informes"], ["https://ejemplo.py/a%20b.pdf"])
        self.assertEqual((funcionarios, sin_unir), (1, ["Dip. Rodrigo Gamarra, Dip. Ana Pérez"]))

    def test_repetidos_y_fecha_dudosa(self):
        viajes, _, _ = self.leer(*(fila(f, "Dip. Rodrigo Gamarra", "Foro", "Lima") for f in ("29/04/25", "24/04/25")),
                                 fila("18/03/04", "Dip. Rodrigo Gamarra", "Foro", "Quito", enlace="https://e.py/9.pdf"))
        self.assertEqual(viajes[0]["otrasFechas"], ["2025-04-24"])
        self.assertEqual((len(viajes), viajes[1]["fecha"], viajes[1]["fechaDudosa"]), (2, "2004-03-18", True))


class Senado(unittest.TestCase):
    def test_lista(self):
        pagina = "Detalle de Informes <h5> CONGRESO NACIONAL</h5> MISION AL EXTERIOR " + "".join(
            fila("1.", n, "Montevideo (Uruguay)", "Sesión. Viaje no realizado", "01/03/2026 - 03/03/2026", "2.000", "500")
            for n in ("Lilian Samaniego", "Lilian González", "Rodrigo Gamarra", "Carlos Núñez"))
        viajes, total, sin_unir = v.leer_senado(pagina, Personas(PERSONAS, ""), "2026-03")
        # "Lilian González" no es Lilian Samaniego González, y "Carlos Núñez" puede ser dos personas.
        self.assertEqual((total, sin_unir), (4, ["Lilian González", "Carlos Núñez"]))
        self.assertEqual([x["legisladores"] for x in viajes], [[1], [4]])
        self.assertEqual({k: viajes[0][k] for k in ("fecha", "hasta", "tipo", "organismo", "asignado", "devuelto")}, {
            "fecha": "2026-03-01", "hasta": "2026-03-03", "tipo": "exterior", "organismo": "CONGRESO NACIONAL", "asignado": "2.000", "devuelto": "500"})

    def test_fecha_lejos_de_la_lista(self):
        for fecha, esperado in {"2023-03-17": True, "2024-01-05": False, "2024-04-02": False, "2024-07-01": True}.items():
            self.assertEqual(v.lejos(fecha, "2024-03"), esperado, fecha)

    def test_indice(self):
        pagina = '[ 01/11/2026 - 30/11/2026 ] <a href="?idMision=9">x</a> [ 01/06/2023 - 30/06/2023 ] <a href="?idMision=8">x</a>'
        self.assertEqual(v.leer_indice(pagina), [("9", "2026-11")])


class Publicado(unittest.TestCase):
    def test_solo_legisladores(self):
        d = json.loads(v.SALIDA.read_text("utf-8"))
        ids = {x["idLegislador"] for x in json.loads((v.DATOS / "legisladores.json").read_text("utf-8"))}
        for camara in ("diputados", "senado"):
            self.assertGreater(len(d[camara]["viajes"]), 100)
            for x in d[camara]["viajes"]:
                self.assertTrue(set(x["legisladores"]) <= ids and (x["legisladores"] or x["grupo"]))


if __name__ == "__main__":
    unittest.main()
