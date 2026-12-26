// Viajes oficiales (#199).
import assert from "node:assert/strict";
import test from "node:test";
import { contiene, palabrasDe } from "../../src/lib/filtroViajes.js";
import { juntar, mismoViaje, resumir, separarAviso, viajes, viajesDe } from "../../src/lib/viajes.js";
import { desdeAsuncion, graficos, motivoDe, paisesDe, recorrer, ubicar } from "../../src/lib/viajesGraficos.js";
import { textos } from "../textos.js";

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

test("el país y el motivo salen de lo que dice la lista", () => {
  assert.deepEqual(paisesDe("Taiwán (China)"), ["Taiwán"]);
  assert.deepEqual(paisesDe("Paris (Francia) Jerusalen (Israel)"), ["Francia", "Israel"]);
  assert.deepEqual(paisesDe("Washington D.C., EE.UU."), ["Estados Unidos"]);
  assert.equal(motivoDe({ motivo: "Sesión ordinaria del Parlamentodel Mercosur.", tipo: "exterior" }), "parlasur");
  assert.equal(motivoDe({ motivo: "Reunión del PARLATINO" }), "parlamentos");
  assert.equal(motivoDe({ motivo: "Visita oficial" }), "exterior");
  assert.equal(motivoDe({ motivo: "Foro del Parlasur", tipo: "interior" }), "interior");
});

test("las cuentas de los gráficos cierran con las listas y todo destino tiene país", () => {
  for (const c of viajes().camaras) {
    const g = graficos(c);
    const sumar = (x) => Object.values(x).reduce((a, b) => a + b, 0);
    assert.deepEqual(g.sinPais, [], c.id);
    assert.equal(g.total + g.noRealizados + g.repetidos, c.viajes.flatMap((v) => v.viajeros).length);
    assert.equal(sumar(g.motivos), g.total);
    assert.equal(g.personas.reduce((n, p) => n + p.total, 0), g.total);
    assert.ok(g.meses.reduce((n, m) => n + m.total, 0) <= g.total);
    for (const x of [...g.personas, ...g.paises, ...g.meses]) assert.equal(sumar(x.motivos), x.total);
    for (const p of [...g.paises, ...g.personas]) assert.ok(c.viajes.some((v) => contiene(v.clave, palabrasDe(p.nombre))), p.nombre);
  }
});

test("una persona repetida en el mismo viaje cuenta una vez, y el no realizado no cuenta", () => {
  const v = (cambios) => ({ fecha: "2026-03-01", tipo: "exterior", destino: "Lima (Perú)", motivo: "Foro", viajeros: [{ id: "1", nombre: "A" }], ...cambios });
  const g = graficos({ id: "senado", viajes: [v(), v({ motivo: "Foro 2" }), v({ fecha: "2026-05-01" }), v({ viajeros: [{ id: "2", nombre: "B", noRealizado: true }] })] });
  assert.deepEqual([g.total, g.repetidos, g.noRealizados, g.personas.length], [2, 1, 1, 1]);
  assert.deepEqual(g.meses.map((m) => m.total), [1, 0, 1]);
});

test("quienes tienen la misma cantidad comparten el puesto", () => {
  const { personas } = graficos(viajes().camaras[0]);
  assert.equal(personas[0].puesto, 1);
  for (const [i, p] of personas.entries()) if (i) assert.equal(p.puesto, p.total === personas[i - 1].total ? personas[i - 1].puesto : i + 1);
});

test("el mapa respeta la distancia real y no superpone países", () => {
  assert.ok(Math.abs(desdeAsuncion(-34.6, -58.4).km - 1040) < 25);
  for (const c of viajes().camaras) {
    const puntos = ubicar(graficos(c).paises, 185);
    for (const [i, a] of puntos.entries()) {
      assert.ok(Math.abs(Math.hypot(a.x, a.y) - a.d) < 0.01);
      for (const b of puntos.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${a.nombre} y ${b.nombre}`);
    }
  }
});

test("un viaje que está en las dos listas cuenta una vez en la ficha", () => {
  const x = (fecha, hasta, cambios = {}) => ({ paises: ["Uruguay"], motivo: "parlasur", mes: fecha.slice(0, 7), viaje: { fecha, hasta, ...cambios.viaje }, ...cambios.x });
  const senado = x("2024-06-16", "2024-06-18");
  assert.ok(mismoViaje(senado, x("2024-06-17")), "durante el viaje");
  assert.ok(mismoViaje(senado, x("2024-07-01")), "fecha del informe");
  assert.ok(!mismoViaje(senado, x("2024-07-10")) && !mismoViaje(senado, x("2024-06-10")));
  assert.ok(!mismoViaje(senado, x("2024-06-17", undefined, { x: { motivo: "exterior" } })) && !mismoViaje(senado, x("2024-06-17", undefined, { x: { paises: ["Chile"] } })));
  const dudosa = { viaje: { fechaDudosa: true } };
  assert.ok(mismoViaje(x("2023-03-17", "2023-03-18", dudosa), x("2004-03-18", undefined, dudosa)), "las dos con el año mal escrito");
  assert.ok(!mismoViaje(senado, x("2004-06-17", undefined, dudosa)));
  const r = resumir([senado, x("2025-01-01", "2025-01-02")], [x("2024-07-01"), x("2025-05-05", undefined, { x: { paises: ["Chile", "Perú"], motivo: "exterior" } })]);
  assert.deepEqual([r.total, r.dobles, r.repetidos, r.enPaisesRepetidos], [3, 1, ["Uruguay"], 2]);
  assert.deepEqual(r.paises.map((p) => [p.nombre, p.total]), [["Uruguay", 2], ["Chile", 1], ["Perú", 1]]);
});

test("los viajes de cada ficha salen de sus registros en las dos listas", () => {
  const listas = viajes().camaras.map((c) => recorrer(c).lista);
  for (const id of new Set(listas.flat().map((x) => x.persona.id))) {
    const v = viajesDe(id);
    const registros = listas.flat().filter((x) => x.persona.id === id).length;
    assert.equal(v.total + v.dobles, registros, `${id}`);
    assert.equal(v.exterior + v.interior, v.total);
    assert.ok(v.dobles === 0 || v.listas.length === 2, `${id}`);
    assert.ok(v.paises.reduce((n, p) => n + p.total, 0) >= v.exterior);
    assert.ok(v.repetidos.length <= v.paises.length && v.enPaisesRepetidos <= v.total);
  }
  assert.deepEqual([viajesDe(-1).total, viajesDe(-1).paises], [0, []]);
});
