import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from laboratorio import renovacion, tarea_senado
from laboratorio import videos as v

ACTAS = """<a target="new" href="https://silpy.congreso.gov.py/sesion/9" title="ORDINARIA 211" class="x">1. ORDINARIA 211</a>
<span>Fecha: 16/12/2026 Hora: 09:00-00:00</span> <a href="https://silpy.congreso.gov.py/sesion/9/tab/2">Acta</a>
<a target="new" href="https://silpy.congreso.gov.py/sesion/8" title="EXTRAORDINARIA 210" class="x">2.</a>
<span>Fecha: 09/12/2026 Hora: 17:58-18:17</span>"""


class Titulos(unittest.TestCase):
    def test_formato(self):
        casos = {
            "2026 12 16 SO211": ("2026-12-16", "ORDINARIA", 211),
            "2026 11 26 SE205 PGN": ("2026-11-26", "EXTRAORDINARIA", 205),
            "2023-07-06 so 02": ("2023-07-06", "ORDINARIA", 2),
            "2025 09 10  SO(130)": ("2025-09-10", "ORDINARIA", 130),
            "2026 11 05 SC RENUNCIA": None,
            "2026 11 06 JURAMENTO": None,
            "Sesión del 16/12/2026": None,
            "2026 11 06 SOLEMNE 3": None,
        }
        for titulo, esperado in casos.items():
            self.assertEqual(v.leer_titulo(titulo), esperado, titulo)


class Sesiones(unittest.TestCase):
    def test_actas(self):
        s = v.leer_actas(ACTAS)
        self.assertEqual(s[211], {"numero": 211, "fecha": "2026-12-16", "tipo": "ORDINARIA", "inicio": "09:00", "fin": None, "url": "https://silpy.congreso.gov.py/sesion/9"})
        self.assertEqual((s[210]["tipo"], s[210]["fin"]), ("EXTRAORDINARIA", "18:17"))

    def test_fuentes_que_no_coinciden_detienen(self):
        s = v.leer_actas(ACTAS)
        self.assertEqual(v.reunir(s, {}), s)
        with self.assertRaises(ValueError):
            v.reunir(s, {211: {**s[211], "tipo": "EXTRAORDINARIA"}})


class Unir(unittest.TestCase):
    def test_solo_si_coincide_todo(self):
        videos = [("b", "2026 12 16 SO211 parte 2"), ("a", "2026 12 16 SO211"), ("c", "2026 12 09 SO210"), ("d", "2026 12 10 SE210"),
                  ("e", "2026 12 09 SE300"), ("f", "2026 11 06 JURAMENTO"), ("g", "2020 01 01 SO5")]
        unidas, sueltos = v.unir(videos, v.leer_actas(ACTAS))
        self.assertEqual([(s["numero"], s["videos"]) for s in unidas], [(211, ["a", "b"])])
        self.assertEqual({x["id"]: x["motivo"] for x in sueltos}, {"c": "no coincide", "d": "no coincide", "e": "sin sesión", "f": "formato"})


    def test_las_tramitaciones_confirman_fecha_y_numero(self):
        t = lambda fecha, n, camara="CAMARA DE SENADORES": {"tramitacion": {"camaraTramite": camara, "numeroSesion": n, "_propio": {"fechaTramite": fecha}}}
        tramitadas = v.confirmadas([t("2025-04-02", "101"), t("2025-04-09", "102", "CAMARA DE DIPUTADOS"), t("2025-04-02", "")])
        unidas, sueltos = v.unir([("a", "2025 04 02 SO101"), ("b", "2025 04 09 SO102"), ("c", "2025 04 03 SO101")], v.leer_actas(ACTAS), tramitadas)
        self.assertEqual([(s["numero"], s["tipoDelTitulo"], s["videos"]) for s in unidas], [(101, True, ["a"])])
        self.assertEqual([(x["id"], x["motivo"]) for x in sueltos], [("b", "sin sesión"), ("c", "no coincide")])


def acta(n, dia, tipo="ORDINARIA"):
    return (f'<a target="new" href="https://silpy.congreso.gov.py/sesion/{n}" title="{tipo} {n}" class="x">x</a>'
            f"<span>Fecha: {dia:02}/12/2026 Hora: 09:00-10:00</span>")


class Renovar(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raiz = Path(t.name)
        for nombre, dato in {"votaciones": [], "decisiones-plenario": {"decisiones": []}, "tramitaciones": []}.items():
            (self.raiz / f"{nombre}.json").write_text(json.dumps(dato), "utf-8")
        self.actas = "".join(acta(n, n) for n in range(1, 21))
        self.videos = [(f"video{n}", f"2026 12 {n:02} SO{n}") for n in range(20, 0, -1)]
        self.pedir = mock.Mock(side_effect=lambda clave: self.videos)
        self.bajar = mock.Mock(side_effect=lambda *a: self.actas)
        for parche in (mock.patch.object(v, "DATOS", self.raiz), mock.patch.object(v, "pedir_videos", self.pedir), mock.patch.object(v, "bajar_lista", self.bajar),
                       mock.patch.dict("os.environ", {"YOUTUBE_CLAVE": "secreta"})):
            parche.start()
            self.addCleanup(parche.stop)

    def correr(self):
        texto, archivo = io.StringIO(), self.raiz / "videos.json"
        with contextlib.redirect_stdout(texto):
            codigo = renovacion.ejecutar("videos", archivo, v.renovar, [str(self.raiz / "c")])
        self.assertNotIn("secreta", texto.getvalue())
        return codigo, texto.getvalue(), json.loads(archivo.read_text("utf-8")) if archivo.exists() else None

    def test_una_sesion_que_sale_de_las_actas_se_conserva(self):
        codigo, _, antes = self.correr()
        self.assertEqual((codigo, len(antes["sesiones"])), (0, 20))
        self.actas = "".join(acta(n, n) for n in range(2, 22))
        self.videos.insert(0, ("nuevo", "2026 12 21 SO21"))
        codigo, _, ahora = self.correr()
        self.assertEqual((codigo, ahora["sesiones"][:20], ahora["sesiones"][20]["videos"]), (0, antes["sesiones"], ["nuevo"]))

    def test_una_correccion_de_las_actas_vale_mas_que_la_copia(self):
        self.correr()
        self.actas = self.actas.replace('"ORDINARIA 20"', '"EXTRAORDINARIA 20"')
        codigo, texto, ahora = self.correr()
        self.assertEqual((codigo, len(ahora["sesiones"]), ahora["sinUnir"][0]["motivo"]), (0, 19, "no coincide"))
        self.assertIn("REVISAR", texto)
        self.assertNotIn("REVISAR", self.correr()[1])

    def test_fuente_caida_vacia_o_incompleta_conserva_la_copia(self):
        _, _, antes = self.correr()
        videos, actas = self.videos, self.actas
        for caso in ("actas caídas", "actas vacías", "YouTube falla", "YouTube vacío", "lista cortada", "sin clave"):
            with self.subTest(caso):
                self.videos, self.actas = videos, actas
                falla = lambda *a: (_ for _ in ()).throw(RuntimeError("no responde"))
                self.bajar.side_effect = falla if caso == "actas caídas" else lambda *a: self.actas
                self.pedir.side_effect = falla if caso == "YouTube falla" else lambda c: self.videos
                self.actas = "" if caso == "actas vacías" else actas
                self.videos = {"YouTube vacío": [], "lista cortada": videos[:18]}.get(caso, videos)
                with mock.patch.dict("os.environ", {"YOUTUBE_CLAVE": "" if caso == "sin clave" else "secreta"}):
                    self.assertEqual(self.correr()[::2], (1, antes))


class Tarea(unittest.TestCase):
    def test_una_lectura_que_falla_no_frena_a_las_otras(self):
        ordenes = []

        def correr(*orden):
            ordenes.append(orden)
            if "laboratorio.viajes" in orden:
                raise RuntimeError("el Senado no responde")
            return "Videos: bien" if "laboratorio.videos" in orden else "M x" if "status" in orden else ""

        with mock.patch.object(tarea_senado, "correr", correr), mock.patch.object(tarea_senado.subprocess, "run", return_value=mock.Mock(returncode=0)):
            texto, fallo = tarea_senado.actualizar()
        self.assertTrue(fallo and "el Senado no responde" in texto and "Videos: bien" in texto)
        self.assertEqual([o[-1] for o in ordenes if "commit" in o], ["laboratorio/datos/videos-senado.json", "laboratorio/datos/videos-diputados.json", "laboratorio/datos/salarios.json", "laboratorio/datos/declaraciones.json"])
        self.assertIn(("git", "checkout", "--", "laboratorio/datos/viajes.json"), ordenes)
        self.assertIn("push", ordenes[-1])


class Archivo(unittest.TestCase):
    def test_sin_repetidos(self):
        d = json.loads(v.SALIDA.read_text("utf-8"))
        ids = [i for s in d["sesiones"] for i in s["videos"]] + [x["id"] for x in d["sinUnir"]]
        self.assertEqual(len(ids), len(set(ids)))
        for i in ids:
            self.assertRegex(i, r"^[\w-]{11}$")


if __name__ == "__main__":
    unittest.main()
