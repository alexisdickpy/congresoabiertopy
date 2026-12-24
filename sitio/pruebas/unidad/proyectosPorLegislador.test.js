// Pruebas de la tabla de proyectos por legislador (#184) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { fuente } from "../../src/lib/datos.js";
import { ficha, legisladores, listado } from "../../src/lib/legisladores.js";
import { ORDENES, coincide, leerOrden, ordenar } from "../../src/lib/ordenProyectos.js";
import { agruparEstados, proyectosPorLegislador } from "../../src/lib/proyectosPorLegislador.js";

const PERIODO = "2023-2028";
const camaras = proyectosPorLegislador(PERIODO);
const deLey = fuente(PERIODO, "expedientes.json").filter((e) => e.tipoProyecto === "PROYECTO DE LEY");
const oficiales = fuente(PERIODO, "legisladores.json");

test("están todos los legisladores del período menos los vitalicios, cada uno en su cámara", () => {
  const { enEjercicio, noEjercen } = listado(PERIODO);
  const esperados = [...enEjercicio, ...noEjercen].filter((l) => l.tipo !== "VITALICIO");
  assert.deepEqual(camaras.flatMap((c) => c.filas.map((f) => `${c.camara} ${f.slug}`)).sort(), esperados.map((l) => `${l.camara} ${l.slug}`).sort());
});

test("cada fila coincide con el recuento directo y con la ficha", () => {
  const personas = new Map(legisladores().map((p) => [p.slug, p]));
  for (const f of camaras.flatMap((c) => c.filas)) {
    const l = oficiales.find((x) => x._propio.slug === f.slug);
    const suyos = deLey.filter((e) => e.idLegislador === l.idLegislador);
    const con = (...estados) => suyos.filter((e) => estados.includes(e.estadoProyecto)).length;
    assert.deepEqual([f.total, f.ley, f.tramite, f.archivados], [suyos.length, con("PUBLICADO"), con("EN TRAMITE"), con("ARCHIVADO", "RETIRADO")], f.slug);
    assert.equal(f.total, f.ley + f.tramite + f.archivados + f.otros, f.slug);
    assert.equal(ficha(personas.get(f.slug)).bloques.find((b) => b.periodo === PERIODO).expedientes.proyectosDeLey.total, f.total, f.slug);
  }
});

test("el total de la cámara cuenta cada proyecto una sola vez", () => {
  for (const c of camaras) {
    const ids = new Set(oficiales.filter((l) => l.camaraParlamentario === c.camara).map((l) => l.idLegislador));
    assert.equal(c.total.total, new Set(deLey.filter((e) => ids.has(e.idLegislador)).map((e) => e.idProyecto)).size, c.camara);
    assert.ok(c.total.total < c.filas.reduce((s, f) => s + f.total, 0));
  }
});

test("un estado desconocido no se pierde", () => {
  assert.deepEqual(agruparEstados([{ estado: "PUBLICADO", cantidad: 2 }, { estado: "NUEVO", cantidad: 1 }, { estado: null, cantidad: 1 }]), { total: 4, ley: 2, tramite: 0, archivados: 0, otros: 2 });
});

test("orden: por apellido al empezar, y por cada cifra de mayor a menor con los empates por apellido", () => {
  for (const c of camaras) {
    const apellidos = c.filas.map((f) => f.apellidos);
    assert.deepEqual(apellidos, [...apellidos].sort((a, b) => a.localeCompare(b, "es")));
  }
  const entradas = [
    { posicion: 0, total: 1, ley: 1, tramite: 0, archivados: 0 },
    { posicion: 1, total: 5, ley: 0, tramite: 4, archivados: 1 },
    { posicion: 2, total: 5, ley: 1, tramite: 4, archivados: 0 },
  ];
  const posiciones = (valor) => ordenar(entradas, valor).map((e) => e.posicion);
  assert.deepEqual(ORDENES.map((o) => posiciones(o.valor)), [[0, 1, 2], [1, 2, 0], [0, 2, 1], [1, 2, 0], [1, 0, 2]]);
  assert.equal(leerOrden("ley"), "ley");
  assert.equal(leerOrden("otro"), "");
});

test("búsqueda por nombre, sin importar acentos ni el orden de las palabras", () => {
  assert.ok(coincide("raul antonio benitez talavera", "Benítez Raúl"));
  assert.ok(coincide("raul antonio benitez talavera", ""));
  assert.ok(!coincide("raul antonio benitez talavera", "benítez josé"));
});
