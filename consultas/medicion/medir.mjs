// Medición de los modelos (#169).
//   node medir.mjs enviar <URL> <conjunto> <modelos> <salida.json>   hace las preguntas y guarda las salidas
//   node medir.mjs resumir <salida.json> [minimo]                    califica y arma las tablas, sin gastar cuota
import fs from "node:fs";
import { extraer, vocabulario as armarVocabulario } from "../extraer.js";
import { interpretar, leerSalida, MINIMO, pedidoDecision, pedidoTexto } from "../interprete.js";
import { calificar } from "./calificar.js";

/** Neuronas por millón de unidades de entrada y de salida, según la lista de precios de Cloudflare (24/12/2026). */
export const PRECIOS = {
  "clef-flash": { id: "@cf/cloudflare/clef-flash", entrada: 3455, salida: 0 },
  "clef-2": { id: "@cf/cloudflare/clef-2", entrada: 21818, salida: 0 },
  "granite-4.0-h-micro": { id: "@cf/ibm-granite/granite-4.0-h-micro", entrada: 1542, salida: 10158 },
  "glm-4.7-flash": { id: "@cf/zai-org/glm-4.7-flash", entrada: 5500, salida: 36400 },
};
const HOY = "2026-12-24"; // fija, para que "este año" signifique siempre lo mismo
const SIMULTANEAS = 4;
const POR_SEGUNDO = 4; // por modelo: Cloudflare admite 300 pedidos por minuto
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const leerPreguntas = (conjuntos) => conjuntos.split(",").flatMap((c) => JSON.parse(fs.readFileSync(new URL(`./${c}.json`, import.meta.url))));
/** Palabras de los títulos de leyes y proyectos, sin repetir. */
async function leerVocabulario() {
  const palabras = new Set();
  for (const c of ["leyes", "proyectos"]) {
    const { datos } = await (await fetch(`https://congresoabiertopy.com/api/v1/busqueda/${c}.json`)).json();
    for (const e of datos._propio.entradas) for (const p of e.palabras.split(" ")) if (!/\d/.test(p)) palabras.add(p);
  }
  return [...palabras];
}
const [orden, ...args] = process.argv.slice(2);

if (orden === "enviar") {
  const [url, conjunto, modelos, archivo] = args;
  const legisladores = (await (await fetch("https://congresoabiertopy.com/api/v1/legisladores.json")).json()).datos;
  const preguntas = leerPreguntas(conjunto);
  const pedir = async (modelo, entrada) => {
    try {
      const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${process.env.CLAVE}` }, body: JSON.stringify({ modelo, entrada }) });
      return r.ok ? await r.json() : { error: `HTTP ${r.status}` };
    } catch {
      return { error: "sin conexión" };
    }
  };
  const resultados = {};
  const medirModelo = async (nombre) => {
    const armar = (p) => (nombre.startsWith("clef") ? pedidoDecision(p, extraer(p, legisladores, HOY), nombre) : pedidoTexto(p, extraer(p, legisladores, HOY)));
    // La dirección nueva tarda unos segundos en responder.
    let prueba;
    for (let i = 0; i < 15; i++) {
      prueba = await pedir(PRECIOS[nombre].id, armar("hola"));
      if (!prueba.error) break;
      await esperar(4000);
    }
    if (prueba.error) return console.log(`${nombre}: no responde (${prueba.error})`);
    if (!leerSalida(prueba.salida)) console.log(`${nombre}: salida inesperada: ${JSON.stringify(prueba.salida).slice(0, 600)}`);
    const filas = [];
    const pendientes = preguntas.entries();
    const turno = async () => {
      for (const [i, q] of pendientes) {
        const inicio = Date.now();
        let r = await pedir(PRECIOS[nombre].id, armar(q.pregunta));
        // Se reintentan los cortes de conexión, no las respuestas equivocadas.
        for (let k = 0; r.error && k < 5; k++) {
          await esperar(3000);
          r = { ...(await pedir(PRECIOS[nombre].id, armar(q.pregunta))), reintentos: k + 1 };
        }
        filas[i] = { id: q.id, ...r };
        await esperar(Math.max(0, 1000 * SIMULTANEAS / POR_SEGUNDO - (Date.now() - inicio)));
      }
    };
    await Promise.all(Array.from({ length: SIMULTANEAS }, turno));
    resultados[nombre] = filas;
  };
  await Promise.all(modelos.split(",").map(medirModelo));
  fs.writeFileSync(archivo, JSON.stringify({ conjunto, fecha: new Date().toISOString(), legisladores, vocabulario: await leerVocabulario(), resultados }));
} else if (orden === "resumir") {
  const { conjunto, legisladores, vocabulario: palabras, resultados } = JSON.parse(fs.readFileSync(args[0]));
  const vocabulario = palabras ? armarVocabulario(palabras) : null;
  const minimo = Number(args[1] ?? MINIMO);
  const preguntas = new Map(leerPreguntas(conjunto).map((q) => [q.id, q]));
  const pct = (n, t) => `${n} de ${t} (${Math.round((100 * n) / t)} %)`;
  const num = (x, d = 1) => x.toLocaleString("es-PY", { maximumFractionDigits: d });
  const mediana = (l, q = 0.5) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];
  const resumen = [];
  const detalle = [];
  const porTipo = {};
  const porCategoria = {};
  for (const [nombre, filas] of Object.entries(resultados)) {
    const cuenta = { acierto: 0, leve: 0, grave: 0 };
    let sinSalida = 0;
    let tipoBien = 0;
    const neuronas = [];
    for (const f of filas) {
      const q = preguntas.get(f.id);
      const elegido = leerSalida(f.salida);
      if (!elegido) sinSalida++;
      const r = interpretar(q.pregunta, elegido, legisladores, HOY, { minimo, conModelo: !nombre.startsWith("clef"), vocabulario });
      const nota = calificar(q, r);
      cuenta[nota]++;
      if ([q, ...(q.alternativas ?? [])].some((e) => e.tipo === r.tipo)) tipoBien++;
      for (const [grupo, clave] of [[porTipo, q.tipo], [porCategoria, q.categoria]]) {
        const c = ((grupo[clave] ??= {})[nombre] ??= [0, 0]);
        c[1]++;
        if (nota === "acierto") c[0]++;
      }
      const u = f.salida?.usage;
      if (u) neuronas.push(((u.input_tokens ?? u.prompt_tokens) * PRECIOS[nombre].entrada + (u.output_tokens ?? u.completion_tokens ?? 0) * PRECIOS[nombre].salida) / 1e6);
      if (nota !== "acierto") detalle.push(`- ${nombre} · ${nota} · ${q.id} "${q.pregunta}": salió ${r.tipo} ${JSON.stringify(r.datos)}${elegido ? ` (eligió ${elegido.tipo}${elegido.probabilidad === undefined ? "" : `, ${elegido.probabilidad.toFixed(2)}`})` : ` (sin salida: ${f.error ?? "no se entiende"})`}`);
    }
    const n = filas.length;
    const media = neuronas.reduce((a, b) => a + b, 0) / (neuronas.length || 1);
    const ms = filas.filter((f) => f.salida).map((f) => f.ms);
    resumen.push(`| ${nombre} | ${pct(cuenta.acierto, n)} | ${pct(tipoBien, n)} | ${cuenta.leve} | ${cuenta.grave} | ${sinSalida} | ${num(media, 2)} | ${media ? num(Math.floor(10000 / media), 0) : "-"} | ${ms.length ? `${mediana(ms)} / ${mediana(ms, 0.95)}` : "-"} |`);
  }
  const nombres = Object.keys(resultados);
  const tabla = (titulo, grupo) => [`| ${titulo} | ${nombres.join(" | ")} |`, `|---|${nombres.map(() => "---|").join("")}`, ...Object.entries(grupo).map(([k, v]) => `| ${k} | ${nombres.map((n) => `${v[n][0]} de ${v[n][1]}`).join(" | ")} |`)].join("\n");
  console.log(`## Preguntas de ${conjunto}: ${preguntas.size} (probabilidad mínima ${minimo})\n`);
  console.log("| Modelo | Aciertos | Tipo correcto | Errores leves | Errores graves | Sin salida | Neuronas por pregunta | Preguntas por día | Tiempo mediano / 95 % (ms) |\n|---|---|---|---|---|---|---|---|---|");
  console.log(`${resumen.join("\n")}\n\n${tabla("Aciertos por tipo", porTipo)}\n\n${tabla("Aciertos por clase de pregunta", porCategoria)}\n`);
  if (process.env.DETALLE !== "no") console.log(`### Errores\n\n${detalle.join("\n")}`);
}
