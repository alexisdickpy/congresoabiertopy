// Pruebas de "Quiénes apoyaron al Ejecutivo" (lib/apoyo.js y lib/racimo.js, #163).
import assert from "node:assert/strict";
import { test } from "node:test";
import { apoyo, CONSOLIDADO, dividida, esDeAprobacion, gobiernoDe, grupoDe, MINIMO_VOTACIONES, minimoDe } from "../../src/lib/apoyo.js";
import { fuente } from "../../src/lib/datos.js";
import { contorno, racimo } from "../../src/lib/racimo.js";

const PERIODO = "2023-2028";
const votacion = (camara, descripcion, observacion = "", etapa = "Primer trámite constitucional") => ({ descripcion, observacion, tramitacion: { camaraTramite: `CAMARA DE ${camara}`, descripcionEtapa: etapa } });

test("gobierno según la fecha de ingreso del pedido, sin el anterior al 15/08/2023", () => {
  assert.equal(gobiernoDe("2023-08-14"), null);
  assert.equal(gobiernoDe("2023-08-15"), "pena");
  assert.equal(gobiernoDe("2026-11-05"), "pena");
  assert.equal(gobiernoDe("2026-11-06"), "alliana");
  assert.equal(gobiernoDe(undefined), null);
});

test("solo entran las votaciones en que SI es aceptar el pedido", () => {
  const senado = (t, o, e) => esDeAprobacion(votacion("SENADORES", `La Presidencia somete a votación electrónica ${t}`, o, e));
  for (const t of ["el proyecto de Ley", "el proyecto de Ley en general con modificaciones.", "la aprobación del Acuerdo Constitucional correspondiente.", "el acuerdo correspondiente.", "el pedido de Acuerdo Constitucional del Poder Ejecutivo. (Señor X)", "el Capítulo 2"]) assert.ok(senado(t), t);
  for (const t of ["la moción del Senador X - por la postergación por 15 días", "las modificaciones sugeridas por la Comisión de Legislación.", "el presupuesto asignado para la Justicia Electoral.", "la Reconsideración del Articulo 79", "los dictámenes de la Comisión"]) assert.ok(!senado(t), t);
  assert.ok(!senado("el proyecto de Ley", "SI = Dictamen en mayoría NO = Dictamen en minoría"));
  assert.ok(!senado("el proyecto de Ley", "", "Tercer trámite constitucional"));
  const diputados = (o) => esDeAprobacion(votacion("DIPUTADOS", "Consideración del Proyecto de Ley", o));
  assert.ok(diputados("(Si) Aprobación en general (No) Rechazo") && diputados("Si: Aprobación No: Rechazo"));
  assert.ok(!diputados("(Si) Dictamen de Comisión (No) Agregado") && !diputados("(Si) Aprobación de las Modificaciones (No) Ratificación") && !diputados("Resultado: Se aprueba la destitución"));
});

test("votación dividida: al menos 10 % de los emitidos fuera de la opción más votada, sin contar ausencias", () => {
  const votos = (si, otros) => [...Array(si).fill("SI"), ...otros];
  assert.ok(dividida(votos(9, ["NO"])) && dividida(votos(9, ["ABSTENCIÓN/BLANCO"])));
  assert.ok(!dividida(votos(10, ["NO"])) && !dividida(votos(5, Array(20).fill("AUSENTE"))) && !dividida([]));
});

test("grupos: 3 de cada 4 o más, 1 de cada 4 o menos y el resto", () => {
  assert.deepEqual([[3, 4], [4, 4], [2, 4], [1, 4], [0, 4], [74, 100], [26, 100]].map(([a, b]) => grupoDe(a, b)), [0, 0, 1, 2, 2, 1, 1]);
  assert.deepEqual([5, 8, 14, 24].map(minimoDe), [4, 4, 5, 8]);
});

test("las cifras salen de votos.csv: cada persona está en un grupo o queda fuera, y las cámaras no se mezclan", () => {
  const votos = Map.groupBy(fuente(PERIODO, "votos.csv"), (v) => Number(v.idVotacion));
  const porId = new Map(fuente(PERIODO, "votaciones.json").map((v) => [v.idVotacion, v]));
  const { camaras } = apoyo(PERIODO);
  assert.deepEqual(camaras.map((c) => c.camara), ["CAMARA DE SENADORES", "CAMARA DE DIPUTADOS"]);
  for (const c of camaras) {
    for (const v of c.votaciones) {
      const oficial = porId.get(v.id);
      assert.equal(oficial.tramitacion.camaraTramite, c.camara);
      assert.equal(oficial.proyecto.iniciativa, "PODER EJECUTIVO");
      assert.ok(v.titulo && v.url && v.fecha && v.tipo !== "otro", `${v.id}`);
    }
    // Un pedido cuenta una vez por día.
    const claves = c.votaciones.map((v) => `${porId.get(v.id).proyecto.idProyecto}|${v.fechaIso}`);
    assert.equal(new Set(claves).size, claves.length);
    const [todo, ...porGobierno] = c.vistas;
    assert.equal(todo.gobierno, CONSOLIDADO);
    assert.equal(porGobierno.reduce((n, v) => n + v.votaciones.length, 0), todo.votaciones.length);
    for (const v of c.vistas) {
      if (v.votaciones.length < MINIMO_VOTACIONES) {
        assert.equal(v.grupos.flat().length, 0);
        continue;
      }
      const enGrupos = v.grupos.flat();
      assert.equal(new Set(enGrupos).size, enGrupos.length);
      c.personas.forEach((p, n) => {
        const suyos = v.votaciones.flatMap((k) => votos.get(c.votaciones[k].id).filter((x) => Number(x.idLegislador) === p.id).map((x) => x.sentidoVotacion));
        const si = suyos.filter((s) => s === "SI").length;
        const emitidos = suyos.filter((s) => s === "SI" || s === "NO" || s === "ABSTENCIÓN/BLANCO").length;
        assert.deepEqual([v.cuentas[n].aFavor, v.cuentas[n].emitidos], [si, emitidos], p.nombre);
        const grupo = v.grupos.findIndex((g) => g.includes(n));
        assert.equal(grupo, emitidos >= v.minimo ? (4 * si >= 3 * emitidos ? 0 : 4 * si <= emitidos ? 2 : 1) : -1, p.nombre);
        // Nadie que figure en una lista desaparece: o está en un grupo o está aparte.
        assert.equal(v.fuera.includes(n), suyos.length > 0 && grupo === -1, p.nombre);
      });
    }
  }
});

test("racimo: un lugar por foto, sin que se tapen, y el contorno las rodea", () => {
  for (const cantidad of [1, 2, 12, 51]) {
    const r = racimo(cantidad, 40, 1);
    assert.equal(r.lugares.length, cantidad);
    r.lugares.forEach(([x, y], a) => r.lugares.slice(a + 1).forEach(([x2, y2]) => assert.ok(Math.hypot(x - x2, y - y2) >= 40)));
    assert.match(contorno(r.lugares, r.margen), /^M[\d. L-]+Z$/);
  }
  assert.deepEqual(racimo(0, 40, 1).lugares, []);
});
