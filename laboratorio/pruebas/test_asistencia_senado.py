import json
import unittest

from laboratorio import asistencia_senado as a
from laboratorio.debates_senado import Senadores

GENTE = [("JUAN", "AFARA MACIEL"), ("LILIAN GRACIELA", "SAMANIEGO GONZÁLEZ"), ("ARNALDO", "SAMANIEGO GONZÁLEZ"), ("COLYM GREGORIO", "SOROKA BENÍTEZ"),
         ("CELESTE JOSEFINA", "AMARILLA VDA. DE BOCCIA"), ("DIONISIO OSWALDO", "AMARILLA GUIRLAND"), ("OSCAR RUBÉN", "SALOMÓN FERNÁNDEZ")]
PERSONAS = Senadores([{"idLegislador": n, "nombres": x, "apellidos": y, "camaraParlamentario": "CAMARA DE SENADORES"} for n, (x, y) in enumerate(GENTE, 1)])
SESION = {"fecha": "2023-06-22"}


def acta(presentes, *ausentes, dia="veintidós"):
    return ["SESIÓN ORDINARIA", "ACTA Nº 2", f"En la ciudad de Asunción, a los {dia} días del mes de junio del año dos mil veintitrés, se reúne la Cámara de Senadores, "
            f"bajo la Presidencia del señor Senador Oscar R. Salomón F., con la asistencia de los señores Senadores: {presentes}", *ausentes, "Punto B: Asuntos Entrados."]


class Acta(unittest.TestCase):
    def test_presentes_ausentes_y_quien_preside(self):
        d, motivo = a.leer(acta("Juan Afara, Celeste Amarilla Vda. de Boccia y Dionisio Amarilla.", "Ausentes con Aviso los señores senadores; Lilian Samaniego y Colym Soroka."), SESION, PERSONAS)
        self.assertIsNone(motivo)
        self.assertEqual((d["presentes"], d["conAviso"], d["otrosAusentes"], d["sinUnir"]), ([1, 5, 6, 7], [2, 4], [], []))

    def test_otras_formas_de_nombrar_ausentes(self):
        for linea, clave in (("Ausente con aviso: el señor senador Juan Afara.", "conAviso"), ("Se encuentran ausentes con aviso, los señores senadores: Juan Afara.", "conAviso"),
                             ("Se encuentra ausente: el señor senador Juan Afara.", "otrosAusentes")):
            d, _ = a.leer(acta("Colym Soroka y Dionisio Amarilla.", linea), SESION, PERSONAS)
            self.assertEqual(d[clave], [1], linea)

    def test_lista_cortada_en_dos_renglones(self):
        d, _ = a.leer(acta("Dionisio Amarilla y Celeste Amarilla,", "Se encuentran ausentes con aviso, los señores senadores: Juan Afara,", "Lilian Samaniego, Colym Soroka."), SESION, PERSONAS)
        self.assertEqual((d["presentes"], d["conAviso"]), ([5, 6, 7], [1, 2, 4]))

    def test_en_las_dos_listas_no_cuenta(self):
        d, _ = a.leer(acta("Juan Afara, Colym Soroka y Arnaldo Samaniego.", "Ausentes con Aviso los señores senadores; Arnaldo Samaniego."), SESION, PERSONAS)
        self.assertEqual((d["contradichos"], d["conAviso"]), ([3], []))
        self.assertNotIn(3, d["presentes"])

    def test_nombres_pegados_dudosos_y_ajenos(self):
        self.assertEqual(a.separar("Lilian Samaniego Colym Soroka", PERSONAS), ([2, 4], []))
        self.assertEqual(a.separar("Juan AfaraColym Soroka", PERSONAS), ([1, 4], []))
        self.assertEqual(a.separar("Samaniego y Pedro Afara", PERSONAS), ([], ["Samaniego", "Pedro Afara"]))

    def test_levantada_por_falta_de_quorum(self):
        for linea, hora in (
            ("Expone. Antes de pasar al siguiente punto, la Presidencia se percata de la falta del quorum correspondiente y decide levantar la sesión siendo las dieciséis horas con cinco minutos. -", "16:05"),
            ("La Presidencia constata la falta de quórum y levanta la sesión a las nueve horas y cincuenta y seis minutos.", "09:56"),
            ("Se verifica la falta de quórum. Siendo las catorce horas con veintiséis minutos, se levanta la sesión.", "14:26"),
            ("Agotado el tiempo, siendo las quince horas con cinco minutos y no habiendo quórum, la sesión no se reanuda.", "15:05"),
            ("la Presidencia se percata e a falta del quorum correspondiente y decide levantar la Sesión siendo las trece horas.", "13:00"),
        ):
            self.assertEqual(a.levantada(["Punto A", linea])["hora"], hora, linea)
        self.assertTrue(a.levantada(["Expone. La Presidencia constata la falta de quórum y levanta la sesión."])["texto"].startswith("La Presidencia"))
        for linea in ("Reflexiona sobre la falta de quórum en las sesiones.", "No habiendo más puntos, se levanta la sesión siendo las trece horas.", "La Sesión Ordinaria que no fue realizada, por la falta del quórum correspondiente."):
            self.assertIsNone(a.levantada([linea]), linea)

    def test_acta_en_pdf(self):
        texto = "\n".join(x.replace(" ", "\n", 3) + "\n" for x in acta("Juan Afara y Colym Soroka.", "Ausente con Aviso el señor senador; Dionisio Amarilla."))
        d, _ = a.leer(a.parrafos(texto), SESION, PERSONAS)
        self.assertEqual((d["presentes"], d["conAviso"]), ([1, 4, 7], [6]))

    def test_acta_de_otra_fecha_o_sin_lista(self):
        self.assertIn(a.DE_OTRA, a.leer(acta("Juan Afara.", dia="veintitrés"), SESION, PERSONAS)[1])
        self.assertEqual(a.leer(["ACTA Nº 3", "Punto A"], SESION, PERSONAS)[1], a.SIN_LISTA)


class Archivo(unittest.TestCase):
    def test_nadie_figura_de_dos_formas(self):
        datos = json.loads(a.SALIDA.read_text("utf-8"))
        ids = [x["sesion"] for x in datos["sesiones"] + datos["excluidas"]]
        self.assertEqual(len(ids), len(set(ids)))
        for s in datos["sesiones"]:
            todos = s["presentes"] + s["conAviso"] + s["otrosAusentes"] + s["contradichos"]
            self.assertEqual(len(todos), len(set(todos)), s["fecha"])
            self.assertTrue(30 <= len(todos) <= 47, f"{s['fecha']}: {len(todos)}")

    def test_sin_quorum(self):
        datos = json.loads(a.SALIDA.read_text("utf-8"))
        suyas = [s["sinQuorum"] for s in datos["sesiones"] if s["sinQuorum"]]
        self.assertGreaterEqual(len(suyas), 60)
        for x in suyas:
            self.assertRegex(x["hora"], r"^([01]\d|2[0-3]):[0-5]\d$")
        ordinarias = {s["fecha"] for s in datos["sesiones"] + datos["excluidas"] if s["tipo"] == "ORDINARIA"}
        self.assertFalse(ordinarias & {x["fecha"] for x in datos["noComenzaron"]})


if __name__ == "__main__":
    unittest.main()
