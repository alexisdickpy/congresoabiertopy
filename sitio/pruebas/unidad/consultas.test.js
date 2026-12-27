// Página de consultas en lenguaje natural (#169).
import assert from "node:assert/strict";
import test from "node:test";
import { enlaceSeguro, enviarPregunta, fechaDeActualizacion, preguntar } from "../../src/laboratorio/consultas.js";

test("solo se enlazan direcciones del sitio", () => {
  assert.equal(enlaceSeguro("https://congresoabiertopy.com/leyes/7448/"), "https://congresoabiertopy.com/leyes/7448/");
  for (const u of ["https://silpy.congreso.gov.py/expediente/1", "https://t.me/CongresoAbiertoPyBot"]) assert.equal(enlaceSeguro(u), u);
  for (const u of ["https://silpy.congreso.gov.py.otro.com/", "https://t.me/otro", "javascript:alert(1)", "https://congresoabiertopy.com.otro.com/", "http://congresoabiertopy.com/", "/leyes/", null]) assert.equal(enlaceSeguro(u), null, String(u));
});

test("la fecha de actualización es la de Paraguay", () => {
  assert.equal(fechaDeActualizacion("2026-12-24T14:57:26Z"), "24/12/2026");
  assert.equal(fechaDeActualizacion("2026-12-24T01:00:00Z"), "23/12/2026");
  assert.equal(fechaDeActualizacion(undefined), "");
});

test("la pregunta va en el cuerpo, y persona solo si se eligió una", async () => {
  const pedidos = [];
  const pedir = async (url, o) => (pedidos.push([url, JSON.parse(o.body)]), new Response('{"estado":"limite"}', { status: 429 }));
  assert.equal((await preguntar("https://e.py/api", { pregunta: "hola" }, { pedir })).estado, "limite");
  await preguntar("https://e.py/api", { pregunta: "hola", persona: "x" }, { pedir });
  await preguntar("https://e.py/api", { pregunta: "¿y Diputados?", anterior: "hola" }, { pedir });
  assert.deepEqual(pedidos.pop()[1], { pregunta: "¿y Diputados?", anterior: "hola" });
  assert.deepEqual(pedidos, [["https://e.py/api", { pregunta: "hola" }], ["https://e.py/api", { pregunta: "hola", persona: "x" }]]);
});

test("un servicio caído o una respuesta ajena no rompen la página", async () => {
  const casos = [async () => { throw new TypeError("sin conexión"); }, async () => new Response("<html>"), async () => new Response("{}"), async () => new Response("null")];
  for (const pedir of casos) assert.equal(await preguntar("https://e.py/api", { pregunta: "hola" }, { pedir }), null);
});

test("enviar una pregunta manda solo lo que se guarda (#214)", async () => {
  const pedidos = [];
  const pedir = async (_, o) => (pedidos.push(JSON.parse(o.body)), new Response('{"estado":"guardada"}'));
  const d = { pregunta: "completa", entendido: { texto: "Leyes", tipo: "buscar_leyes", datos: { persona: "x" } }, estado: "respuesta", mensaje: "3 leyes" };
  assert.equal(await enviarPregunta("https://e.py/api", "hola", d, { pedir }), true);
  assert.deepEqual(pedidos, [{ enviar: true, pregunta: "hola", completa: "completa", entendido: "Leyes", tipo: "buscar_leyes", estado: "respuesta" }]);
  assert.equal(await enviarPregunta("https://e.py/api", "hola", { entendido: null }, { pedir: async () => new Response('{"estado":"limite"}', { status: 429 }) }), false);
});
