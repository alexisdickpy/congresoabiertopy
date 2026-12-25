// Pruebas de las Estadísticas (lib/estadisticas.js) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { afiliaciones, fuente } from "../../src/lib/datos.js";
import { estadisticas } from "../../src/lib/estadisticas.js";
import { partidoUnificado, siglaDe } from "../../src/lib/partidos.js";

const PERIODO = "2023-2028";

/** Partido de cada sigla: dos textos oficiales del mismo partido pueden tener siglas distintas. */
const deSigla = {};

/** Recuento propio, ley por ley: número de ley → partidos unificados con algún autor en cualquiera de sus proyectos. */
function partidosPorLey() {
  const cambios = Object.fromEntries(afiliaciones().map((a) => [`${a.idLegislador}|${a.partidoOficial}`, a.partidoActual]));
  const autores = fuente(PERIODO, "autores.json");
  const leyes = {};
  for (const l of fuente(PERIODO, "leyes.json")) {
    const ley = (leyes[l.numeroLey] ??= { proyectos: 0, partidos: new Set() });
    ley.proyectos++;
    for (const { legislador: x } of autores.filter((a) => a.legislador && a.idProyecto === l.proyecto?.idProyecto)) {
      const partido = cambios[`${x.idLegislador}|${x.partidoPolitico}`] ?? x.partidoPolitico;
      if (partido) ley.partidos.add((deSigla[siglaDe(partido)] = partidoUnificado(partido).id));
    }
  }
  return leyes;
}

test("una ley que reúne varios proyectos cuenta una vez por cada partido con autores en cualquiera de ellos (#191)", () => {
  const leyes = partidosPorLey();
  const esperado = {};
  for (const { partidos } of Object.values(leyes)) for (const id of partidos) esperado[id] = (esperado[id] ?? 0) + 1;
  const e = estadisticas(PERIODO);
  assert.deepEqual(Object.fromEntries(e.leyesPorPartido.map((p) => [deSigla[p.texto], p.cantidad])), esperado);
  assert.ok(Object.values(leyes).some((l) => l.proyectos > 1), "Ninguna ley reúne varios proyectos: la prueba no comprueba nada");
  // La 7508 reúne dos proyectos con un autor cada uno, los dos del PLRA; la 7751, autores de dos partidos y uno del Ejecutivo.
  assert.deepEqual([...leyes["7508"].partidos], [deSigla.PLRA]);
  assert.equal(leyes["7751"].partidos.size, 2);
});

test("el total de leyes es uno por número, y ningún partido lo supera", () => {
  const e = estadisticas(PERIODO);
  const total = new Set(fuente(PERIODO, "leyes.json").map((l) => l.numeroLey)).size;
  assert.equal(e.leyes, total);
  for (const lista of [e.leyesPorAnio, e.iniciativas]) assert.equal(lista.reduce((s, x) => s + x.cantidad, 0), total);
  for (const p of e.leyesPorPartido) assert.ok(p.cantidad <= total, p.texto);
});
