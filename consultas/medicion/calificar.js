// Compara una interpretación con la respuesta esperada.
import { normalizar } from "../../mcp/datos.js";
import { SIN_RESPUESTA } from "../tipos.js";

/** Coincide si están todas las palabras necesarias y no sobra ninguna (vale el comienzo de la palabra). */
function mismoTexto(esperado, hallado) {
  const palabras = normalizar(hallado).split(" ").filter(Boolean);
  if (!esperado) return !palabras.length;
  const es = (p, raices) => raices.some((r) => p.startsWith(normalizar(r).slice(0, Math.max(3, r.length - 2))));
  return esperado.debe.every((r) => palabras.some((p) => es(p, [r]))) && palabras.every((p) => es(p, [...esperado.debe, ...esperado.puede, "ley", "proyecto"]));
}

/** Las preguntas de 2026-12-24 son anteriores a los asuntos y a los proyectos de cada persona, que hoy responden mejor. */
const DE_CANTIDAD = /^(cuant|mas_)/;
function coincide({ tipo, datos }, r) {
  if (tipo === "estadisticas") return r.tipo === "asunto" && DE_CANTIDAD.test(r.datos.asunto);
  if (tipo === "ficha_de_legislador" && r.tipo === "proyectos_de_legislador") return datos.persona === r.datos.persona && !r.datos.texto;
  if (tipo !== r.tipo) return false;
  const { texto, ...resto } = datos;
  const { texto: hallado, ...otros } = r.datos;
  if (!mismoTexto(texto, hallado ?? "")) return false;
  const claves = new Set([...Object.keys(resto), ...Object.keys(otros)]);
  return [...claves].every((k) => resto[k] === otros[k]);
}

/** "acierto"; "grave" si mostraría datos que no corresponden; "leve" si pide aclarar o dice que no hay datos sin necesidad. */
export function calificar(pregunta, r) {
  if ([pregunta, ...(pregunta.alternativas ?? [])].some((e) => coincide(e, r))) return "acierto";
  return SIN_RESPUESTA.includes(r.tipo) ? "leve" : "grave";
}
