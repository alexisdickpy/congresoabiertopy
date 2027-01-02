// Declaraciones juradas de bienes de los legisladores (#46). Sin HTML. Lee laboratorio/datos/declaraciones.json, que genera
// laboratorio/declaraciones.py con el portal de la Contraloría. Solo fechas y enlaces: ni bienes ni montos.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fuente } from "../lib/datos.js";
import { normalizar } from "../lib/texto.js";
import { fichas } from "./votaciones.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "declaraciones.json");
const PERIODO = "2023-2028";
export const PORTAL = "https://portaldjbr.contraloria.gov.py/portaldjbr/";
/** El PDF oficial de una declaración. */
export const pdf = (id) => `https://portaldjbr.contraloria.gov.py/portal-djbr/api/consultas/djb-descargarpdf/${id}`;

/** Cuántas personas según el año de su última declaración: [{ anio, cantidad, parte }], del más nuevo al más viejo. */
export function porAnio(personas) {
  const veces = new Map();
  for (const p of personas) veces.set(p.ultima.fecha.slice(0, 4), (veces.get(p.ultima.fecha.slice(0, 4)) ?? 0) + 1);
  return [...veces].sort((a, b) => b[0].localeCompare(a[0])).map(([anio, cantidad]) => ({ anio, cantidad, parte: cantidad / personas.length }));
}

let guardado;

/** { leido, camaras: [senado, diputados] }: con banca, con y sin declaración encontrada; y, aparte, quienes la dejaron y los vitalicios. */
export function declaraciones() {
  if (guardado) return guardado;
  const datos = JSON.parse(readFileSync(RUTA, "utf-8"));
  const legisladores = fuente(PERIODO, "legisladores.json");
  const camaras = [["senado", "SENADORES"], ["diputados", "DIPUTADOS"]].map(([id, nombre]) => {
    const suyos = new Map(legisladores.filter((l) => l.camaraParlamentario.includes(nombre)).map((l) => [String(l.idLegislador), l.tipoParlamentario === "VITALICIO" ? "vitalicio" : l._propio?.vigente ? null : "yaNoEjerce"]));
    const personas = fichas(new Set(suyos.keys()))
      .map((p) => {
        const lista = (datos.legisladores[p.id] ?? []).map((d) => ({ ...d, url: pdf(d.id) })).reverse();
        return { ...p, aparte: suyos.get(p.id), declaraciones: lista, ultima: lista[0] ?? null };
      })
      .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
    const actuales = personas.filter((p) => !p.aparte);
    const con = actuales.filter((p) => p.ultima);
    return { id, total: actuales.length, con, sin: actuales.filter((p) => !p.ultima), anteriores: personas.filter((p) => p.aparte && p.ultima), anios: porAnio(con) };
  });
  guardado = { leido: datos.leido, camaras };
  return guardado;
}
