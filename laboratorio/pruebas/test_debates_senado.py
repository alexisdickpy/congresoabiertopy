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


class Intervenciones(unittest.TestCase):
    def test_separa_y_deja_afuera_lo_que_no_dice_un_senador(self):
        r = d.intervenciones([
            "SON LAS 10:29 HORAS", "SEÑOR PRESIDENTE: Buenos días.", "Sigue la Presidencia.", "SEÑORA SENADORA YOLANDA PAREDES: Primero.", "", "Segundo.",
            "MURMULLOS EN LA SALA", "SE PROYECTA LO SOLICITADO.", "Tercero.", "APROBADO", "SECRETARIO GENERAL: Lee.", "SEÑOR SENADOR EDGAR LÓPEZ: …",
            "SEÑOR VICEPRESIDENTE PRIMERO: Gracias.", "SEÑOR SENADOR EDGAR LÓPEZ: Sí, el SEÑOR PRESIDENTE lo dijo.",
        ])
        self.assertEqual(r, [("SEÑORA SENADORA YOLANDA PAREDES", "Primero. Segundo. […] Tercero."), ("SEÑOR SENADOR EDGAR LÓPEZ", "Sí, el SEÑOR PRESIDENTE lo dijo.")])

    def test_senadores_con_homonimos_de_apellido(self):
        p = d.senadores()
        ids = [d.buscar(p, f"SEÑORA SENADORA {n}") for n in ("CELESTE AMARILLA VDA. DE BOCCIA", "DIONISIO AMARILLA GUIRLAND", "LÍDER AMARILLA", "LILIAN SAMANIEGO", "ARNALDO SAMANIEGO")]
        self.assertTrue(all(ids))
        self.assertEqual(len(set(ids)), 5)
        self.assertIsNone(d.buscar(p, "SEÑOR SENADOR AMARILLA"))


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
