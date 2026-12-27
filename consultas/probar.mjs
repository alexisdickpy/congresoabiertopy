// Prueba corta del servicio publicado (#169): preguntas de tipos distintos y el límite por visitante. Gasta cuota (~120 neuronas).
// node probar.mjs [registro de wrangler tail]: con el registro, resume además el tiempo de procesador.
import fs from "node:fs";

const URL_SERVICIO = "https://congresoabiertopy.com/api/consultas";
const ORIGEN = "https://laboratorio.observatorio-legislativo-py.pages.dev";
const PRUEBAS = [
  ["leyes de salud sancionadas en 2024", "buscar_leyes"],
  ["¿Cómo votó Rafael Filizzola en 2025?", "votos_de_legislador"],
  ["¿Cómo se votó la ley 7528?", "resultado_de_votacion"],
  ["¿Qué senadores tienen más ausencias en votaciones?", "ranking_de_legisladores"],
  ["proyectos sobre transporte público", "buscar_proyectos"],
  ["¿Cómo votó Ovelar?", "aclarar"],
  ["¿Cuánto gana un senador?", "asunto"],
  ["¿Quién tiene más proyectos aprobados?", "asunto"],
  ["proyectos aprobados sobre educación", "buscar_leyes"],
  ["¿Cómo votó el PLRA la ley 7513?", "resultado_de_votacion"],
];
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function preguntar(pregunta, origen = ORIGEN) {
  const inicio = Date.now();
  const r = await fetch(URL_SERVICIO, { method: "POST", headers: { "Content-Type": "application/json", Origin: origen }, body: JSON.stringify({ pregunta }) });
  const texto = await r.text();
  let j = {};
  try {
    j = JSON.parse(texto);
  } catch {
    j = { estado: `no es JSON: ${texto.slice(0, 80)}` };
  }
  return { status: r.status, ms: Date.now() - inicio, j };
}

let fallas = 0;
const anotar = (bien, linea) => {
  if (!bien) fallas += 1;
  console.log(`${bien ? "bien" : "MAL "} | ${linea}`);
};
const ajeno = await preguntar("hola", "https://congresoabiertopy.com");
anotar(ajeno.status === 403, `desde el sitio público: ${ajeno.status}`);
for (const [pregunta, esperado] of PRUEBAS) {
  const { status, ms, j } = await preguntar(pregunta);
  anotar(status === 200 && (j.entendido?.tipo ?? j.estado) === esperado, `${status} ${j.estado} | ${ms} ms | ${pregunta} | ${j.entendido?.texto ?? ""} | ${(j.mensaje ?? "").slice(0, 90)}`);
  await esperar(13000);
}
const envio = await fetch(URL_SERVICIO, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGEN }, body: JSON.stringify({ enviar: true, pregunta: "Prueba automática del despliegue" }) });
anotar(envio.status === 200 && (await envio.json()).estado === "guardada", `guardar una pregunta enviada: ${envio.status}`);
await esperar(13000);
const seguidas = [];
for (let i = 0; i < 8; i++) seguidas.push((await preguntar("hola")).status);
anotar(seguidas.includes(429), `ocho seguidas: ${seguidas.join(" ")}`);

if (process.argv[2]) {
  await esperar(5000);
  // Solo el tiempo y el resultado de cada pedido: el resto del registro no se muestra.
  const crudo = fs.readFileSync(process.argv[2], "utf8");
  const tiempos = [...crudo.matchAll(/"cpuTime":\s*([\d.]+)/g)].map((m) => Number(m[1]));
  const resultados = [...crudo.matchAll(/"outcome":\s*"(\w+)"/g)].map((m) => m[1]);
  console.log(`procesador (ms): ${tiempos.join(" ") || "sin datos"}\nresultado: ${resultados.join(" ")}`);
  anotar(resultados.length > 0 && resultados.every((r) => r === "ok"), "todos los pedidos terminaron");
}
process.exitCode = fallas ? 1 : 0;
