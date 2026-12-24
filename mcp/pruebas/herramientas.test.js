import assert from "node:assert/strict";
import test from "node:test";

import { buscarEnIndice, comparador, registrosDeLista, terminos, tramoDeLista } from "../datos.js";
import { HERRAMIENTAS, MAXIMO_RESPUESTA } from "../herramientas.js";
import { ARCHIVOS, contexto, usar } from "./apoyo.js";

const EJEMPLOS = {
  buscar_leyes: { texto: "emergencia" }, buscar_proyectos: { texto: "tabaco" }, ver_ficha: { tipo: "legislador", id: "ana-perez" }, ver_votacion: { idVotacion: 9 },
  votos_de_legislador: { legislador: "ana-perez" }, estadisticas: {}, ver_conjuntos: {}, leer_datos: { direccion: "/api/v1/nuevo.json" },
};

test("toda respuesta lleva enlace, fecha, cita y quién publica", async () => {
  for (const h of HERRAMIENTAS.filter((x) => x.name !== "buscar_legisladores")) {
    assert.ok(EJEMPLOS[h.name], `Falta un ejemplo de ${h.name}`);
    const r = await usar(h.name, EJEMPLOS[h.name]);
    assert.match(r.enlace ?? "", /^https:\/\//, h.name);
    assert.equal(r.fuente.cita, "Origen de los datos: Datos Abiertos Poder Legislativo", h.name);
    assert.equal(r.fuente.actualizado, "2026-12-24T14:57:26Z", h.name);
    assert.match(r.fuente.publicadoPor, /sin aval/, h.name);
  }
});

test("buscar: palabras en cualquier orden, comienzos, acentos y números con punto", async () => {
  for (const texto of ["emergencia", "NACIONAL Emergéncia", "emerg", "7.200", "Ley N° 7200"]) {
    const r = await usar("buscar_leyes", { texto });
    assert.deepEqual(r.resultados.map((x) => x.numeroLey), ["7200"], texto);
    assert.equal(r.resultados[0].enlace, "https://congresoabiertopy.com/leyes/7200/");
  }
  assert.equal((await usar("buscar_leyes", { texto: "gencia" })).total, 0);
  assert.equal((await usar("buscar_leyes", { texto: "ñanduti" })).total, 1);
  const parcial = await usar("buscar_leyes", { texto: "impuesto tabaco vapeadores" });
  assert.equal(parcial.resultados[0].numeroLey, "7100");
  assert.ok(parcial.avisos.some((a) => a.startsWith("Ningún registro")));
  assert.deepEqual(terminos("la ley"), ["la", "ley"]);
});

test("buscar sin texto, o pidiendo solo \"leyes\", da el listado en su orden", async () => {
  for (const conjunto of ["leyes", "proyectos", "legisladores"]) {
    const listado = await usar("leer_datos", { direccion: `${conjunto}.json`, limite: 25 });
    const r = await usar(`buscar_${conjunto}`, { limite: 25 });
    assert.equal(r.total, listado.total);
    assert.deepEqual(r.resultados.map((x) => x._propio.api), listado.datos.map((x) => x._propio.api));
    assert.ok(r.resultados.every((x) => x.enlace.startsWith("https://")));
    assert.ok(r.fuente.cita && r.fuente.actualizado);
  }
  const todas = await usar("buscar_leyes", {});
  for (const texto of ["ley", "Últimas leyes", "las leyes más recientes"]) assert.deepEqual(await usar("buscar_leyes", { texto }), todas);
  assert.equal((await usar("buscar_leyes", { desde: 1, limite: 1 })).resultados[0].numeroLey, todas.resultados[1].numeroLey);
});

test("buscar proyectos: enlaza la ley o la ficha oficial, y pagina", async () => {
  const r = await usar("buscar_proyectos", { texto: "tabaco" });
  assert.deepEqual(r.resultados.map((x) => x.enlace), ["https://congresoabiertopy.com/leyes/7100/", "https://silpy.congreso.gov.py/expediente/6"]);
  const s = await usar("buscar_proyectos", { texto: "tabaco", desde: 1, limite: 1 });
  assert.deepEqual([s.total, s.resultados.map((x) => x.idProyecto)], [2, [6]]);
});

test("votos: filtra por sentido, texto, ley y fechas; AUSENTE va explicado", async () => {
  const ids = async (f) => (await usar("votos_de_legislador", { legislador: "ana-perez", ...f })).votos.map((v) => v.idVotacion);
  assert.deepEqual(await ids({}), [3, 2, 1]);
  assert.deepEqual(await ids({ sentido: "AUSENTE" }), [2]);
  assert.deepEqual(await ids({ texto: "7200" }), [3]);
  assert.deepEqual(await ids({ texto: "impuesto" }), [1]);
  assert.deepEqual(await ids({ fechaDesde: "2024-01-01", fechaHasta: "2025-12-31" }), [2]);
  const r = await usar("votos_de_legislador", { legislador: "ana-perez", limite: 1 });
  assert.deepEqual(r._propio, { total: 3, cantidadPorSentido: { SI: 1, AUSENTE: 1, NO: 1 } });
  assert.ok(r.avisos.some((a) => /No indica si estuvo en la sesión/.test(a)));
  assert.equal((await usar("votos_de_legislador", { legislador: "ana-perez", sentido: "AUSENTE" })).votos[0].enlace, "https://silpy.congreso.gov.py/votacion/2");
});

test("fichas y votaciones: listas largas por tramos y votos completos", async () => {
  const f = await usar("ver_ficha", { tipo: "legislador", id: "ana-perez", desde: 30, limite: 10 });
  assert.deepEqual(f.datos.comisiones.map((c) => c.n), [30, 31, 32, 33, 34, 35, 36, 37, 38, 39]);
  assert.deepEqual(f.listasRecortadas, [{ campo: "comisiones", total: 40, desde: 30 }]);
  const v = await usar("ver_votacion", { idVotacion: 9 });
  assert.equal(v.datos.votos.length, 80);
  assert.ok(v.avisos.some((a) => /AUSENTE/.test(a)));
});

test("un conjunto nuevo de la API se lee sin tocar el servidor", async () => {
  assert.ok((await usar("ver_conjuntos", {})).conjuntos.some((c) => c.id === "nuevo"));
  const r = await usar("leer_datos", { direccion: "nuevo.json", desde: 28, limite: 5 });
  assert.equal(r.total, 30);
  assert.deepEqual(r.datos, ARCHIVOS["nuevo.json"].datos.slice(28));
});

test("errores claros y sin salir de la API", async () => {
  for (const direccion of ["../../contacto", "https://otro.com/a.json", "a/../b.json", "/api/contacto"]) assert.match((await usar("leer_datos", { direccion })).error, /no válida/);
  assert.match((await usar("ver_ficha", { tipo: "ley", id: "9999" })).error, /No existe/);
  assert.match((await usar("ver_ficha", { tipo: "ley", id: "../x" })).error, /identificador/);
  assert.match((await usar("ver_ficha", { tipo: "otro", id: "1" })).error, /uno de estos/);
  assert.match((await usar("ver_votacion", {})).error, /Falta/);
  assert.match((await usar("buscar_leyes", { texto: "a", limite: 99 })).error, /entre 1 y 25/);
  assert.match((await usar("buscar_leyes", { texto: "a", constructor: 1 })).error, /No existe el argumento/);
  assert.match((await usar("estadisticas", {}, { ...contexto(), pedir: async () => new Response("", { status: 503 }) })).error, /volver a intentar/);
});

test("ninguna respuesta pasa del tope", async () => {
  const archivos = { ...ARCHIVOS, "nuevo.json": { meta: ARCHIVOS["nuevo.json"].meta, datos: Array.from({ length: 100 }, () => ({ t: "x".repeat(3000) })) } };
  const r = await usar("leer_datos", { direccion: "nuevo.json", limite: 100 }, contexto(archivos));
  assert.ok(JSON.stringify(r).length <= MAXIMO_RESPUESTA && r.datos.length > 5);
  assert.equal(r.total, 100);
});

test("lectura parcial: igual que interpretar todo, también con otro formato", () => {
  const a = ARCHIVOS["leyes.json"];
  for (const t of [JSON.stringify(a), JSON.stringify(a, null, 2).replace(/"api": /g, '"api":').replace('"datos": ', '"datos":')]) {
    assert.deepEqual(registrosDeLista(t, a.datos.map((r) => r._propio.api).reverse()), [...a.datos].reverse());
    assert.deepEqual(tramoDeLista(t, 0, 10), { total: 2, elementos: a.datos });
  }
  assert.equal(tramoDeLista('{"meta":{},"datos":{}}', 0, 5), null);
  assert.deepEqual(tramoDeLista('{"meta":{},"datos":[]}', 0, 5), { total: 0, elementos: [] });
  assert.deepEqual(buscarEnIndice("", ["a"]), { ids: [], parcial: false });
});

test("comparador: acentos, mayúsculas y comienzos de palabra", () => {
  const t = "QUE MODIFICA LA “EDUCACIÓN” DEL ÑEEMBUCÚ S-2604363";
  for (const p of ["educacion", "educ", "neembucu", "2604363", "modifica"]) assert.ok(comparador([p])(t), p);
  for (const p of ["ucacion", "difica", "604363"]) assert.ok(!comparador([p])(t), p);
  assert.ok(!comparador(["educacion", "salud"])(t));
});
