// Votaciones que publica solo la Cámara de Diputados (#195). La corre también la tarea semanal, antes de copiar los datos a main.
import assert from "node:assert/strict";
import { test } from "node:test";
import { filtrar, votoDe } from "../../src/lib/filtroMasVotaciones.js";
import { esLaMisma, masVotaciones, masVotacionesDe, TIPOS, VOTOS } from "../../src/lib/masVotaciones.js";

test("cada planilla cuadra con sus totales y no está repetida", () => {
  const { datos } = masVotaciones();
  assert.ok(datos.votaciones.length >= 1000 && datos.planillas === datos.votaciones.length + datos.excluidas.length);
  assert.equal(new Set(datos.votaciones.map((v) => v.id)).size, datos.votaciones.length);
  for (const v of datos.votaciones)
    for (const k of VOTOS) assert.equal(Object.values(v.votos).filter((x) => x === k).length, v.totales[k], `${v.id} ${k}`);
});

test("se muestran solo las que faltaban, sin controles de quórum, y los años suman lo mismo", () => {
  const { votaciones, porTipo, anios } = masVotaciones();
  assert.ok(votaciones.length > 400);
  for (const v of votaciones) assert.ok(!v.enApi && TIPOS.includes(v.tipo), v.id);
  assert.equal(porTipo.proyecto + porTipo.mocion, votaciones.length);
  assert.equal(anios.reduce((a, x) => a + x.nuevas, 0), votaciones.length);
  for (const a of anios) assert.ok(a.abiertas > 0 && a.abiertas + a.nuevas === a.total, a.anio);
});

test("reconoce una votación que ya llegó a los datos oficiales", () => {
  const planilla = { votos: { 1: "SI", 2: "SI", 3: "NO", 4: "SI" }, proyectos: [10], expedientes: ["D-1"] };
  const oficial = (votos, idProyecto = 99, expediente = "S-9") => ({ votos: new Map(Object.entries(votos)), idProyecto, expediente });
  assert.ok(esLaMisma(planilla, oficial({ 1: "SI", 2: "SI", 3: "NO", 4: "SI" })));
  assert.ok(esLaMisma(planilla, oficial({ 1: "SI", 2: "SI", 3: "SI", 4: "SI" }, 10)));
  assert.ok(esLaMisma(planilla, oficial({ 1: "SI", 2: "SI", 3: "NO" }, 99, "D-1")));
  assert.ok(!esLaMisma(planilla, oficial({ 1: "SI", 2: "SI", 3: "SI", 4: "SI" })));
  assert.ok(!esLaMisma(planilla, oficial({ 1: "NO", 2: "NO", 3: "NO", 4: "SI" }, 10)));
});

test("lo que descarga el navegador cuadra con las planillas", () => {
  const { votaciones, paraNavegador } = masVotaciones();
  const n = paraNavegador();
  assert.equal(n.votaciones.length, votaciones.length);
  const originales = new Map(votaciones.map((v) => [v.id, v]));
  for (const v of n.votaciones) {
    assert.deepEqual(v.votos.map((g) => g.length), VOTOS.map((k) => originales.get(v.id).totales[k]), v.id);
    assert.ok(v.votos.flat().every((i) => n.diputados[i]?.nombre), v.id);
    assert.ok(v.url.startsWith("https://diario-sesiones.diputados.gov.py/"), v.url);
  }
});

test("las de un proyecto tratan solo de ese proyecto", () => {
  const v = masVotaciones().votaciones.find((x) => x.proyectos.length === 1);
  const suyas = masVotacionesDe(v.proyectos[0]);
  assert.ok(suyas.includes(v) && suyas.every((x) => x.proyectos.length === 1 && x.proyectos[0] === v.proyectos[0]));
  assert.deepEqual(masVotacionesDe(-1), []);
});

test("filtros y voto de un diputado", () => {
  const v = (id, tipo, asunto) => ({ id, tipo, asunto, rotulo: null, si: "Aprobación", resultado: "Aprobado", expedientes: ["D-2583000"], fecha: "2025-03-18", votos: [[0], [1], [2]] });
  const lista = [v("a", "proyecto", "Ley de Educación"), v("b", "mocion", "Cierre de debate")];
  assert.deepEqual(filtrar(lista, { tipo: "mocion" }).map((x) => x.id), ["b"]);
  assert.deepEqual(filtrar(lista, { texto: "educacion ley" }).map((x) => x.id), ["a"]);
  assert.equal(filtrar(lista, { texto: "18/03/2025" }).length, 2);
  assert.deepEqual([0, 1, 2, 3].map((k) => votoDe(lista[0], k)), ["SI", "BLANCO", "NO", null]);
});
