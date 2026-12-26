// Filtro y búsqueda del explorador de votaciones (#195). Sin HTML: corre en el navegador.
import { normalizar } from "../lib/texto.js";

const VOTOS = ["SI", "BLANCO", "NO"];

/** Votaciones que cumplen los filtros: { tipo, texto, soloNuevas }. Un filtro vacío no filtra. */
export function filtrar(votaciones, { tipo = "", texto = "", soloNuevas = false }) {
  const partes = normalizar(texto).split(/\s+/).filter(Boolean);
  return votaciones.filter((v) => {
    if (tipo && v.tipo !== tipo) return false;
    if (soloNuevas && !v.nueva) return false;
    if (!partes.length) return true;
    const donde = normalizar([v.asunto, v.rotulo, v.si, v.resultado, ...v.expedientes, v.fecha.split("-").reverse().join("/")].join(" "));
    return partes.every((p) => donde.includes(p));
  });
}

/** SI, BLANCO, NO, o null si el diputado (su posición en la lista) no figura en la planilla. */
export const votoDe = (votacion, k) => VOTOS[votacion.votos.findIndex((grupo) => grupo.includes(k))] ?? null;
