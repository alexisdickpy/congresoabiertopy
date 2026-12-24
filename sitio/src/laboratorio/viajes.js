// Viajes oficiales de los legisladores (#199). Sin HTML. Lee laboratorio/datos/viajes.json, que genera
// laboratorio/viajes.py con las listas de cada cámara, que van siempre por separado.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizar } from "../lib/texto.js";
import { paisesDe } from "./viajesGraficos.js";
import { fichas } from "./votaciones.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "viajes.json");
/** Aviso que el Senado agrega al final del motivo, a veces con la devolución del viático. */
const NO_REALIZADO = /[\s.(]*\bviaje\s+no\s+realizado\b(\s+devolvi[oó] la totalidad del vi[aá]tico)?[\s.)]*$/i;

/** { motivo, noRealizado }: el motivo oficial sin ese aviso, que se muestra junto a cada persona. */
export function separarAviso(motivo) {
  const sin = motivo.replace(NO_REALIZADO, "");
  return { motivo: sin === "" ? motivo : sin, noRealizado: NO_REALIZADO.test(motivo) };
}

/**
 * Junta en un viaje a quienes figuran en el Senado con las mismas fechas, tipo, organismo, destino y motivo. No compara
 * viajes parecidos: cualquier diferencia los deja aparte.
 */
export function juntar(registros) {
  const viajes = new Map();
  for (const r of registros) {
    const { motivo, noRealizado } = separarAviso(r.motivo);
    const clave = JSON.stringify([r.fecha, r.hasta, r.tipo, r.organismo, normalizar(r.destino), normalizar(motivo)]);
    if (!viajes.has(clave)) viajes.set(clave, { ...r, motivo, viajeros: [] });
    viajes.get(clave).viajeros.push({ id: r.legisladores[0], asignado: r.asignado, devuelto: r.devuelto, informes: r.informes, noRealizado });
  }
  return [...viajes.values()];
}

/** Lo que se puede escribir para encontrar un viaje. */
function claveDeViaje(v, nombres) {
  const largas = [v.fecha, v.hasta].filter(Boolean).map((f) => {
    const mes = new Date(`${f}T12:00:00Z`).toLocaleDateString("es-PY", { month: "long", year: "numeric", timeZone: "UTC" });
    return `${f.split("-").reverse().join("/")} ${mes}`;
  });
  return normalizar([...nombres, v.grupo, v.destino, ...paisesDe(v.destino), v.motivo, ...largas].filter(Boolean).join(" "));
}

let guardado;

/** { datos, camaras: [{ id, viajes }], anios }. Los viajes, del más reciente al más antiguo. */
export function viajes() {
  if (guardado) return guardado;
  const datos = JSON.parse(readFileSync(RUTA, "utf-8"));
  const ids = new Set([datos.senado, datos.diputados].flatMap((c) => c.viajes.flatMap((v) => v.legisladores.map(String))));
  const personas = new Map(fichas(ids).map((f) => [f.id, f]));
  const persona = (id) => personas.get(String(id));
  const porId = {
    senado: juntar(datos.senado.viajes),
    diputados: datos.diputados.viajes.map((v) => ({ ...v, viajeros: v.legisladores.map((id) => ({ id })) })),
  };
  const camaras = Object.entries(porId).map(([id, lista]) => ({
    id,
    viajes: lista.map((v) => {
      const viajeros = v.viajeros.map((p) => ({ ...p, ...persona(p.id) }));
      return { ...v, viajeros, clave: claveDeViaje(v, viajeros.map((p) => p.nombre)) };
    }),
  }));
  const anios = [...new Set(camaras.flatMap((c) => c.viajes.filter((v) => !v.fechaDudosa).map((v) => v.fecha.slice(0, 4))))].sort().reverse();
  guardado = { datos, camaras, anios };
  return guardado;
}
