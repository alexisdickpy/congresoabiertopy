import json
import tempfile
from datetime import date
import unittest
from pathlib import Path
from unittest import mock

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


def lista(*nombres):
    return "Detalle de Informes <h5> SENADO</h5> MISION AL EXTERIOR " + "".join(
        fila("1.", n, "Lima (Perú)", "Foro", "01/03/2026 - 03/03/2026", "2", "0") for n in nombres)


@mock.patch.object(v.time, "sleep")
class Actualizar(unittest.TestCase):
    """Lo que pasa cuando una cámara falla, y qué se vuelve a leer (#215)."""

    def renovar(self, datos, paginas, camaras=("senado",), recientes=True):
        """`paginas`: {final de la dirección: contenido}. Lo que no está, no responde."""
        self.pedidas = []

        def bajar(url, archivo):
            self.pedidas.append(url)
            contenido = next((c for fin, c in paginas.items() if url.endswith(fin)), None)
            if contenido is None:
                raise OSError("403")
            archivo.write_text(contenido, "utf-8")
            return archivo

        with tempfile.TemporaryDirectory() as t, mock.patch.object(v, "bajar", bajar):
            return v.renovar(datos, camaras, Path(t), PERSONAS, recientes)

    def indice(self, *meses):
        return "".join(f'[ 01/{m:02}/2026 - 28/{m:02}/2026 ] <a href="?idMision={m}">x</a>' for m in meses)

    def test_solo_lo_reciente(self, _):
        paginas = {".html": self.indice(*range(1, 7)), **{f"idMision={m}": lista("Lilian Samaniego", "Ana Pérez") for m in range(1, 7)}}
        datos, errores = self.renovar({}, paginas)
        self.assertEqual((errores, len(self.pedidas)), ({}, 7))
        self.assertEqual((len(datos["senado"]["viajes"]), datos["senado"]["otrasFilas"]), (6, 6))
        # La segunda vez aparece un mes nuevo y se agrega una fila a uno reciente.
        paginas[".html"] = self.indice(*range(1, 8))
        paginas["idMision=7"] = lista("Rodrigo Gamarra")
        paginas["idMision=6"] = lista("Lilian Samaniego", "Rodrigo Gamarra", "Ana Pérez")
        datos, errores = self.renovar(datos, paginas)
        self.assertEqual([u.split("=")[-1] for u in self.pedidas[1:]], ["4", "5", "6", "7"])
        self.assertEqual((errores, len(datos["senado"]["viajes"]), datos["senado"]["otrasFilas"]), ({}, 8, 6))

    def test_si_falla_queda_la_ultima_copia(self, _):
        previo = {"senado": {"viajes": [{"lista": "x"}] * 40, "listas": {}}, "diputados": {"viajes": [{}] * 40}}
        una = fila("01/12/26", "Dip. Rodrigo Gamarra", "Foro", "Lima")
        casos = {
            "no responden": {},
            "páginas vacías": {".html": "", "parlamentarios": ""},
            "cambió la página": {".html": self.indice(3), "idMision=3": "Detalle de Informes, otro formato", "parlamentarios": "<tbody></tbody>"},
            "vienen incompletas": {".html": self.indice(3), "idMision=3": lista("Lilian Samaniego"), "parlamentarios": "<tbody>" + una},
        }
        for caso, paginas in casos.items():
            with self.subTest(caso):
                datos, errores = self.renovar(previo, paginas, ("diputados", "senado"))
                self.assertEqual(datos, previo)
                self.assertEqual(set(errores), {"diputados", "senado"})

    def test_una_camara_no_frena_a_la_otra(self, _):
        una = fila("01/12/26", "Dip. Rodrigo Gamarra", "Foro", "Lima")
        datos, errores = self.renovar({"senado": {"viajes": [1]}}, {"parlamentarios": "<tbody>" + una}, ("diputados", "senado"))
        self.assertEqual((len(datos["diputados"]["viajes"]), datos["senado"], set(errores)), (1, {"viajes": [1]}, {"senado"}))

    def test_atrasadas(self, _):
        datos = {"diputados": {"leido": "2026-12-21"}, "senado": {"leido": "2026-12-06"}}
        self.assertEqual(v.atrasadas(datos, date(2026, 12, 21)), [])
        self.assertEqual(v.atrasadas(datos, date(2026, 12, 22)), [("senado", "2026-12-06")])

    def test_parecidos(self, _):
        self.assertEqual(v.parecidos(["Rodrigo Gamarrra", "Ana Pérez", "Rodrigo Díaz"], Personas(PERSONAS, "")), ["Rodrigo Gamarrra"])


class Publicado(unittest.TestCase):
    def test_solo_legisladores(self):
        d = json.loads(v.SALIDA.read_text("utf-8"))
        ids = {x["idLegislador"] for x in json.loads((v.DATOS / "legisladores.json").read_text("utf-8"))}
        for camara in ("diputados", "senado"):
            self.assertGreater(len(d[camara]["viajes"]), 100)
            self.assertRegex(d[camara]["leido"], r"^20\d\d-\d\d-\d\d$")
            for x in d[camara]["viajes"]:
                self.assertTrue(set(x["legisladores"]) <= ids and (x["legisladores"] or x["grupo"]))


if __name__ == "__main__":
    unittest.main()
