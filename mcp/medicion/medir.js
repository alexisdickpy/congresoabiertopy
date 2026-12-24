// Mide en Cloudflare el procesamiento de las consultas más pesadas (README.md).
//   node medicion/medir.js esperar URL         espera a que la copia recién publicada responda siempre
//   node medicion/medir.js enviar URL VUELTA   hace cada consulta una vez y comprueba que responda bien
//   node medicion/medir.js resumir ARCHIVO     resume la salida de `wrangler tail --format json`
import { readFileSync } from "node:fs";

import { CONSULTAS } from "./consultas.js";

const [accion, valor, vuelta = 0] = process.argv.slice(2);

const pedir = (n) =>
  fetch(`${valor}?consulta=${n}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: CONSULTAS[n][0], arguments: CONSULTAS[n][1] } }),
  });

if (accion === "esperar") {
  for (let seguidas = 0, intentos = 0; seguidas < 20; intentos++) {
    if (intentos > 200) throw new Error("La copia temporal no responde");
    seguidas = (await pedir(CONSULTAS.length - 1)).ok ? seguidas + 1 : 0;
    await new Promise((listo) => setTimeout(listo, 500));
  }
} else if (accion === "enviar") {
  let fallos = 0;
  for (let k = 0; k < CONSULTAS.length; k++) {
    // Cada vuelta empieza en otra consulta: el registro suele cortarse antes del final.
    const n = (k + vuelta * 5) % CONSULTAS.length;
    const [name, args] = CONSULTAS[n];
    const r = await pedir(n);
    const cuerpo = await r.text();
    if (r.status !== 200 || JSON.parse(cuerpo).result?.isError !== false) {
      fallos++;
      console.log(`Falló ${name} ${JSON.stringify(args)}: ${r.status} ${cuerpo.slice(0, 200)}`);
    }
  }
  console.log(`${CONSULTAS.length} consultas, ${fallos} con error`);
  process.exitCode = fallos ? 1 : 0;
} else {
  // Los eventos vienen uno detrás del otro, en una o varias líneas: se separan contando llaves fuera de las cadenas.
  const salida = readFileSync(valor, "utf8");
  const eventos = [];
  let nivel = 0;
  let inicio = 0;
  let enCadena = false;
  for (let i = 0; i < salida.length; i++) {
    const c = salida[i];
    if (enCadena) {
      if (c === "\\") i++;
      else if (c === '"') enCadena = false;
    } else if (c === '"' && nivel) enCadena = true;
    else if (c === "{" && nivel++ === 0) inicio = i;
    else if (c === "}" && --nivel === 0) eventos.push(JSON.parse(salida.slice(inicio, i + 1)));
  }
  const grupos = new Map();
  for (const e of eventos) {
    const n = new URL(e.event?.request?.url ?? "x:/").searchParams?.get("consulta");
    if (n === null || n === undefined) continue;
    grupos.set(n, [...(grupos.get(n) ?? []), e]);
  }
  console.log(`${eventos.length} eventos. Campos: ${Object.keys(eventos[0] ?? {}).join(", ")}`);
  console.log("| Consulta | Veces | CPU primera (ms) | CPU mediana (ms) | CPU máxima (ms) | Resultado |\n|---|---|---|---|---|---|");
  for (const [n, lista] of [...grupos].sort((a, b) => a[0] - b[0])) {
    const cpu = lista.map((e) => e.cpuTime).sort((a, b) => a - b);
    console.log(`| ${CONSULTAS[n][0]} ${JSON.stringify(CONSULTAS[n][1])} | ${lista.length} | ${lista[0].cpuTime} | ${cpu[cpu.length >> 1]} | ${cpu.at(-1)} | ${[...new Set(lista.map((e) => e.outcome))].join(", ")} |`);
  }
}
