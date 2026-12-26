// Búsqueda en la lista de viajes oficiales (#199). Se usa en la compilación y en el navegador.
import { normalizar } from "./texto.js";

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
