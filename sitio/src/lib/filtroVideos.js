// Búsqueda en los videos de las sesiones (#197, #236). Se usa en la compilación y en el navegador.
import { normalizar } from "./texto.js";

/**
 * Nombre del proyecto: lo que el título oficial pone entre comillas ("QUE APRUEBA…"), que suele venir después del
 * trámite ("Mensaje del Poder Ejecutivo N.° 336…"). Sin esas comillas, el título entero.
 */
export const nombreDeProyecto = (acapite) => /[“"]\s*(QUE\s[^”"]{15,})/i.exec(acapite)?.[1].trim() ?? acapite;

/** Lo que se puede escribir para encontrar una sesión, además de sus proyectos: tipo, número y fecha. */
export function claveDeSesion({ tipo, numero, fecha }) {
  const [anio, mes, dia] = fecha.split("-");
  const largo = new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-PY", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return normalizar(`${tipo} ${numero ?? ""} ${dia}/${mes}/${anio} ${largo}`);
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

/**
 * Sesiones que coinciden: [{ sesion, hallados }]. Las palabras pueden repartirse entre la sesión y un mismo proyecto
 * ("royalties diciembre 2026"); `hallados` son esos proyectos, y está vacío si coincide la sesión sola.
 */
export function buscarSesiones(sesiones, { texto = "", anio = "" } = {}) {
  const palabras = palabrasDe(texto);
  return sesiones.filter((s) => !anio || s.fecha.startsWith(anio)).flatMap((sesion) => {
    const propia = claveDeSesion(sesion);
    if (contiene(propia, palabras)) return [{ sesion, hallados: [] }];
    const hallados = sesion.votado.filter((p) => contiene(`${propia} ${normalizar(p.titulo)}`, palabras));
    return hallados.length ? [{ sesion, hallados }] : [];
  });
}
