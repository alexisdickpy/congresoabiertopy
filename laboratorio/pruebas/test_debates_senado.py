import tempfile
import unittest
import zipfile
from pathlib import Path

from laboratorio import debates_senado as d

PAGINA = """<span class="x"> ACTA-126749.doc</span><a href="S-27.docx">S-27.docx </a><span> ACTA-126748.pdf</span>
<span class="x"> DIARIO DE SESIONES-127758.docx</span><button onclick="window.open('x')"></button><span> ACTA-126749.doc</span>"""


class Documentos(unittest.TestCase):
    def test_por_clase_y_sin_repetir(self):
        r = d.documentos(PAGINA)
        self.assertEqual(r["DIARIO DE SESIONES"], [d.DESCARGA + "127758"])
        self.assertEqual(set(r), {"ACTA", "DIARIO DE SESIONES"})
        self.assertEqual(r["ACTA"], [d.DESCARGA + "126749", d.DESCARGA + "126748"])
        self.assertEqual(d.documentos("<p>Sin registros</p>"), {})

    def test_word(self):
        with tempfile.TemporaryDirectory() as c:
            a = Path(c) / "a.docx"
            with zipfile.ZipFile(a, "w") as z:
                z.writestr("word/document.xml", '<w:p><w:pPr><w:tabs/></w:pPr><w:r><w:t>SEÑOR SENA</w:t></w:r><w:r w:rsidR="1" w:rsidT="2"><w:t>DOR </w:t></w:r> <w:r><w:t xml:space="preserve">X Y: a &amp; b</w:t></w:r></w:p>'
                           "<w:p><w:r><w:delText>borrado</w:delText><w:t>otra</w:t><w:tab/><w:t>línea</w:t></w:r></w:p>")
            self.assertEqual(d.lineas_de_word(a), ["SEÑOR SENADOR X Y: a & b", "otra línea", ""])


class Lista(unittest.TestCase):
    INICIO = '<input name="jakarta.faces.ViewState" id="x" value="1:2" /><option value="9">2026-2027 (Actual)<option value="8">2022-2023'
    FILA = '<a href="https://silpy.congreso.gov.py/web/sesion/{}" class="x" title="Ir a la Sesión"> 1. SESIÓN {} {}, MIÉRCOLES, 06 DE SEPTIEMBRE DE 2026</a>'

    def pedir(self, trae=1):
        botones = "".join(f'<a id="formMain:j_idt7:{i}:j_idt9">[{n}]</a> {t}' for i, (n, t) in enumerate([(1, "ORDINARIA"), (trae, "EXTRAORDINARIA"), (0, "PREPARATORIA"), (4, "COMISION PERMANENTE")]))
        estado = '<input name="jakarta.faces.ViewState" id="x" value="3:4" />'
        def pedir(ruta, datos=None):
            if not datos:
                return self.INICIO
            self.assertEqual(datos["formMain:idPeriodoParlamentario_input"], "9")
            extra = "formMain:j_idt7:1:j_idt9" in datos
            return estado + botones + self.FILA.format(*((12, "EXTRAORDINARIA", 2) if extra else (11, "ORDINARIA", 1)))
        return pedir

    def test_los_dos_tipos_y_solo_el_periodo(self):
        r = d.listar(2023, self.pedir())
        self.assertEqual([(x["id"], x["numero"], x["tipo"], x["fecha"]) for x in r], [(11, 1, "ORDINARIA", "2026-09-06"), (12, 2, "EXTRAORDINARIA", "2026-09-06")])

    def test_falla_si_trae_menos_de_las_que_anuncia(self):
        with self.assertRaises(ValueError):
            d.listar(2023, self.pedir(trae=2))


class Intervenciones(unittest.TestCase):
    def test_separa_y_deja_afuera_lo_que_no_dice_un_senador(self):
        r = d.intervenciones([
            "SON LAS 10:29 HORAS", "SEÑOR PRESIDENTE: Buenos días.", "Sigue la Presidencia.", "SEÑORA SENADORA YOLANDA PAREDES: Primero.", "", "Segundo.",
            "MURMULLOS EN LA SALA", "SE PROYECTA LO SOLICITADO.", "Tercero.", "APROBADO", "SECRETARIO GENERAL: Lee.", "SEÑOR SENADOR EDGAR LÓPEZ: …",
            "SEÑOR VICEPRESIDENTE PRIMERO: Gracias.", "SEÑOR SENADOR EDGAR LÓPEZ: Sí, el SEÑOR PRESIDENTE lo dijo.",
        ])
        self.assertEqual(r, [("SEÑORA SENADORA YOLANDA PAREDES", "Primero. Segundo. […] Tercero."), ("SEÑOR SENADOR EDGAR LÓPEZ", "Sí, el SEÑOR PRESIDENTE lo dijo.")])

    def test_encabezados_irregulares(self):
        r = d.intervenciones([
            "SEÑOR SENADOR EDGAR LÓPEZ: Uno.", "SEÑOR VICEPRESIDENTE PRIMERO Gracias, señor senador.", "SEÑOR SENADOR EDGAR LÓPEZ. ¿Dos?", "SECRETAROI GENERAL: Lee.",
            "SEÑOR SENADOR EDGAR LÓPEZ: Tres.", "SEÑOR PRESIDENTE DE LA COMISIÓN DE LEGISLACIÓN, CODIFICACIÓN, JUSTICIA Y TRABAJO: Cuatro.", "SEÑOR PRESIDENTE A consideración.", "SEÑORA SENADORA CELESTE AMARILLA VDA. DE BOCCIA. Y sí.",
        ])
        self.assertEqual(r, [("SEÑOR SENADOR EDGAR LÓPEZ", "Uno."), ("SEÑOR SENADOR EDGAR LÓPEZ", "¿Dos?"), ("SEÑOR SENADOR EDGAR LÓPEZ", "Tres."),
                             ("SEÑOR PRESIDENTE DE LA COMISIÓN DE LEGISLACIÓN, CODIFICACIÓN, JUSTICIA Y TRABAJO", "Cuatro."), ("SEÑORA SENADORA CELESTE AMARILLA VDA. DE BOCCIA", "Y sí.")])

    def test_senadores_con_homonimos_de_apellido(self):
        p = d.senadores()
        ids = [p.buscar(f"SEÑORA SENADORA {n}") for n in ("CELESTE AMARILLA VDA. DE BOCCIA", "DIONISIO AMARILLA GUIRLAND", "LÍDER AMARILLA", "LILIAN SAMANIEGO", "ARNALDO SAMANIEGO")]
        self.assertTrue(all(ids))
        self.assertEqual(len(set(ids)), 5)
        self.assertIsNone(p.buscar("SEÑOR SENADOR AMARILLA"))
        self.assertIsNotNone(p.buscar("SEÑOR SENADOR DIONISIO AMARILLA"))
        self.assertIsNotNone(p.buscar("SEÑOR SENADOR BASILIO NÚNEZ"))
        self.assertIsNone(p.buscar("SEÑOR DIPUTADO DIONISIO AMARILLA"))


class Quorum(unittest.TestCase):
    def test_solo_si_la_frase_dice_que_se_levanto_por_eso(self):
        si = ["Se vota. En eso la Presidencia se percata de la falta del quorum correspondiente y decide levantar la Sesión siendo las dieciséis horas.",
              "Hacemos el control de cuórum. No tenemos el cuórum correspondiente, se levanta la sesión siendo las dieciséis horas."]
        no = ["Habiendo el cuórum correspondiente, damos inicio.", "Vamos a hacer el control de quórum. Al no haber más puntos, se levanta la sesión.",
              "Casi se queda sin cuórum la sesión.", "No hay más oradores y se levanta la sesión."]
        for t in si:
            self.assertRegex(d.sin_quorum(t), "levanta")
        for t in no:
            self.assertIsNone(d.sin_quorum(t), t)


if __name__ == "__main__":
    unittest.main()
