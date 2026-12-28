"""Pruebas de la actualización automática de los debates (#217), con diarios armados a mano."""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from laboratorio import debates, renovacion
from laboratorio import palabras as p

NUEVO, VIEJO = "https://x/nuevo.pdf", "https://x/SO-3.pdf"
EXIGIR_XPDF = debates.exigir_xpdf
GENTE = p.Personas([{"idLegislador": 1, "nombres": "Ana", "apellidos": "Pérez", "camaraParlamentario": "CAMARA DE DIPUTADOS"}])


def diario(fecha, *dichos):
    return "\n".join([f"SESIÓN ORDINARIA {fecha}", *(f"SEÑORA DIPUTADA ANA PÉREZ: {x}." for x in dichos)])


class Actualizar(unittest.TestCase):
    """`self.web`: {dirección: texto del diario}. Lo que está en `self.caidos` no contesta."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raiz, self.caidos, self.borrados, self.pedidos = Path(t.name), set(), set(), []
        self.web = {f"https://x/SO-{i}.pdf": diario("13 DE MAYO DEL 2025", f"Agua {i}") for i in range(30)}
        self.web |= {NUEVO: diario("10 DE DICIEMBRE DEL 2026", "Hola"), "https://x/antes.pdf": diario("13 DE MAYO DEL 2022", "Hola")}
        for destino, valor in {
            "debates.SALIDA": self.raiz / "debates", "debates.direcciones": lambda: list(self.web), "debates.leer": self.leer,
            "debates.exigir_xpdf": lambda: None, "debates.no_existe": lambda u: u in self.borrados, "debates.hoy": lambda: "2026-12-24", "palabras.diputados": lambda: GENTE,
        }.items():
            parche = mock.patch(f"laboratorio.{destino}", valor)
            parche.start()
            self.addCleanup(parche.stop)

    def leer(self, url, carpeta):
        self.pedidos.append(url)
        if url in self.caidos:
            raise OSError("no contesta")
        txt = carpeta / (url.rsplit("/", 1)[1] + ".txt")
        txt.write_text(self.web[url], "utf-8")
        return {"url": url, "fecha": p.fecha_de(self.web[url]), "tipo": "ORDINARIA", "txt": str(txt)}

    def correr(self, *opciones):
        """(código, lo que imprimió, {archivo: texto})."""
        self.pedidos.clear()
        texto = io.StringIO()
        with contextlib.redirect_stdout(texto):
            codigo = renovacion.ejecutar("debates", self.raiz / "lectura.json", debates.renovar, [str(self.raiz / "pdf"), *opciones])
        return codigo, texto.getvalue(), {a.name: a.read_text("utf-8") for a in (self.raiz / "debates").glob("*.json")}

    def test_recientes_lee_solo_lo_nuevo_y_lo_de_las_ultimas_semanas(self):
        codigo, _, completa = self.correr()
        self.assertEqual((codigo, len(completa)), (0, 31))
        self.assertEqual(self.correr("--recientes")[::2], (0, completa))
        self.assertEqual(self.pedidos, [NUEVO])
        self.web["https://x/otro.pdf"] = diario("11 DE DICIEMBRE DEL 2026", "Chau")
        self.assertEqual(len(self.correr("--recientes")[2]), 32)

    def test_diario_repetido_va_una_vez_y_queda_el_que_estaba(self):
        _, _, antes = self.correr()
        self.web = {"https://x/copia.pdf": self.web[NUEVO], **self.web}
        self.assertEqual(self.correr("--recientes")[2], antes)
        lectura = json.loads((self.raiz / "lectura.json").read_text("utf-8"))
        self.assertEqual(lectura["descartados"]["https://x/copia.pdf"], "repite otro diario")

    def test_fuente_caida_o_incompleta_conserva_la_copia(self):
        _, _, antes = self.correr()
        self.caidos = {NUEVO}
        self.assertEqual(self.correr("--recientes")[::2], (1, antes))
        self.caidos = set()
        completo, self.web[NUEVO] = self.web[NUEVO], diario("10 DE DICIEMBRE DEL 2026")
        self.assertEqual(self.correr("--recientes")[::2], (1, antes))
        self.web = {NUEVO: completo}
        self.assertEqual(self.correr("--recientes")[::2], (1, antes))

    def test_diario_fuera_de_la_lista_se_conserva_mientras_exista(self):
        _, _, antes = self.correr()
        texto = self.web.pop(VIEJO)
        codigo, salida, archivos = self.correr("--recientes")
        retirado = json.loads(archivos["so-3.json"])
        self.assertEqual((codigo, retirado.pop("retirado"), retirado), (0, "2026-12-24", json.loads(antes["so-3.json"])))
        self.assertIn("se conserva: " + VIEJO, salida)
        # Sin novedades queda igual y no vuelve a avisar, también en una lectura completa.
        for opciones in (["--recientes"], []):
            codigo, salida, otra = self.correr(*opciones)
            self.assertEqual((codigo, otra, "REVISAR" in salida), (0, archivos, False))
        # Si vuelve a la lista, deja de estar señalado.
        self.web[VIEJO] = texto
        self.assertEqual(self.correr("--recientes")[2], antes)
        # Si el PDF ya no existe, se quita y se avisa.
        del self.web[VIEJO]
        self.borrados = {VIEJO}
        codigo, salida, archivos = self.correr("--recientes")
        self.assertEqual((codigo, "so-3.json" in archivos, "se quitó: " + VIEJO in salida), (0, False, True))

    def test_otra_version_en_la_lista_reemplaza_al_retirado(self):
        self.web[VIEJO] = diario("13 DE MAYO DEL 2025", "Uno", "Dos", "Tres")
        self.correr()
        del self.web[VIEJO]
        self.web["https://x/corregido.pdf"] = diario("13 DE MAYO DEL 2025", "Uno", "Dos", "Tres corregido")
        codigo, salida, archivos = self.correr("--recientes")
        self.assertEqual((codigo, "so-3.json" in archivos, "corregido.json" in archivos), (0, False, True))
        self.assertIn("reemplazado por otra versión: " + VIEJO, salida)

    def test_solo_con_el_pdftotext_de_xpdf(self):
        for version, sirve in (("pdftotext version 4.06 [www.xpdfreader.com]", True), ("pdftotext version 26.01.0\nThe Poppler Developers", False)):
            with mock.patch("laboratorio.debates.subprocess.run", return_value=mock.Mock(stdout="", stderr=version)):
                with contextlib.nullcontext() if sirve else self.assertRaises(RuntimeError):
                    EXIGIR_XPDF()

    def test_avisos_una_sola_vez(self):
        self.correr()
        del self.web[VIEJO]
        self.web["https://x/raro.pdf"] = "Página escaneada"
        self.web["https://x/otro.pdf"] = diario("11 DE DICIEMBRE DEL 2026") + "\nSEÑOR DIPUTADO OTRA PERSONA: Hola.\nSEÑOR INVITADO: Hola."
        codigo, texto, archivos = self.correr("--recientes")
        avisos = [x for x in texto.splitlines() if x.startswith("REVISAR")]
        self.assertEqual((codigo, len(avisos), "so-3.json" in archivos), (0, 3, True), texto)
        for esperado in ("SO-3", "raro", "OTRA PERSONA"):
            self.assertTrue(any(esperado in a for a in avisos), esperado)
        self.assertNotIn("REVISAR", self.correr("--recientes")[1])


if __name__ == "__main__":
    unittest.main()
