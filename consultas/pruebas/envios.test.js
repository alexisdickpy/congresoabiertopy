// Preguntas enviadas para mejorar el chat (#214).
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { contexto } from "../../mcp/pruebas/apoyo.js";
import { GUARDAR_SEGUNDOS, guardar, registro, sinDatosPersonales } from "../envios.js";
import { enviadas, entorno } from "../local.mjs";
import { atender } from "../servicio.js";

const ORIGEN = "https://laboratorio.observatorio-legislativo-py.pages.dev";
const pedir = (cuerpo, { origen = ORIGEN, simular } = {}) =>
  atender(new Request("https://congresoabiertopy.com/api/consultas", { method: "POST", headers: { Origin: origen, "CF-Connecting-IP": "192.0.2.7" }, body: JSON.stringify(cuerpo) }), ...entorno({ simular, pedir: contexto().pedir }));
beforeEach(() => enviadas.clear());

test("preguntar no guarda nada", async () => {
  await pedir({ pregunta: "leyes sobre tabaco" });
  await pedir({ pregunta: "leyes sobre tabaco", enviar: "si" });
  assert.equal(enviadas.size, 0);
});

test("se guarda solo la pregunta, lo entendido y el día, aunque llegue más", async () => {
  const r = await pedir({ enviar: true, pregunta: " ¿y  en Diputados? ", completa: "¿Quién faltó más en Diputados?", entendido: "Más ausencias", tipo: "ranking_de_legisladores", estado: "respuesta", nombre: "Ana", ip: "1.2.3.4" });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).estado, "guardada");
  const [[clave, valor]] = enviadas;
  assert.match(clave, /^\d{4}-\d\d-\d\d-\d{3}$/);
  const { dia, ...resto } = JSON.parse(valor);
  assert.equal(clave.slice(0, 10), dia);
  assert.deepEqual(resto, { pregunta: "¿y en Diputados?", completa: "¿Quién faltó más en Diputados?", entendido: "Más ausencias", tipo: "ranking_de_legisladores", estado: "respuesta" });
  assert.ok(!valor.includes("192.0.2.7"));
});

test("no se guarda desde otra página, con el límite alcanzado ni con otra forma", async () => {
  assert.equal((await pedir({ enviar: true, pregunta: "hola" }, { origen: "https://otra.py" })).status, 403);
  assert.equal((await pedir({ enviar: true, pregunta: "hola" }, { simular: "limite" })).status, 429);
  assert.equal((await pedir({ enviar: true, pregunta: "" })).status, 400);
  assert.equal((await pedir({ enviar: true, pregunta: "hola" }, { simular: "error" })).status, 502);
  assert.equal(enviadas.size, 0);
  assert.deepEqual(registro({ pregunta: "hola", tipo: "constructor", estado: {}, entendido: 5 }, "2026-12-27"), { dia: "2026-12-27", pregunta: "hola", entendido: null, tipo: null, estado: null });
});

test("tapa correos, teléfonos y cédulas, y conserva leyes, expedientes, fechas y períodos", () => {
  for (const [a, b] of [["soy ana@correo.com.py", "soy [correo]"], ["llamame al 0981 123 456", "llamame al [número]"], ["+595981123456", "[número]"], ["mi cédula es 4.567.890", "mi cédula es [número]"]]) assert.equal(sinDatosPersonales(a), b);
  for (const s of ["ley 7513", "expediente S-2411232", "período 2023-2028", "entre 2024 2025", "el 01/07/2023", "el 01-07-2023", "leyes 7.448 y 7.513"]) assert.equal(sinDatosPersonales(s), s);
});

test("se borra al año y un día lleno no guarda más", async () => {
  const puestas = [];
  const libre = { get: async () => null, put: async (...x) => puestas.push(x) };
  assert.equal(await guardar(libre, { a: 1 }, "2026-12-27", () => 0.5), true);
  assert.deepEqual(puestas, [["2026-12-27-100", '{"a":1}', { expirationTtl: GUARDAR_SEGUNDOS }]]);
  assert.equal(await guardar({ get: async () => "x", put: () => assert.fail() }, {}, "2026-12-27"), false);
});
