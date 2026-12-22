// Porcentajes de votos iguales entre dos legisladores (#159). Sin HTML ni lectura de archivos: se usa en la
// compilación (lib/parecidos.js) y en el navegador (componentes MapaParecidos y ComparadorVotos).

/** Votaciones en común que necesita un par para tener porcentaje. */
export const MINIMO_EN_COMUN = 20;
/** Tramos del comparador, por su porcentaje menor. */
export const TRAMOS = [90, 75, 50, 25, 0];
/** Personas con más coincidencia que se muestran al tocar una foto del mapa. */
export const CANTIDAD_CERCANOS = 4;

/** Porcentaje entero, o null si no llegan al mínimo. 100 solo si votaron igual en todas: 99,6 % se muestra como 99. */
export function porcentajeDe(iguales, comun) {
  if (comun < MINIMO_EN_COMUN) return null;
  const p = Math.round((100 * iguales) / comun);
  return p === 100 && iguales < comun ? 99 : p;
}

/** Tramo (posición en TRAMOS) de un porcentaje. */
export const tramoDe = (porcentaje) => TRAMOS.findIndex((minimo) => porcentaje >= minimo);

/** Los pares de una matriz simétrica en una sola lista, sin repetir: (1,0), (2,0), (2,1), (3,0)… */
export const comprimir = (matriz) => matriz.flatMap((fila, a) => fila.slice(0, a));
const lugar = (a, b) => (a > b ? (a * (a - 1)) / 2 + b : (b * (b - 1)) / 2 + a);

/**
 * Las demás personas, de más a menos coincidencia con `persona`: [{ n, iguales, comun, porcentaje }]. A igual
 * proporción, primero la de más votaciones en común y después el orden de la lista (por apellido). Quienes
 * no tienen porcentaje quedan aparte, en `sinCifra`. `datos` es { personas (cantidad), iguales, comun }, con
 * las dos matrices pasadas por comprimir.
 */
export function ordenados(datos, persona) {
  const todas = [];
  for (let n = 0; n < datos.personas; n++) {
    if (n === persona) continue;
    const k = lugar(persona, n);
    todas.push({ n, iguales: datos.iguales[k], comun: datos.comun[k], porcentaje: porcentajeDe(datos.iguales[k], datos.comun[k]) });
  }
  const conCifra = todas
    .filter((x) => x.porcentaje !== null)
    .sort((a, b) => b.iguales / b.comun - a.iguales / a.comun || b.comun - a.comun || a.n - b.n);
  return { filas: conCifra, sinCifra: todas.filter((x) => x.porcentaje === null) };
}
