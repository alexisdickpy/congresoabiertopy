// Pruebas de la composición por bancada (lib/bancadas.js, #183) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { OTROS, VARIOS, composicionPorBancada, gruposDeBancadas } from "../../src/lib/bancadas.js";
import { afiliaciones, fuente } from "../../src/lib/datos.js";
import { clasePartido, partidoUnificado } from "../../src/lib/partidos.js";
import { composicion } from "../../src/lib/portada.js";

const PERIODO = "2023-2028";
const oficiales = fuente(PERIODO, "legisladores.json").filter((l) => l._propio.vigente && l.tipoParlamentario !== "VITALICIO");
const texto = (t) => String(t ?? "").trim() || null;

/** Una fila mínima de lib/legisladores.js. */
const persona = (nombre, bancada, partido) => ({ nombre, url: `/${nombre}/`, bancada, partidoActual: partido, partidoUnificado: partidoUnificado(partido) });
const ANR = "Asociación Nacional Republicana ANR";
const PLRA = "Partido Liberal Radical Auténtico PLRA";
const PEN = "Partido Encuentro Nacional PEN";

test("cada bancada tiene su nombre oficial y la cantidad de legisladores.json, y no falta ni sobra ninguna", () => {
  for (const c of composicionPorBancada(PERIODO)) {
    const esperado = {};
    for (const l of oficiales.filter((x) => x.camaraParlamentario === c.camara)) {
      const b = texto(l.bancada);
      esperado[b] = (esperado[b] ?? 0) + 1;
    }
    const obtenido = {};
    for (const x of c.grupos.flatMap((g) => g.filas)) {
      assert.ok(x.nombre === null || !(x.nombre in obtenido), `Bancada repetida: ${x.nombre}`);
      assert.equal(x.integrantes.length, x.cantidad, x.nombre);
      obtenido[x.nombre] = (obtenido[x.nombre] ?? 0) + x.cantidad;
    }
    assert.deepEqual(obtenido, esperado, c.camara);
    assert.equal(c.sinBancada, esperado.null ?? 0);
    assert.equal(c.bancadas, Object.keys(esperado).filter((b) => b !== "null").length);
    assert.equal(c.deUnaPersona, Object.entries(esperado).filter(([b, n]) => b !== "null" && n === 1).length);
  }
});

test("suman los legisladores de la composición por partido, cámara por cámara", () => {
  const porPartido = composicion(PERIODO);
  composicionPorBancada(PERIODO).forEach((c, n) => {
    const personas = c.grupos.flatMap((g) => g.filas.flatMap((x) => x.integrantes));
    assert.equal(c.camara, porPartido[n].camara);
    assert.equal(c.total, porPartido[n].total);
    assert.deepEqual(personas.map((p) => p.url).sort(), porPartido[n].asientos.map((a) => a.ficha).sort());
    // El mismo color que en la composición.
    const colores = new Map(porPartido[n].asientos.map((a) => [a.ficha, a.clase]));
    for (const p of personas) assert.equal(p.clase, colores.get(p.url), p.nombre);
  });
});

test("el partido es el actual y la bancada, la oficial", () => {
  const personas = composicionPorBancada(PERIODO).flatMap((c) => c.grupos.flatMap((g) => g.filas.flatMap((x) => x.integrantes.map((p) => ({ ...p, bancada: x.nombre })))));
  for (const a of afiliaciones()) {
    const l = oficiales.find((x) => x.idLegislador === a.idLegislador && x.partidoPolitico === a.partidoOficial);
    if (!l) continue;
    const suyas = personas.filter((p) => p.bancada === texto(l.bancada) && p.clase === clasePartido(a.partidoActual));
    assert.ok(suyas.some((p) => p.nombre.includes(l.apellidos.trim().split(" ")[0])), l.apellidos);
  }
});

test("grupos: partidos con varias filas, bancadas de varios partidos y el resto al final", () => {
  const grupos = gruposDeBancadas([
    persona("a", "PLRA A", PLRA),
    persona("b", "ANR B", ANR),
    persona("c", "ANR A", ANR),
    persona("d", "ANR A", ANR),
    persona("e", null, ANR),
    persona("f", "PLRA B", PLRA),
    persona("g", "MIXTA", PEN),
    persona("h", "MIXTA", ANR),
    persona("i", "MIXTA", ANR),
    persona("j", "PEN", PEN),
    persona("k", null, null),
  ]);
  assert.deepEqual(
    grupos.map((g) => [g.sigla ?? g.id, g.cantidad, g.bancadas, g.filas.map((x) => [x.nombre, x.cantidad])]),
    [
      ["ANR", 4, 2, [["ANR A", 2], ["ANR B", 1], [null, 1]]],
      ["PLRA", 2, 2, [["PLRA A", 1], ["PLRA B", 1]]],
      [VARIOS, 3, 1, [["MIXTA", 3]]],
      [OTROS, 2, 1, [["PEN", 1], [null, 1]]],
    ],
  );
  const [mixta] = grupos[2].filas;
  assert.deepEqual(mixta.partidos.map((p) => [p.sigla, p.cantidad]), [["ANR", 2], ["PEN", 1]]);
  assert.deepEqual(mixta.integrantes.map((p) => p.sigla), ["ANR", "ANR", "PEN"]);
});
