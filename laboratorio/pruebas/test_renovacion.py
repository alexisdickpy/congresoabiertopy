"""Pruebas de la actualización automática de votaciones y audios (#217), con un sitio de la Cámara de mentira."""

import contextlib
import io
import json
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from laboratorio import audios, renovacion, votaciones

LEGISLADORES = [
    {"idLegislador": 1, "nombres": "Ana", "apellidos": "Gómez", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
    {"idLegislador": 2, "nombres": "Luis", "apellidos": "Rojas", "camaraParlamentario": "CAMARA DE DIPUTADOS"},
]
API = [{"idVotacion": 9, "descripcion": None, "proyecto": {"idProyecto": 5},
        "tramitacion": {"camaraTramite": "CAMARA DE DIPUTADOS", "_propio": {"fechaTramite": "2026-01-10"}}}]


def sesion(id_, fecha):
    return {"idSesion": id_, "titulo": id_, "url": f"https://x.gov.py/{id_}/index.htm", "_propio": {"fecha": fecha, "tipo": "ORDINARIA"}}


VIEJA, NUEVA = sesion("260110SO", "2026-01-10"), sesion("261210SO", "2026-12-10")


def pagina(*archivos):
    return "".join(f'<tr><td><a href="{a}">A consideración</a></td><td>01 – Dip Ana Gómez</td></tr>' for a in archivos).encode("windows-1252")


def odt(*nombres):
    lineas = [f"Sí ( Votos: {len(nombres)} )", *nombres, "No ( Votos: 0 )"]
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("content.xml", "<office:body>" + "".join(f"<text:p>{x}</text:p>" for x in lineas))
    return b.getvalue()


class Caso(unittest.TestCase):
    """`self.web` es lo que publica la Cámara; lo que no está ahí da 404 y lo que está en `self.caidas` no contesta."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raiz, self.vuelta, self.caidas, self.pedidos = Path(t.name), 0, set(), []
        self.web = {
            VIEJA["url"]: pagina("a.odt", "a%20AG.mp3"), NUEVA["url"]: pagina("b.odt", "b%20AG.mp3"),
            self.de(VIEJA, "a.odt"): odt("Ana Gómez"), self.de(NUEVA, "b.odt"): odt("Ana Gómez", "Luis Rojas"),
            self.de(VIEJA, "a%20AG.mp3"): b"audio", self.de(NUEVA, "b%20AG.mp3"): b"audio",
        }
        for nombre, dato in {"sesiones-diputados": [VIEJA, NUEVA], "legisladores": LEGISLADORES, "votaciones": API,
                             "expedientes": [], "proyectos": [], "proyectos-recientes": []}.items():
            (self.raiz / f"{nombre}.json").write_text(json.dumps(dato), "utf-8")
        (self.raiz / "votos.csv").write_text("idVotacion,idLegislador,sentidoVotacion\n9,1,SI\n", "utf-8")
        self.diarios([])
        for destino, valor in [
            ("laboratorio.votaciones.DATOS", self.raiz), ("laboratorio.audios.DATOS", self.raiz), ("laboratorio.audios.DIARIOS", self.raiz / "diarios.json"),
            ("laboratorio.votaciones.bajar", self.bajar), ("laboratorio.audios.bajar", self.bajar), ("laboratorio.audios.bajar_comienzos", self.comienzos),
            ("laboratorio.votaciones.no_existe", lambda u: u not in self.web and u not in self.caidas), ("laboratorio.audios.time.sleep", lambda s: None),
        ]:
            parche = mock.patch(destino, valor)
            parche.start()
            self.addCleanup(parche.stop)

    @staticmethod
    def de(s, archivo):
        return s["url"].replace("index.htm", archivo)

    def diarios(self, lista):
        (self.raiz / "diarios.json").write_text(json.dumps({"sesiones": lista}), "utf-8")

    def bajar(self, url, archivo):
        self.pedidos.append(url)
        if url in self.caidas or url not in self.web:
            raise subprocess.CalledProcessError(22, "curl")
        archivo.write_bytes(self.web[url])
        return archivo

    def comienzos(self, urls, carpeta):
        for u in urls:
            self.pedidos.append(u)
            if u not in self.caidas:
                audios.archivo_de(u, carpeta).write_bytes(b"1000\nxx" if u in self.web else b"0\n")

    def correr(self, modulo, *opciones):
        """(código de salida, lo que imprimió, datos). Cada vez con una carpeta vacía."""
        self.vuelta += 1
        self.pedidos.clear()
        archivo, texto = self.raiz / f"{modulo.__name__}.json", io.StringIO()
        with contextlib.redirect_stdout(texto):
            codigo = renovacion.ejecutar("prueba", archivo, modulo.renovar, [str(self.raiz / str(self.vuelta)), *opciones])
        return codigo, texto.getvalue(), json.loads(archivo.read_text("utf-8")) if archivo.exists() else None


class Comunes(Caso):
    def test_recientes_lee_solo_el_plazo_y_da_lo_mismo_que_la_lectura_completa(self):
        for modulo in (votaciones, audios):
            _, _, completa = self.correr(modulo)
            codigo, _, datos = self.correr(modulo, "--recientes")
            self.assertEqual((codigo, datos), (0, completa))
            self.assertFalse([u for u in self.pedidos if VIEJA["idSesion"] in u])
            self.assertTrue([u for u in self.pedidos if NUEVA["idSesion"] in u])

    def test_el_plazo_cuenta_desde_la_ultima_lectura(self):
        ids = lambda leido: [s["idSesion"] for s in renovacion.por_leer([VIEJA, NUEVA], {"leido": leido}, True)]
        self.assertEqual(ids("2026-12-24"), ["261210SO"])
        self.assertEqual(ids("2026-02-01"), ["260110SO", "261210SO"])

    def test_sitio_caido_vacio_o_incompleto_conserva_la_copia(self):
        for modulo in (votaciones, audios):
            _, _, antes = self.correr(modulo)
            buena = self.web[NUEVA["url"]]
            self.caidas = {NUEVA["url"]}
            codigo, texto, datos = self.correr(modulo, "--recientes")
            self.assertEqual((codigo, datos), (1, antes))
            self.assertIn("ERROR", texto)
            self.caidas = set()
            self.web[NUEVA["url"]] = b"<html>En mantenimiento</html>"
            codigo, texto, datos = self.correr(modulo, "--recientes")
            self.assertEqual((codigo, datos), (1, antes))
            self.assertIn("261210SO", texto)
            self.web[NUEVA["url"]] = buena

    def test_exigir_completo(self):
        renovacion.exigir_completo(["a"] * 100, ["a"] * 95, "x")
        for ahora in (["a"] * 94, [], ["b"] * 200):
            with self.assertRaises(ValueError):
                renovacion.exigir_completo(["a"] * 100, ahora, "x")


class Votaciones(Caso):
    def test_planilla_que_no_contesta_no_se_da_por_perdida(self):
        _, _, antes = self.correr(votaciones)
        self.caidas = {self.de(NUEVA, "b.odt")}
        self.assertEqual(self.correr(votaciones, "--recientes")[::2], (1, antes))

    def test_nombre_sin_identificar_se_avisa_una_vez_y_no_se_adivina(self):
        self.correr(votaciones)
        self.web[NUEVA["url"]] = pagina("b.odt", "c.odt")
        self.web[self.de(NUEVA, "c.odt")] = odt("Otra Persona")
        codigo, texto, datos = self.correr(votaciones, "--recientes")
        self.assertEqual((codigo, len(datos["votaciones"]), len(datos["excluidas"])), (0, 2, 1))
        self.assertRegex(texto, "(?m)^REVISAR.*Otra Persona")
        self.assertNotIn("REVISAR", self.correr(votaciones, "--recientes")[1])

    def test_las_abiertas_se_vuelven_a_comparar_en_las_sesiones_viejas(self):
        self.assertEqual([v["enApi"] for v in self.correr(votaciones)[2]["votaciones"]], [9, None])
        (self.raiz / "votaciones.json").write_text(json.dumps([{**API[0], "idVotacion": 8}]), "utf-8")
        (self.raiz / "votos.csv").write_text("idVotacion,idLegislador,sentidoVotacion\n8,1,SI\n", "utf-8")
        datos = self.correr(votaciones, "--recientes")[2]
        self.assertEqual([v["enApi"] for v in datos["votaciones"]], [8, None])
        self.assertEqual(datos["abiertas"], {"hasta": "2026-01-10", "porMes": {"2026-01": 1}})


class Audios(Caso):
    def test_audio_que_no_contesta_conserva_su_medida(self):
        # Hacen falta varios: si callan muchos, es el sitio y no un audio.
        otros = [f"{i}%20AG.mp3" for i in range(30)]
        self.web[NUEVA["url"]] = pagina("b%20AG.mp3", *otros)
        self.web.update({self.de(NUEVA, o): b"audio" for o in otros})
        _, _, antes = self.correr(audios)
        self.caidas = {self.de(NUEVA, "b%20AG.mp3")}
        codigo, texto, datos = self.correr(audios, "--recientes")
        self.assertEqual((codigo, datos), (0, antes))
        self.assertNotIn("REVISAR", texto)
        self.web[NUEVA["url"]] = pagina("b%20AG.mp3", *otros, "nuevo%20AG.mp3")
        self.caidas = {self.de(NUEVA, "nuevo%20AG.mp3")}
        codigo, texto, antes = self.correr(audios, "--recientes")
        self.assertEqual((codigo, antes["sesiones"][-1]["audios"][-1]["bytes"]), (0, None))
        self.assertIn("REVISAR, audio que no contesta", texto)
        self.caidas |= {self.de(NUEVA, o) for o in otros[:5]}
        self.assertEqual(self.correr(audios, "--recientes")[::2], (1, antes))

    def test_la_transcripcion_llega_a_una_sesion_vieja(self):
        self.assertIsNone(self.correr(audios)[2]["sesiones"][0]["diario"])
        self.diarios([{"fecha": "2026-01-10", "url": "https://x.gov.py/SO-10-01-2026.pdf"}])
        self.assertEqual(self.correr(audios, "--recientes")[2]["sesiones"][0]["diario"], "https://x.gov.py/SO-10-01-2026.pdf")

    def test_orador_sin_identificar_se_avisa_una_vez(self):
        self.correr(audios)
        self.web[NUEVA["url"]] = pagina("b%20AG.mp3") + "<tr><td><a href='c.mp3'>x</a></td><td>02 – Dip Otra Persona</td></tr>".replace("'", '"').encode("windows-1252")
        self.web[self.de(NUEVA, "c.mp3")] = b"audio"
        codigo, texto, _ = self.correr(audios, "--recientes")
        self.assertEqual(codigo, 0)
        self.assertRegex(texto, "(?m)^REVISAR.*Otra Persona")
        self.assertNotIn("REVISAR", self.correr(audios, "--recientes")[1])


if __name__ == "__main__":
    unittest.main()
