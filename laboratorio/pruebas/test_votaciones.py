"""Pruebas del lector de votaciones de Diputados (#195), con planillas y páginas armadas a mano."""

import io
import json
import unittest
import zipfile

from laboratorio import votaciones as v

PLANILLA = [
    "2/12/2026 11:51:46", "Nombre Propuesta:",
    "Voto 2 – P1 - Consideración del Proyecto de Ley: “QUE CREA", "UNA COSA”.",
    "Exp. Nº S-2604361, D- 2604317", "(Si) Aprobación en general", "(No) Rechazado", "Resultado: Aprobado en general",
    "Sí ( Votos 2 )", "Ana Gómez", "Ma. Constancia Pérez", "E", "No ( Votos: 0 )", "En Blanco ( Votos: 1 )", "Luis A. Rojas", "Page 1 of 1",
]
LEGISLADORES = [
    {"idLegislador": 1, "nombres": "Ana María", "apellidos": "Gómez Ruiz", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
    {"idLegislador": 2, "nombres": "María Constancia", "apellidos": "Pérez", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
    {"idLegislador": 3, "nombres": "Luis Alberto", "apellidos": "Rojas", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
    {"idLegislador": 4, "nombres": "Ana", "apellidos": "Gómez", "camaraParlamentario": "CAMARA DE SENADORES"},
]
SESION = {"idSesion": "261202SE2", "_propio": {"fecha": "2026-12-02"}}
ENLACE = {"url": "https://x.py/261202SE2/votos/02.p01.odt", "pdf": None, "rotulo": "A consideración", "decision": "Aprobado.", "punto": None}


class Lectura(unittest.TestCase):
    def test_planilla(self):
        p = v.leer_planilla(PLANILLA)
        self.assertEqual((p["fecha"], p["hora"]), ("2026-12-02", "11:51"))
        self.assertEqual(v.asunto_de(p["titulo"]), "Consideración del Proyecto de Ley: “QUE CREA UNA COSA”.")
        self.assertEqual(p["expedientes"], ["S-2604361", "D-2604317"])
        self.assertEqual((p["si"], p["no"], p["resultado"]), ("Aprobación en general", "Rechazado", "Aprobado en general"))
        self.assertEqual(p["grupos"], {"SI": (2, ["Ana Gómez", "Ma. Constancia Pérez"]), "NO": (0, []), "BLANCO": (1, ["Luis A. Rojas"])})

    def test_otra_forma_de_los_significados(self):
        p = v.leer_planilla(["Voto 1 – Moción X", "Si: Aprobación", "No: Rechazo", "Sí ( Votos: 0 )", "No ( Votos: 0 )"])
        self.assertEqual((p["titulo"], p["si"], p["no"]), ("Voto 1 – Moción X", "Aprobación", "Rechazo"))

    def test_en_blanco_sin_total(self):
        p = v.leer_planilla(["Sí ( Votos: 1 )", "Ana Gómez", "No ( Votos: 0 )", "En Blanco"])
        self.assertEqual(p["grupos"]["BLANCO"], (0, []))

    def test_sin_grupos_de_votos(self):
        with self.assertRaises(ValueError):
            v.leer_planilla(["Voto 1", "Lista"])

    def test_odt(self):
        archivo = io.BytesIO()
        with zipfile.ZipFile(archivo, "w") as z:
            z.writestr("content.xml", '<x><office:body><text:p><text:span>Sí</text:span><text:s text:c="2"/>( Votos<text:s/>5 )</text:p>'
                                      "<text:p/><text:p>Ana<text:span> Gómez</text:span></text:p></office:body></x>")
        self.assertEqual(v.parrafos(archivo), ["Sí ( Votos 5 )", "Ana Gómez"])

    def test_pagina_de_sesion(self):
        fila = lambda *c: "<tr>" + "".join(f"<td>{x}</td>" for x in c) + "</tr>"
        pagina = fila('<a href="https://silpy.congreso.gov.py/web/expediente/77">S-2604361</a>', "Consideración…",
                      '<a href="votos/a 1.pdf">A consideración</a>', '<a href="votos/a 1.odt">A consideración</a>', "Sancionado.")
        self.assertEqual(v.leer_sesion(pagina, "https://x.py/s/index.htm"), [{
            "url": "https://x.py/s/votos/a%201.odt", "pdf": "https://x.py/s/votos/a%201.pdf", "rotulo": "A consideración",
            "decision": "Sancionado.", "punto": {"expedientes": ["S-2604361"], "proyectos": [77]}}])


class Personas(unittest.TestCase):
    def setUp(self):
        self.p = v.Personas(LEGISLADORES)

    def test_une_solo_diputados_y_sin_dudas(self):
        self.assertEqual(self.p.buscar("Ana Gómez"), 1)
        self.assertEqual(self.p.buscar("Ma. Constancia Pérez"), 2)
        self.assertEqual(self.p.buscar("Luis A. Rojas"), 3)
        self.assertIsNone(self.p.buscar("Ana Rojas"))
        self.assertIsNone(self.p.buscar("Pérez"))
        self.assertIsNone(self.p.buscar("Ana Gómez Duarte"))


class Armado(unittest.TestCase):
    def armar(self, lineas, **enlace):
        return v.armar(SESION, {**ENLACE, **enlace}, v.leer_planilla(lineas), v.Personas(LEGISLADORES), {"S-2604361": 77})

    def test_votacion_completa(self):
        voto, motivo = self.armar(PLANILLA)
        self.assertIsNone(motivo)
        self.assertEqual((voto["tipo"], voto["proyectos"], voto["totales"]), ("proyecto", [77], {"SI": 2, "NO": 0, "BLANCO": 1}))
        self.assertEqual(voto["votos"], {"1": "SI", "2": "SI", "3": "BLANCO"})

    def test_lo_que_no_cuadra_se_excluye(self):
        self.assertIn("declara 3 votos SI", self.armar([x.replace("Votos 2", "Votos 3") for x in PLANILLA])[1])
        self.assertIn("Otra Persona", self.armar([x.replace("Ana Gómez", "Otra Persona") for x in PLANILLA])[1])
        self.assertIn("dos veces", self.armar([x.replace("Luis A. Rojas", "Ana Gómez") for x in PLANILLA])[1])
        self.assertIn("la sesión es del", self.armar([x.replace("2/12/2026", "3/12/2026") for x in PLANILLA])[1])

    def test_tipos(self):
        t = "Voto 1 – P1 - Consideración del Proyecto de Ley X"
        self.assertEqual(v.tipo_de("A consideración", t, "Aprobación"), "proyecto")
        self.assertEqual(v.tipo_de("A consideración", t, "Aplazamiento por 8 días"), "mocion")
        self.assertEqual(v.tipo_de("Cierre de debate", t, "Aprobación"), "mocion")
        self.assertEqual(v.tipo_de("Control de quorum", "Voto 1", None), "quorum")
        self.assertEqual(v.tipo_de("A consideración", "Voto 3 – P2 – Control de Quórum", None), "quorum")


class DatosAbiertos(unittest.TestCase):
    def test_une_por_fecha_proyecto_y_votos(self):
        api = [{"idVotacion": n, "proyecto": {"idProyecto": 77}, "tramitacion": {"camaraTramite": "CAMARA DE DIPUTADOS", "_propio": {"fechaTramite": "2026-12-02"}}} for n in (8, 9)]
        mias = [{"id": "a", "fecha": "2026-12-02", "proyectos": [77], "asunto": "A", "expedientes": [], "votos": {str(i): "SI" for i in range(10)}, "enApi": None},
                {"id": "b", "fecha": "2026-12-02", "proyectos": [77], "asunto": "B", "expedientes": [], "votos": {str(i): "NO" for i in range(10)}, "enApi": None},
                {"id": "c", "fecha": "2026-12-03", "proyectos": [77], "asunto": "B", "expedientes": [], "votos": {str(i): "NO" for i in range(10)}, "enApi": None}]
        votos = {8: {str(i): "NO" for i in range(10)}, 9: {**{str(i): "SI" for i in range(9)}, "9": "NO"}}
        pares = v.unir_con_api(mias, api, votos)
        self.assertEqual([m["enApi"] for m in mias], [9, 8, None])
        self.assertEqual([sorted(d) for _, _, d in pares], [[], ["9"]])

    def test_otro_proyecto_solo_con_votos_identicos(self):
        api = [{"idVotacion": 8, "proyecto": {"idProyecto": 5}, "tramitacion": {"camaraTramite": "CAMARA DE DIPUTADOS", "_propio": {"fechaTramite": "2026-12-02"}}}]
        mia = lambda: [{"id": "a", "fecha": "2026-12-02", "proyectos": [77], "asunto": "A", "expedientes": [], "votos": {"1": "SI", "2": "NO", "3": "SI", "4": "SI"}, "enApi": None}]
        self.assertEqual(len(v.unir_con_api(mia(), api, {8: {"1": "SI", "2": "NO", "3": "SI", "4": "SI"}})), 1)
        self.assertEqual(len(v.unir_con_api(mia(), api, {8: {"1": "SI", "2": "NO", "3": "SI", "4": "NO"}})), 0)


class Publicado(unittest.TestCase):
    def test_los_datos_cuadran(self):
        d = json.loads(v.SALIDA.read_text(encoding="utf-8"))
        self.assertEqual(d["planillas"], len(d["votaciones"]) + len(d["excluidas"]))
        self.assertEqual(len({x["id"] for x in d["votaciones"]}), len(d["votaciones"]))
        for x in d["votaciones"]:
            for clave, total in x["totales"].items():
                self.assertEqual(sum(voto == clave for voto in x["votos"].values()), total, x["id"])


if __name__ == "__main__":
    unittest.main()
