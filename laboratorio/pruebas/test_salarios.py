"""Nóminas de los legisladores (#52). Los nombres del personal y todos los números de cédula son inventados."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from laboratorio import salarios as s
from laboratorio.votaciones import Personas

LEGISLADORES = [
    {"idLegislador": 1, "nombres": "Lilian Graciela", "apellidos": "Samaniego González", "camaraParlamentario": "CAMARA DE SENADORES"},
    {"idLegislador": 2, "nombres": "Carlos", "apellidos": "Núñez Agüero", "camaraParlamentario": "CAMARA DE SENADORES"},
]
PERSONAS = Personas(LEGISLADORES, "SENADORES"), Personas(LEGISLADORES, "")
LILIAN, CARLOS = "1111 LILIAN GRACIELA SAMANIEGO GONZALEZ PERMANENTE", "2222 CARLOS NUÑEZ AGUERO PERMANENTE"


def fila(quien, resto, mes="2025 3"):
    return f"{mes} 11 1 1 1000 {quien} {resto}"


DIETA = "37.900.000 112 10 A01 32.606.840 26.085.472 DIETA SENADOR NACIONAL"
GASTOS = "113 10 S01 5.293.160 4.234.528 GASTO DE REPRESENTACION"


class Nomina(unittest.TestCase):
    def leer(self, *filas, mes="2025-03"):
        return s.leer_nomina("\n".join(filas), mes, *PERSONAS)

    def test_solo_legisladores_y_sin_cedula(self):
        filas, sin_unir, nuevos = self.leer(
            fila(LILIAN, DIETA), fila(LILIAN, GASTOS), fila(LILIAN, "111 10 B01 9.000.000 0 SUELDO CON PERMISO"),
            fila("3333 ANA PEREZ PERMANENTE", "5.000.000 111 10 B02 5.000.000 5.000.000 SUELDO"),
            fila("3333 ANA PEREZ PERMANENTE", "133 10 B02 1.000.000 1.000.000 BONIFICACION"))
        self.assertEqual(filas, [[1, 112, 32606840, 26085472], [1, 113, 5293160, 4234528]])
        self.assertEqual((sin_unir, nuevos), ([], set()))

    def test_nombre_sin_identificar_y_concepto_nuevo(self):
        _, sin_unir, nuevos = self.leer(fila(LILIAN, DIETA), fila(LILIAN, "145 10 S01 100 100 OTRA COSA"), fila("3333 ANA PEREZ PERMANENTE", DIETA))
        self.assertEqual((sin_unir, nuevos), (["ANA PEREZ"], {145}))

    def test_fila_partida_en_varios_renglones(self):
        filas, *_ = self.leer("2025 3 11 1 1 1000 1111 LILIAN GRACIELA", "SAMANIEGO GONZALEZ PERMANENTE", DIETA, "texto suelto")
        self.assertEqual(filas, [[1, 112, 32606840, 26085472]])

    def test_pagos_de_otro_mes(self):
        filas, *_ = self.leer(fila(LILIAN, f"{DIETA} CORRESPONDIENTE AL MES DE FEBRERO"), fila(CARLOS, f"{DIETA} CORRESPONDIENTE AL MES DE MARZO"))
        self.assertEqual([f[4:] for f in filas], [["2025-02"], []])
        self.assertEqual(s.de_otro_mes("DIETA (CORRESPONDIENTE AL MES DE DICIEMBRE)", "2026-01"), "2025-12")

    def test_quien_solo_cobra_del_periodo_anterior_queda_fuera(self):
        filas, sin_unir, _ = self.leer(
            fila(LILIAN, DIETA, "2023 7"), fila("3333 ANA PEREZ PERMANENTE", f"{DIETA} CORRESPONDIENTE AL MES DE JUNIO DE 2023", "2023 7"), mes="2023-07")
        self.assertEqual((len(filas), sin_unir), (1, []))

    def test_filas_de_un_mes_anterior(self):
        varias = [fila(LILIAN, GASTOS)] * 11
        filas, *_ = self.leer(fila(LILIAN, DIETA), *varias, fila(LILIAN, GASTOS, "2025 2"))
        self.assertEqual([f[4] for f in filas if len(f) > 4], ["2025-02"])
        with self.assertRaises(ValueError):
            self.leer(fila(LILIAN, DIETA, "2025 2"))
        with self.assertRaises(ValueError):
            self.leer("otra cosa")

    def test_cantidad_creible(self):
        filas = [[i, 112, 1, 1] for i in range(45)]
        s.comprobar(filas, "2025-03", 45)
        with self.assertRaises(ValueError):
            s.comprobar(filas[:40], "2025-03", 45)


class Indices(unittest.TestCase):
    def test_diputados(self):
        f = lambda dia, titulo, n: f'<tr><td>{dia}</td><td>{titulo}</td><td><a href="https://e.py/{n}.pdf">Ver</a></td></tr>'
        pagina = "".join([f("05/10/2025", "Nómina de Funcionarios Septiembre 2025", 1), f("09/10/2025", "Altas - Bajas y Bacancias Setiembre 2025", 2),
                          f("01/06/2023", "Nomina Mayo 2023", 3), f("01/11/2025", "Viáticos Octubre 2025", 4)])
        self.assertEqual(s.indice_diputados([pagina]), {"2025-09": ("https://e.py/2.pdf", "2025-10-09")})

    def test_senado(self):
        f = lambda titulo, n: f'<tr><td>1</td><td>{titulo}</td><td>03 - MARZO</td><td>2025</td><td><a href="https://e.py/?file=nomina-{n}">Ver</a></td></tr>'
        pagina = f("NOMINA DE SENADORES, FUNCIONARIOS - HCS", 1) + f("NOMINA DE FUNCIONARIOS - CN", 2)
        self.assertEqual(s.indice_senado(pagina), {"2025-03": ("https://e.py/?file=nomina-1", None)})


class Renovar(unittest.TestCase):
    def test_por_leer(self):
        indice = {f"2025-0{n}": (f"u{n}", None) for n in range(1, 6)}
        previos = {m: {"nomina": u} for m, (u, _) in indice.items() if m != "2025-01"} | {"2025-02": {"nomina": "viejo"}}
        self.assertEqual(s.por_leer(indice, previos, True), ["2025-01", "2025-02", "2025-04", "2025-05"])
        self.assertEqual(len(s.por_leer(indice, previos, False)), 5)

    def test_la_camara_que_falla_conserva_su_copia(self):
        def renovar_camara(camara, *_):
            if camara == "senado":
                raise RuntimeError("No responde")
            return {"nominas": ["nueva"]}
        with mock.patch.object(s, "renovar_camara", renovar_camara):
            datos, errores = s.renovar({"senado": {"nominas": ["vieja"]}}, ["diputados", "senado"], Path("."), [])
        self.assertEqual(datos, {"senado": {"nominas": ["vieja"]}, "diputados": {"nominas": ["nueva"]}})
        self.assertEqual(list(errores), ["senado"])

    def test_si_la_lista_pierde_un_mes_es_un_error(self):
        with tempfile.TemporaryDirectory() as c, mock.patch.object(s, "leer_indice", lambda *_: ({"2025-03": ("u", None)}, "2025-04-01")):
            with self.assertRaisesRegex(ValueError, "2025-02"):
                s.renovar_camara("senado", Path(c), LEGISLADORES, {"nominas": [{"mes": "2025-02", "nomina": "u"}]}, True)

    def test_nomina_nueva_con_un_nombre_o_un_concepto_desconocido(self):
        previo = {"nominas": [{"mes": "2025-02", "nomina": "a", "filas": []}]}
        indice = {"2025-02": ("a", None), "2025-03": ("b", None)}
        def renovar(*filas):
            with mock.patch.object(s, "leer_indice", lambda *_: (indice, "2025-04-01")), mock.patch.object(s, "bajar_pdf"), \
                 mock.patch.object(s, "texto_de", lambda _: "\n".join(filas)), mock.patch.object(s, "por_leer", lambda *_: ["2025-03"]), \
                 mock.patch.object(s, "comprobar"), mock.patch("builtins.print"):
                return s.renovar_camara("senado", Path("."), LEGISLADORES, previo, True)
        nominas = renovar(fila(LILIAN, DIETA), fila(LILIAN, "145 10 S01 100 100 OTRA COSA"))["nominas"]
        self.assertEqual([(n["mes"], n.get("sinReconocer")) for n in nominas], [("2025-02", None), ("2025-03", [145])])
        with self.assertRaisesRegex(ValueError, "ANA PEREZ"):
            renovar(fila(LILIAN, DIETA), fila("3333 ANA PEREZ PERMANENTE", DIETA))


class Archivo(unittest.TestCase):
    def test_solo_legislador_concepto_y_montos(self):
        datos = json.loads(s.SALIDA.read_text("utf-8"))
        personas = {x["idLegislador"] for x in json.loads((s.DATOS / "legisladores.json").read_text("utf-8"))}
        self.assertEqual(set(datos), set(s.BANCAS))
        for camara, d in datos.items():
            self.assertRegex(d["leido"], r"^20\d\d-\d\d-\d\d$")
            for n in d["nominas"]:
                self.assertLessEqual(set(n), {"mes", "nomina", "publicada", "incompleta", "sinReconocer", "filas"})
                for id_, objeto, presupuestado, devengado, *otro in n["filas"]:
                    self.assertTrue(id_ in personas and objeto in s.CONCEPTOS and presupuestado >= devengado >= 0, (camara, n["mes"], id_))
                    self.assertTrue(not otro or otro[0] < n["mes"])


if __name__ == "__main__":
    unittest.main()
