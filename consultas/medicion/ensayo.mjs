// Ensayo sin modelo: supone que el tipo se eligió bien y muestra qué datos saca mal el programa. Para corregir, solo con las de ajuste.
import fs from "node:fs";
import { interpretar } from "../interprete.js";
import { calificar } from "./calificar.js";
const legisladores = JSON.parse(fs.readFileSync(process.argv[2])).datos;
const preguntas = JSON.parse(fs.readFileSync(new URL(`./${process.argv[3] ?? "ajuste"}.json`, import.meta.url)));
let bien = 0;
for (const q of preguntas) {
  const r = interpretar(q.pregunta, { tipo: q.tipo }, legisladores, "2026-12-24");
  if (calificar(q, r) === "acierto") bien++;
  else console.log(q.id, q.pregunta, "\n   esperado", JSON.stringify([q.tipo, q.datos]), "\n   salió   ", JSON.stringify(r));
}
console.log(`${bien} de ${preguntas.length}`);
