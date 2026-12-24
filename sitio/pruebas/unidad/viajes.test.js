// Viajes oficiales (#199).
import assert from "node:assert/strict";
import test from "node:test";
import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { contiene, palabrasDe } from "../../src/laboratorio/filtroVideos.js";
import { juntar, separarAviso, viajes } from "../../src/laboratorio/viajes.js";

test("el aviso de viaje no realizado se separa del motivo", () => {
  for (const x of ["Sesión del Parlasur. Viaje no realizado", "Sesión del Parlasur. (Viaje no realizado)", "Sesión del Parlasur VIAJE NO REALIZADO.", "Sesión del Parlasur. (Viaje no realizado devolvio la totalidad del viático)"]) {
    assert.deepEqual(separarAviso(x), { motivo: "Sesión del Parlasur", noRealizado: true });
  }
  assert.deepEqual(separarAviso("Sesión del Parlasur."), { motivo: "Sesión del Parlasur.", noRealizado: false });
});

test("solo se juntan personas con las mismas fechas, destino y motivo", () => {
  const r = (id, cambios) => ({ fecha: "2026-03-01", hasta: "2026-03-03", tipo: "exterior", organismo: "CONGRESO NACIONAL", destino: "Lima", motivo: "Foro.", legisladores: [id], informes: [], ...cambios });
  const v = juntar([r(1), r(2, { motivo: "Foro. Viaje no realizado" }), r(3, { hasta: "2026-03-04" }), r(4, { destino: "Quito" })]);
  assert.deepEqual(v.map((x) => x.viajeros.map((p) => [p.id, p.noRealizado])), [[[1, false], [2, true]], [[3, false]], [[4, false]]]);
});

test("ningún registro se pierde al juntar, y cada persona tiene su ficha", () => {
  const { datos, camaras } = viajes();
  const [senado, diputados] = camaras;
  assert.equal(senado.viajes.flatMap((v) => v.viajeros).length, datos.senado.viajes.length);
  assert.equal(diputados.viajes.length, datos.diputados.viajes.length);
  for (const c of camaras) for (const p of c.viajes.flatMap((v) => v.viajeros)) assert.ok(p.url && p.nombre, p.id);
});

test("los ejemplos del buscador encuentran viajes en las dos listas", () => {
  const ejemplos = [...textos.viajes.buscador.ayuda.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
  assert.ok(ejemplos.length > 1);
  for (const c of viajes().camaras) for (const e of ejemplos) assert.ok(c.viajes.some((v) => contiene(v.clave, palabrasDe(e))), `${c.id}: ${e}`);
});

test("todo aviso de viaje no realizado se reconoce", () => {
  for (const v of viajes().camaras[0].viajes) assert.ok(!/no\s+realizado/i.test(v.motivo), v.motivo);
});
