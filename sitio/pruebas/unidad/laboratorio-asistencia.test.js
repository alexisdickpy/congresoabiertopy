// Asistencia a las sesiones de Diputados en el Laboratorio (#200): su propia copia, aparte de la del sitio.
import assert from "node:assert/strict";
import test from "node:test";
import { asistencia, BANCAS, contar, motivoDe, ordenar } from "../../src/laboratorio/asistencia.js";
import { resumir } from "../../src/laboratorio/personaAsistencia.js";

test("se cuentan presencias y ausencias, y los empates van por nombre", () => {
  const cuenta = contar([{ presentes: [1, 2], ausentes: [3] }, { presentes: [1], ausentes: [2, 3] }]);
  assert.deepEqual(cuenta.get(2), { presentes: 1, ausentes: 1, total: 2 });
  const filas = [["Zoe", 1, 2], ["Ana", 2, 4], ["Leo", 3, 4]].map(([nombre, ausentes, total]) => ({ nombre, ausentes, total }));
  assert.deepEqual(ordenar(filas, "ausentes").map((f) => f.nombre), ["Leo", "Ana", "Zoe"]);
});

test("cada planilla nombra una vez a los 80 diputados", () => {
  for (const s of asistencia().sesiones) assert.equal(new Set([...s.presentes, ...s.ausentes]).size, BANCAS, s.id);
});

test("los dos grupos de sesiones no se mezclan", () => {
  const { grupos, sesiones } = asistencia();
  assert.equal(grupos.reduce((n, g) => n + g.cantidad, 0), sesiones.length);
  for (const g of grupos) for (const p of g.porAusencias) assert.ok(p.total >= g.minimo && p.presentes + p.ausentes === p.total, p.nombre);
});

test("el detalle de cada diputado da las mismas cifras que las listas", () => {
  const { grupos, personas, paraNavegador } = asistencia();
  const datos = JSON.parse(JSON.stringify(paraNavegador()));
  for (const p of personas)
    for (const r of resumir(datos, p.id)) {
      const g = grupos.find((x) => x.id === r.grupo);
      const fila = [...g.porAusencias, ...g.bajoMinimo].find((x) => x.id === p.id);
      assert.deepEqual([r.presentes, r.total], [fila?.presentes ?? 0, fila?.total ?? 0], p.nombre);
    }
});

test("cada motivo tiene su grupo", () => {
  assert.equal(motivoDe("la página de la sesión no enlaza una planilla"), "sinEnlace");
  assert.equal(motivoDe("no se pudo descargar"), "noAbre");
  assert.equal(motivoDe("es la misma planilla que la de la sesión X"), "deOtra");
  assert.equal(motivoDe("la planilla dice 2026-11-10 y la sesión es del 2026-11-17"), "deOtra");
  assert.equal(motivoDe("da por ausentes a 3 que votaron en esa sesión"), "votaron");
  assert.equal(motivoDe("nombra a 35 diputados"), "noCuadra");
});
