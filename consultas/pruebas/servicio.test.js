import fs from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

import { contexto } from "../../mcp/pruebas/apoyo.js";
import { fechas, vocabulario, vocabularioListo } from "../extraer.js";
import { entorno } from "../local.mjs";
import { quiereMenos, temaDe, idsCon } from "../respuestas.js";
import { consultar, entender, atender, claveDeVisitante, conMemoria, origenPermitido } from "../servicio.js";
import palabras from "../vocabulario.json" with { type: "json" };

const SITIO = "https://congresoabiertopy.com";
const ORIGEN = "https://laboratorio.observatorio-legislativo-py.pages.dev";
async function preguntar(cuerpo, { simular, origen = ORIGEN, metodo = "POST" } = {}) {
  const pedido = new Request(`${SITIO}/api/consultas`, { method: metodo, headers: { Origin: origen }, body: metodo === "POST" ? JSON.stringify(cuerpo) : undefined });
  const r = await atender(pedido, ...entorno({ simular, pedir: contexto().pedir }));
  return { status: r.status, cabeceras: r.headers, ...(r.status === 204 ? {} : await r.json()) };
}

test("responde con datos, enlace, fuente y lo que se entendió", async () => {
  const r = await preguntar({ pregunta: "leyes sobre tabaco" });
  assert.equal(r.status, 200);
  assert.equal(r.estado, "respuesta");
  assert.equal(r.entendido.tipo, "buscar_leyes");
  assert.equal(r.listas[0].elementos[0].enlace, `${SITIO}/leyes/7100/`);
  assert.equal(r.fuente.cita, "Origen de los datos: Datos Abiertos Poder Legislativo");
  assert.ok(r.fuente.actualizado);
});

test("sin coincidencias o con una ley que no está, lo dice y no muestra otra cosa", async () => {
  assert.equal((await preguntar({ pregunta: "leyes sobre ferrocarriles" })).estado, "sin_resultados");
  assert.equal((await preguntar({ pregunta: "ley 9999" })).estado, "sin_resultados");
});

test("pregunta no entendida, límite, cuota y error tienen su propio estado", async () => {
  assert.equal((await preguntar({ pregunta: "asdf qwer" })).estado, "aclarar");
  for (const [simular, status, estado] of [["limite", 429, "limite"], ["cuota", 503, "cuota"], ["error", 502, "error"]]) {
    const r = await preguntar({ pregunta: "leyes sobre tabaco" }, { simular });
    assert.deepEqual([r.status, r.estado], [status, estado]);
    assert.ok(r.mensaje);
  }
});

test("rechaza pedidos mal formados y de otros sitios", async () => {
  for (const c of [{}, { pregunta: " " }, { pregunta: 5 }, { pregunta: "a".repeat(301) }, { pregunta: "hola", persona: "../x" }, null]) assert.equal((await preguntar(c)).status, 400);
  for (const origen of ["https://otro.example", SITIO]) assert.equal((await preguntar({ pregunta: "hola" }, { origen })).status, 403);
  assert.equal((await preguntar(null, { metodo: "GET" })).status, 405);
  assert.equal((await preguntar(null, { metodo: "OPTIONS" })).cabeceras.get("Access-Control-Allow-Origin"), ORIGEN);
});

test("el límite cuenta una conexión IPv6 por su red", () => {
  assert.equal(claveDeVisitante("2001:db8:1:2:3:4:5:6"), claveDeVisitante("2001:db8:1:2::9"));
  assert.equal(claveDeVisitante("2001:db8::1"), "2001:db8:0:0");
  assert.equal(claveDeVisitante("192.0.2.1"), "192.0.2.1");
});

test("el vocabulario guardado es el mismo que se calcularía", () => {
  assert.deepEqual(vocabularioListo(palabras), vocabulario(palabras.palabras));
});

test("los archivos leídos se reutilizan; las fallas no se guardan", async () => {
  let pedidos = 0;
  const pedir = conMemoria(async (url) => (pedidos++, new Response("datos", { status: url === "falla" ? 500 : 200 })), { maximo: 2 });
  for (const url of ["a", "a", "falla", "falla"]) await pedir(url);
  assert.equal(pedidos, 3);
  assert.equal(await (await pedir("a")).text(), "datos");
  for (const url of ["b", "c", "a"]) await pedir(url); // "a" salió para hacer lugar
  assert.equal(pedidos, 6);
});

test("la búsqueda aproximada encuentra los títulos con todas las palabras, por su comienzo", () => {
  const indice = JSON.stringify({ meta: {}, datos: { _propio: { entradas: [{ id: 11, palabras: "reduccion de gastos publicos" }, { id: 12, palabras: "gasto social publico" }, { id: 13, palabras: "malgasto y reducciones de gasto" }] } } });
  assert.deepEqual(idsCon(indice, ["gastos", "reduccion"]), [11, 13]);
  assert.deepEqual(idsCon(indice, ["publico"]), [11, 12]);
  assert.deepEqual(idsCon(indice, ["ferrocarril"]), []);
  assert.deepEqual(idsCon(indice, []), []);
});

test("lo que el sitio dice de sí mismo no pasa por la redacción del modelo", async () => {
  const r = await preguntar({ pregunta: "¿Ustedes son del Congreso?" });
  assert.equal(r.entendido.datos.asunto, "quien_lo_hace");
  assert.equal(r.redaccion, "fija");
  assert.match(r.mensaje, /^Congreso Abierto no es parte del Congreso/);
});

test("si el modelo demora o falla, vale el segundo intento; sin cuota, avisa", async () => {
  const bueno = { choices: [{ message: { content: JSON.stringify({ tipo: "asunto", persona: "", ley: "", texto: "", metrica: "", asunto: "viajes", relacionadas: [] }) } }] };
  let n = 0;
  const con = (modelo) => entender({ hoy: "2026-12-26", modelo }, "zzz", []);
  assert.equal((await con(async () => { if (!n++) throw new Error("falla"); return bueno; })).asunto, "viajes");
  await assert.rejects(con(async () => ({ choices: [{ message: { content: "nada" } }] })), /forma pedida/);
  await assert.rejects(con(async () => { throw new Error("4006: you have used up your daily free allocation"); }), /4006/);
});

test("preguntas que antes contestaban otra cosa", async () => {
  const de = async (pregunta) => (await preguntar({ pregunta }));
  assert.equal((await de("¿Reciben plata de algún partido?")).entendido.datos.asunto, "quien_lo_hace");
  assert.equal((await de("¿Quién está detrás de esta página?")).entendido.datos.asunto, "quien_lo_hace");
  assert.equal((await de("¿Quién hizo menos leyes en Diputados?")).entendido.datos.asunto, "mas_leyes");
  assert.equal((await de("¿Qué diputado presentó menos proyectos?")).entendido.datos.asunto, "mas_proyectos");
});

test("una pregunta sobre «esas» conserva el tema de la anterior", async () => {
  const contenido = JSON.stringify({ tipo: "buscar_leyes", persona: "", ley: "", texto: "", metrica: "", asunto: "", relacionadas: [] });
  const modelo = async () => ({ choices: [{ message: { content: contenido } }] });
  const r = await consultar({ sitio: SITIO, pedir: contexto().pedir, modelo, vocabulario: vocabularioListo(palabras), hoy: "2026-12-26" }, "¿cuáles de esas son de 2026?", undefined, "leyes sobre salud");
  assert.match(r.entendido.texto, /salud.*2026/);
});

test("los proyectos aprobados no se confunden con los presentados", async () => {
  // El modelo elige mal a propósito: el programa lo corrige.
  const con = async (pregunta, mas = {}) => {
    const contenido = JSON.stringify({ tipo: "asunto", persona: "", ley: "", texto: "", metrica: "", asunto: "mas_proyectos", relacionadas: [], ...mas });
    const r = await consultar({ sitio: SITIO, pedir: contexto().pedir, modelo: async () => ({ choices: [{ message: { content: contenido } }] }), vocabulario: vocabularioListo(palabras), hoy: "2026-12-26" }, pregunta);
    return r.entendido?.datos.asunto ?? r.estado;
  };
  for (const p of ["y quien tiene mas proyectos aprobados", "¿Qué senador logró más proyectos sancionados?", "¿Quién tiene más proyectos convertidos en ley?", "quién presentó más proyectos que son ley", "¿A quién le aprobaron más proyectos?", "¿A qué senadora le sancionaron más proyectos?", "¿Quién logró convertir en ley más proyectos?", "¿Qué diputado tiene menos proyectos aprobados?"]) assert.equal(await con(p), "mas_leyes", p);
  for (const p of ["¿Quién presentó más proyectos?", "¿Qué diputado tiene más proyectos?"]) assert.equal(await con(p), "mas_proyectos", p);
  for (const p of ["¿Quién tiene más proyectos rechazados?", "¿Qué senador tiene más proyectos con media sanción?", "¿Quién tiene más proyectos sin aprobar?", "¿Qué partido tiene más proyectos aprobados?"]) assert.equal(await con(p), "sin_datos", p);
  const tipo = async (pregunta, mas) => {
    const contenido = JSON.stringify({ tipo: "asunto", persona: "", ley: "", texto: "", metrica: "", asunto: "mas_leyes", relacionadas: [], ...mas });
    const r = await consultar({ sitio: SITIO, pedir: contexto().pedir, modelo: async () => ({ choices: [{ message: { content: contenido } }] }), vocabulario: vocabularioListo(palabras), hoy: "2026-12-26" }, pregunta);
    return [r.entendido?.tipo ?? r.estado, r.entendido?.datos.asunto ?? r.entendido?.datos.aprobados].filter(Boolean).join(" ");
  };
  assert.equal(await tipo("¿Quién tiene más proyectos aprobados sobre salud?"), "autores_por_tema true");
  assert.equal(await tipo("proyectos aprobados sobre educación"), "buscar_leyes");
  assert.equal(await tipo("¿Cuántos proyectos se aprobaron en 2025?", { asunto: "cuantos_proyectos" }), "buscar_leyes");
  assert.equal(await tipo("¿Cuántos proyectos se aprobaron?", { asunto: "cuantos_proyectos" }), "asunto cuantas_leyes");
  assert.equal(await tipo("¿Quién tiene más proyectos rechazados?", { tipo: "ranking_de_legisladores", texto: "rechazados", metrica: "distinto", asunto: "" }), "sin_datos");
  // El modelo confunde estas preguntas con la comparación de votos.
  const comoRanking = { tipo: "ranking_de_legisladores", metrica: "distinto", asunto: "" };
  assert.equal(await tipo("¿Quién tiene más proyectos aprobados sobre salud?", comoRanking), "autores_por_tema true");
  assert.equal(await tipo("¿Qué senador es más efectivo con sus proyectos?", comoRanking), "asunto mas_leyes");
  assert.equal(await tipo("¿Qué senador es más efectivo con sus proyectos?", { tipo: "autores_por_tema", texto: "efectividad", asunto: "" }), "asunto mas_leyes");
  assert.equal(await tipo("¿quién hizo aprobar más leyes de seguridad?"), "autores_por_tema true");
  assert.equal(await tipo("¿Quién tiene más leyes de su autoría?"), "asunto mas_leyes");
  assert.equal(await tipo("¿Quién es autor de más leyes?", { texto: "autor" }), "asunto mas_leyes");
  assert.equal(await tipo("¿Qué diputado consiguió más aprobaciones de sus proyectos?", { tipo: "autores_por_tema", texto: "aprobaciones", asunto: "" }), "asunto mas_leyes");
  assert.equal(await tipo("¿Quién tiene más leyes sobre cultura?", { tipo: "autores_por_tema", texto: "cultura", asunto: "" }), "autores_por_tema true");
  assert.equal(await tipo("¿Quién propuso leyes sobre armas?", { tipo: "autores_por_tema", texto: "armas", asunto: "" }), "autores_por_tema");
  assert.equal(await tipo("proyectos aprobados sobre educación", { asunto: "temas_de_leyes" }), "buscar_leyes");
  assert.equal(await tipo("¿Cuántas leyes de salud hay?", { asunto: "cuantas_leyes" }), "buscar_leyes");
  assert.equal(await tipo("¿Qué tema tiene más leyes?", { asunto: "temas_de_leyes" }), "asunto temas_de_leyes");
  assert.equal(await tipo("¿Cuántas leyes se aprobaron?", { asunto: "cuantas_leyes" }), "asunto cuantas_leyes");
  assert.equal(await tipo("¿Qué senadores apoyan menos al Poder Ejecutivo?", comoRanking), "asunto apoyo_ejecutivo");
  assert.equal(await tipo("quien presento mas proyectos en total", { asunto: "mas_proyectos", texto: "total" }), "asunto mas_proyectos");
  assert.equal(await tipo("¿Quién presentó menos proyectos?", { asunto: "mas_proyectos", texto: "menos" }), "asunto mas_proyectos");
  const calculos = JSON.parse(fs.readFileSync(new URL("../calculos.json", import.meta.url)));
  for (const t of Object.values(calculos.temas)) assert.ok(t.aprobados.proyectos <= t.proyectos);
});

test("esta semana y la semana pasada, de lunes a domingo", () => {
  assert.deepEqual(fechas("leyes de la semana pasada", "2026-12-26"), { desde: "2026-12-14", hasta: "2026-12-20" });
  assert.deepEqual(fechas("leyes de esta semana", "2027-01-03"), { desde: "2026-12-28", hasta: "2027-01-03" });
});

test("ir menos a votar es tener más ausencias", () => {
  for (const p of ["¿Qué legislador va menos a votar?", "¿Quién vota menos?", "¿Quién falta más?", "¿Quién vota más en contra de su partido?"]) assert.equal(quiereMenos(p), false, p);
  for (const p of ["¿Quién vota más?", "¿Quién falta menos?", "¿Qué diputado asiste más?", "¿Quién tiene menos ausencias?"]) assert.equal(quiereMenos(p), true, p);
  assert.equal(temaDe("medio ambiente"), "ambiente");
});

test("el apoyo al Ejecutivo contesta por partido y por legislador, según lo que se pregunte", async () => {
  const elegir = async () => ({ tipo: "asunto", asunto: "apoyo_ejecutivo", persona: "", ley: "", texto: "", metrica: "", relacionadas: [] });
  const ctx = () => ({ sitio: SITIO, pedir: contexto().pedir, vocabulario: vocabularioListo(palabras), hoy: "2026-12-27", modelo: async (p) => (p.response_format ? { choices: [{ message: { content: JSON.stringify(await elegir()) } }] } : Promise.reject(new Error("no hace falta"))) });
  const ambos = await consultar(ctx(), "Que partido partido politico o legislador apoyo mas al ejecutivo?");
  assert.match(ambos.mensaje, /^Los partidos que más .*la ANR.* Los legisladores que más lo apoyaron\. .*En el Senado, .*En Diputados, /);
  assert.match(ambos.listas[0].titulo, /por partido/);
  assert.ok(ambos.listas.some((l) => /quiénes votaron más a favor/.test(l.titulo)));
  const personas = await consultar(ctx(), "¿Qué senadores apoyan menos al Poder Ejecutivo?");
  assert.match(personas.mensaje, /^Los legisladores que menos apoyaron al Ejecutivo\. /);
  assert.match(personas.listas[0].titulo, /quiénes votaron menos a favor/);
});

test("pueden preguntar el sitio y sus vistas previas, no otras páginas", () => {
  const lista = "https://congresoabiertopy.com https://*.observatorio-legislativo-py.pages.dev";
  for (const o of ["https://congresoabiertopy.com", "https://issue-245-chat.observatorio-legislativo-py.pages.dev"]) assert.ok(origenPermitido(o, lista), o);
  for (const o of [null, "null", "https://congresoabiertopy.com.otro.com", "http://congresoabiertopy.com", "https://observatorio-legislativo-py.pages.dev", "https://otro.pages.dev", "https://a.b.observatorio-legislativo-py.pages.dev", "https://x.otro-observatorio-legislativo-py.pages.dev"]) assert.ok(!origenPermitido(o, lista), String(o));
});
