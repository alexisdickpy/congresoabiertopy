// Asistencia a las sesiones del Senado (#223). Va aparte de la de Diputados: la tarea semanal publica cada archivo si pasa su prueba.
import assert from "node:assert/strict";
import test from "node:test";
import { asistencia, contarEstados, graficosDe, motivoDe } from "../../src/lib/asistencia.js";
import { legisladores } from "../../src/lib/legisladores.js";
import { resumir } from "../../src/lib/personaAsistencia.js";

const a = asistencia("senadores");

test("un solo grupo de sesiones, 45 bancas y quórum de 23", () => {
  assert.deepEqual([a.bancas, a.quorum, a.grupos.map((g) => g.id)], [45, 23, ["comenzaron"]]);
  assert.ok(a.sesiones.length >= 201);
});

test("nadie figura de dos formas en una sesión, y nunca hay más nombres que bancas y reemplazos", () => {
  for (const s of a.sesiones) {
    const todos = [...s.presentes, ...s.ausentes, ...s.contradichos];
    assert.equal(new Set(todos).size, todos.length, s.fecha);
    assert.ok(todos.length >= 30 && todos.length <= 47, `${s.fecha}: ${todos.length}`);
  }
});

test("solo se nombra a senadores", () => {
  const conFicha = new Set(legisladores().flatMap((p) => p.periodos ?? []).map((x) => x.idLegislador ?? x.id));
  assert.ok(a.personas.length >= 45);
  if (conFicha.size) for (const p of a.personas) assert.ok(conFicha.has(p.id), p.nombre);
});

test("el detalle de cada senador da las mismas cifras que las listas", () => {
  const datos = JSON.parse(JSON.stringify(a.paraNavegador()));
  const [g] = a.grupos;
  for (const p of a.personas) {
    const [r] = resumir(datos, p.id);
    const fila = [...g.porAusencias, ...g.bajoMinimo].find((x) => x.id === p.id);
    assert.deepEqual([r.presentes, r.total], [fila?.presentes ?? 0, fila?.total ?? 0], p.nombre);
  }
});

test("el gráfico va por año, del último al primero, y no pierde sesiones", () => {
  const graficos = graficosDe(a.sesiones);
  assert.equal(graficos.reduce((n, g) => n + g.sesiones.length, 0), a.sesiones.length);
  assert.deepEqual(graficos.map((g) => g.anio), [...graficos.map((g) => g.anio)].sort().reverse());
  for (const g of graficos) assert.ok(g.sesiones[0].rotulo && g.sesiones.every((s) => s.fecha.startsWith(g.anio)), g.anio);
});

test("las levantadas por falta de quórum llevan el texto del acta, y las que no comenzaron van aparte (#201)", () => {
  const levantadas = a.sesiones.filter((s) => s.levantada);
  assert.ok(levantadas.length >= 78);
  for (const s of levantadas) assert.match(s.levantada.texto, /(qu|cu)[óo]rum/i, s.fecha);
  assert.equal(graficosDe(a.sesiones).reduce((n, g) => n + g.estados.levantada, 0), levantadas.length);
  const ordinarias = new Set([...a.sesiones, ...a.excluidas].filter((s) => s.tipo === "ORDINARIA").map((s) => s.fecha));
  assert.ok(a.noComenzaron.length >= 5);
  for (const x of a.noComenzaron) assert.ok(!ordinarias.has(x.fecha) && /^(acta|diario)$/.test(x.documento), x.fecha);
});

test("las que no comenzaron se marcan en su fecha sin sumarse a las cuentas (#201)", () => {
  const sin = graficosDe(a.sesiones);
  const con = graficosDe(a.sesiones, a.noComenzaron);
  assert.equal(con.flatMap((g) => g.sesiones).filter((s) => s.sinLista).length, a.noComenzaron.length);
  assert.deepEqual(con.map((g) => [g.total, g.promedio, g.estados]), sin.map((g) => [g.total, g.promedio, g.estados]));
  for (const g of con) assert.deepEqual(g.sesiones.map((s) => s.fecha), g.sesiones.map((s) => s.fecha).sort());
});

test("en Diputados, lo que pasó con el quórum sale del dato oficial de cada sesión (#201)", () => {
  const d = asistencia("diputados");
  const e = contarEstados(d.sesiones);
  assert.equal(e.normal + e.levantada + e.sinQuorum, d.sesiones.length);
  assert.equal(e.sinQuorum, d.grupos.find((g) => g.id === "sinQuorum").cantidad);
  assert.ok(e.levantada >= 61);
  for (const s of d.sesiones) if (s.levantada) assert.ok(s.grupo === "comenzaron" && s.presentes.length >= 1, s.fecha);
});

test("cada motivo del Senado tiene su grupo", () => {
  assert.equal(motivoDe("sin acta publicada"), "sinActa");
  assert.equal(motivoDe("el acta es de otra sesión: dice 4/12"), "deOtra");
  assert.equal(motivoDe("el acta no se puede leer"), "noSeLee");
  assert.equal(motivoDe("el acta no nombra a los presentes"), "noSeLee");
});
