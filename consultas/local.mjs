// Servicio de consultas en la computadora, sin cuenta de Cloudflare ni gasto: node consultas/local.mjs
// Los datos son los de la API publicada (o los de SITIO). El modelo se reemplaza por sus respuestas guardadas a las
// 310 preguntas de prueba; con cualquier otra pregunta, solo trabaja el programa.
// Para ver cada caso: "simular": "limite", "cuota" o "error" dentro del pedido.
import fs from "node:fs";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { vocabularioListo } from "./extraer.js";
import { asuntoPorPalabras } from "./interprete.js";
import { atender } from "./servicio.js";

const leerJson = (r) => JSON.parse(fs.readFileSync(new URL(r, import.meta.url)));
const guardadas = leerJson("./medicion/salidas-guardadas.json");
const vocabulario = vocabularioListo(leerJson("./vocabulario.json"));
const copias = new Map();
const PUERTO = 8790;
/** Las preguntas enviadas quedan en memoria y se borran al cerrar. */
export const enviadas = new Map();

/** Sin modelo: una elección simple por palabras, para poder escribir otras preguntas. No sirve para medir. */
function sinModelo(pregunta) {
  const p = pregunta.toLowerCase();
  const tipo = /qu[oó]rum/.test(p) ? "sesiones_sin_quorum" : asuntoPorPalabras(p) ? "asunto" : /m[aá]s (aus|abs|falt)/.test(p) ? "ranking_de_legisladores" : /proyecto|expediente/.test(p) ? "buscar_proyectos" : /vot/.test(p) ? "resultado_de_votacion" : /ley \d|ley n/.test(p) ? "ficha_de_ley" : /ley/.test(p) ? "buscar_leyes" : /senadores|diputados/.test(p) ? "lista_de_legisladores" : "aclarar";
  return { tipo, persona: "", ley: "", texto: p.split(/ sobre | de /).slice(1).join(" "), metrica: "", asunto: asuntoPorPalabras(p) ?? "", relacionadas: [] };
}

export function entorno({ simular, sitio = "https://congresoabiertopy.com", pedir = fetch } = {}) {
  const env = {
    SITIO: sitio,
    ORIGENES: "https://laboratorio.observatorio-legislativo-py.pages.dev http://localhost:4321 http://localhost:4322 http://127.0.0.1:4321",
    LIMITE: { limit: async () => ({ success: simular !== "limite" }) },
    PREGUNTAS: {
      get: async (k) => enviadas.get(k) ?? null,
      put: async (k, v) => {
        if (simular === "error") throw new Error("falla simulada");
        enviadas.set(k, v);
      },
    },
    AI: {
      run: async (_, entrada) => {
        if (simular === "cuota") throw new Error("3036: You have used up your daily free allocation of 10,000 neurons");
        if (simular === "error") throw new Error("falla simulada");
        // El segundo pedido es la redacción: sin modelo, queda la frase del programa.
        if (!entrada.response_format) throw new Error("sin modelo no hay redacción");
        const pregunta = JSON.parse(entrada.messages[1].content.match(/^Pregunta: (.*)$/m)[1]);
        return { choices: [{ message: { content: JSON.stringify(guardadas[pregunta] ?? sinModelo(pregunta)) } }] };
      },
    },
  };
  // Cada archivo se pide una sola vez.
  const conCopia = async (url) => {
    if (!copias.has(url)) copias.set(url, Promise.resolve(pedir(url)).then(async (r) => ({ status: r.status, texto: await r.text() })));
    const { status, texto } = await copias.get(url);
    return new Response(texto, { status });
  };
  return [env, { pedir: conCopia, vocabulario }];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http
    .createServer(async (req, res) => {
      let crudo = "";
      for await (const parte of req) crudo += parte;
      let simular;
      try {
        ({ simular } = JSON.parse(crudo));
      } catch {
        // El servicio responde el error de forma.
      }
      const r = await atender(new Request(`http://localhost:${PUERTO}${req.url}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : crudo }), ...entorno({ simular, sitio: process.env.SITIO }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(await r.text());
    })
    .listen(PUERTO, "127.0.0.1", () => console.log(`http://localhost:${PUERTO}/api/consultas`));
}
