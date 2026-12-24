// Servidor MCP (#206): lee los archivos reales de la API y enlaza páginas que existen.
import assert from "node:assert/strict";
import { test } from "node:test";

import { normalizar as normalizarDelServidor } from "../../../mcp/datos.js";
import { HERRAMIENTAS, OFICIAL, PAGINAS, validar } from "../../../mcp/herramientas.js";
import { CONSULTAS } from "../../../mcp/medicion/consultas.js";
import { atender } from "../../../mcp/servidor.js";
import { archivosDeLaApi } from "../../src/lib/api.js";
import * as rutas from "../../src/lib/rutas.js";
import { normalizar } from "../../src/lib/texto.js";

const archivos = new Map(archivosDeLaApi().map((a) => [rutas.absoluta(rutas.archivoApi(a.ruta)), a]));
const ctx = { sitio: rutas.sitio, pedir: async (url) => (archivos.has(url) ? new Response(archivos.get(url).contenido()) : new Response("", { status: 404 })) };
const usar = async (nombre, args) => {
  const h = HERRAMIENTAS.find((x) => x.name === nombre);
  const r = await h.ejecutar(ctx, validar(h.inputSchema, args));
  return typeof r === "string" ? JSON.parse(r) : r;
};
const datos = (ruta) => JSON.parse(archivos.get(rutas.absoluta(rutas.archivoApi(ruta))).contenido()).datos;

test("las direcciones del servidor coinciden con las del sitio", async () => {
  assert.equal(PAGINAS.legislador("a-b"), rutas.legislador("a-b"));
  assert.equal(PAGINAS.ley("7158"), rutas.ley("7158"));
  assert.equal(PAGINAS.votacion(1), rutas.votacion(1));
  assert.equal(PAGINAS.legisladores, rutas.legisladores());
  assert.equal(PAGINAS.leyes, rutas.leyes());
  assert.equal(PAGINAS.proyectos, rutas.proyectos());
  assert.equal(PAGINAS.datos, rutas.datosAbiertos());
  const r = await atender(new Request(rutas.absoluta(rutas.servidorMcp()), { headers: { Accept: "text/html" } }), ctx);
  assert.equal(r.headers.get("Location"), rutas.absoluta(rutas.documentacionMcp()));
  for (const x of ["Ñandutí N.º 7", "PÁEZ-Gómez"]) assert.equal(normalizarDelServidor(x), normalizar(x));
});

test("la ficha oficial de proyectos y votaciones es la que publica el Congreso", () => {
  const p = datos(`proyectos/${datos("proyectos.json")[0].idProyecto}.json`);
  assert.equal(OFICIAL.proyecto(p.idProyecto), p.appURL);
  const v = datos(`votaciones/${datos("votaciones.json")[0].idVotacion}.json`);
  assert.equal(OFICIAL.votacion(v.idVotacion), v.appURL);
});

test("las búsquedas encuentran registros reales con sus valores oficiales", async () => {
  const [ley] = datos("leyes.json");
  const l = await usar("buscar_leyes", { texto: ley.numeroLey });
  assert.ok(l.resultados.some((r) => r.numeroLey === ley.numeroLey && r.fechaSancion === ley.fechaSancion));
  const [proyecto] = datos("proyectos.json");
  const p = await usar("buscar_proyectos", { texto: proyecto.expedienteCamara });
  assert.ok(p.resultados.some((r) => r.idProyecto === proyecto.idProyecto && r.estadoProyecto === proyecto.estadoProyecto));
  const persona = datos("legisladores.json").at(-1);
  const g = await usar("buscar_legisladores", { texto: persona._propio.nombre });
  assert.ok(g.resultados.some((r) => r._propio.slug === persona._propio.slug));
});

test("las consultas de la medición siguen dando resultados", async () => {
  for (const [nombre, args] of CONSULTAS) assert.ok((await usar(nombre, args)).enlace, `${nombre} ${JSON.stringify(args)}`);
});
