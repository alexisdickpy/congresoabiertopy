// Prueba completa del chat con el modelo real (#169): interpreta, busca, redacta y comprueba, igual que el servicio.
//   node medicion/conversar.mjs <URL de la copia temporal> <conjunto> <salida.json>
import fs from "node:fs";
import { vocabularioListo } from "../extraer.js";
import { conMemoria, consultar, hoyEnParaguay, MODELO } from "../servicio.js";

const [url, conjunto, archivo] = process.argv.slice(2);
const leer = (r) => JSON.parse(fs.readFileSync(new URL(r, import.meta.url)));
const PRECIO = { entrada: 5500, salida: 36400 }; // neuronas por millón (lista de precios de Cloudflare, 24/12/2026)
const vocabulario = vocabularioListo(leer("../vocabulario.json"));
const pedir = conMemoria((u) => fetch(u), { maximo: 200, minutos: 30 });
const preguntas = conjunto.split(",").flatMap((c) => leer(`./${c}.json`));
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function llamar(entrada) {
  const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${process.env.CLAVE}` }, body: JSON.stringify({ modelo: MODELO, entrada }) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.salida;
}
for (let i = 0; i < 15; i++) {
  try {
    await llamar({ messages: [{ role: "user", content: "hola" }], max_tokens: 5 });
    break;
  } catch {
    await esperar(4000);
  }
}
const filas = [];
const cola = preguntas.entries();
const turno = async () => {
  for (const [i, q] of cola) {
    let neuronas = 0;
    const anotado = [];
    const modelo = async (entrada, { espera = 9000 } = {}) => {
      const s = await Promise.race([llamar(entrada), esperar(espera).then(() => { throw new Error("tardó demasiado"); })]);
      neuronas += ((s.usage?.prompt_tokens ?? 0) * PRECIO.entrada + (s.usage?.completion_tokens ?? 0) * PRECIO.salida) / 1e6;
      return s;
    };
    const inicio = Date.now();
    let r;
    try {
      r = await consultar({ sitio: "https://congresoabiertopy.com", pedir, modelo, vocabulario, hoy: hoyEnParaguay(), anotar: (x) => anotado.push(x) }, q.pregunta, undefined, q.anterior);
    } catch (e) {
      r = { estado: "error", mensaje: String(e.message) };
    }
    const tipo = r.entendido ? (r.entendido.tipo === "asunto" ? `asunto:${r.entendido.datos.asunto}` : r.entendido.tipo) : r.estado;
    filas[i] = { ...q, bien: q.tipo.includes(tipo), salio: tipo, datos: r.entendido?.datos, mensaje: r.mensaje, redaccion: r.redaccion, anotado, neuronas, ms: Date.now() - inicio, listas: r.listas?.map((l) => `${l.titulo} (${l.total})`) };
  }
};
await Promise.all(Array.from({ length: 4 }, turno));
fs.writeFileSync(archivo, JSON.stringify(filas, null, 1));
const media = filas.reduce((s, f) => s + f.neuronas, 0) / filas.length;
const ms = filas.map((f) => f.ms).sort((a, b) => a - b);
console.log(`## ${conjunto}: ${filas.filter((f) => f.bien).length} de ${filas.length} bien entendidas\n`);
console.log(`Redactadas por el modelo: ${filas.filter((f) => f.redaccion === "modelo").length}; por el programa: ${filas.filter((f) => f.redaccion === "programa").length}. Neuronas por pregunta: ${media.toFixed(1)} (${Math.floor(10000 / media)} preguntas por día). Tiempo mediano ${ms[ms.length >> 1]} ms, el más largo ${ms.at(-1)} ms.\n`);
for (const f of filas) console.log(`- ${f.bien ? "✓" : "✗"} **${f.anterior ? `[${f.anterior}] ` : ""}${f.pregunta}** (${f.salio}${f.redaccion === "programa" ? `, programa: ${f.anotado.map((a) => a.motivo).join()}` : ""})\n  ${f.mensaje}${f.anotado[0]?.texto ? `\n  rechazado: ${f.anotado[0].texto}` : ""}`);
