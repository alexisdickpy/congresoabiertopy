// Declaraciones juradas de bienes de los legisladores (#46). Sin HTML. Lee datos/propios/declaraciones.json, una lectura
// propia del portal de la Contraloría. Solo fechas y enlaces al documento oficial: ni bienes ni montos. Las cámaras no se suman.
//
// Criterios (docs/metodologia.md):
// - Cada persona se cuenta una vez, por la última declaración presentada desde el 30/06/2023.
// - Los totales son sobre los legisladores en ejercicio, sin los senadores vitalicios. Quienes ya no ejercen y los
//   vitalicios figuran en la lista, señalados.
// - `aMano`: el documento no dice que la persona es legisladora; se la reconoció por el nombre completo y la fecha.
import { fichas } from "./asistencia.js";
import { fuente, leerJson, periodos } from "./datos.js";
import { proporcion } from "./ficha.js";
import { VITALICIO } from "./portada.js";
import { normalizar } from "./texto.js";

export const PORTAL = "https://portaldjbr.contraloria.gov.py/portaldjbr/";
export const LICENCIA = new URL("/licencia", PORTAL).href;
/** El PDF oficial de una declaración. */
export const pdf = (id) => `https://portaldjbr.contraloria.gov.py/portal-djbr/api/consultas/djb-descargarpdf/${id}`;

/** Cuántas personas según el año de su última declaración: [{ anio, ...proporcion }], del más nuevo al más viejo. */
export function porAnio(personas) {
  const veces = new Map();
  for (const p of personas) veces.set(p.ultima.fecha.slice(0, 4), (veces.get(p.ultima.fecha.slice(0, 4)) ?? 0) + 1);
  return [...veces].sort((a, b) => b[0].localeCompare(a[0])).map(([anio, cantidad]) => ({ anio, ...proporcion(cantidad, personas.length) }));
}

const datos = () => leerJson("propios/declaraciones.json");

/** { leido, lista: [{ id, fecha, motivo, aMano?, url }] } de un legislador, de la más reciente a la más antigua. */
export function declaracionesDe(idLegislador) {
  const { leido, legisladores } = datos();
  return { leido, lista: (legisladores[idLegislador] ?? []).map((d) => ({ ...d, url: pdf(d.id) })).reverse() };
}

let guardado;

/** { leido, camaras: [senado, diputados] }: en ejercicio, con y sin declaración encontrada, y aparte los demás. */
export function declaraciones() {
  if (guardado) return guardado;
  const todos = fuente(periodos().find((p) => p.vigente).id, "legisladores.json");
  const vitalicios = new Set(todos.filter((l) => l.tipoParlamentario === VITALICIO).map((l) => l.idLegislador));
  const personas = fichas(new Set(todos.map((l) => l.idLegislador)))
    .map((p) => {
      const { lista } = declaracionesDe(p.id);
      return { ...p, aparte: vitalicios.has(p.id) ? "vitalicio" : p.vigente ? null : "yaNoEjerce", declaraciones: lista, ultima: lista[0] ?? null };
    })
    .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
  const camaras = ["senado", "diputados"].map((id) => {
    const suyos = personas.filter((p) => p.camara === id);
    const actuales = suyos.filter((p) => !p.aparte);
    const con = actuales.filter((p) => p.ultima);
    return { id, encontradas: proporcion(con.length, actuales.length), con, sin: actuales.filter((p) => !p.ultima), anteriores: suyos.filter((p) => p.aparte && p.ultima), anios: porAnio(con) };
  });
  guardado = { leido: datos().leido, camaras };
  return guardado;
}
