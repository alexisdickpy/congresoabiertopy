// Búsqueda en los videos del Senado (#197). Se usa en la compilación y en el navegador.
import { normalizar } from "../lib/texto.js";

/** Lo que se puede escribir para encontrar una sesión, además de sus proyectos: tipo, número y fecha. */
export function claveDeSesion({ tipo, numero, fecha }) {
  const [anio, mes, dia] = fecha.split("-");
  const largo = new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-PY", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return normalizar(`${tipo} ${numero} ${dia}/${mes}/${anio} ${largo}`);
}

/** Lo buscado: cada palabra, y las fechas como 16/12/2026 enteras. */
export function palabrasDe(busqueda) {
  const fechas = [];
  const resto = String(busqueda).replace(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g, (_, dia, mes, anio) => {
    fechas.push(`${dia.padStart(2, "0")} ${mes.padStart(2, "0")} ${anio}`);
    return " ";
  });
  return [...fechas, ...normalizar(resto).split(" ").filter(Boolean)];
}
/** Tienen que estar todas, cada una al comienzo de alguna palabra del texto. */
export const contiene = (clave, palabras) => palabras.every((p) => ` ${clave}`.includes(` ${p}`));
