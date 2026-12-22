// Rankings de legisladores por cámara (alcance acordado en #57). Sin HTML. Usa las cifras de la vista
// comparativa (lib/legisladores.js, comparativa), sin recalcularlas, y nunca suma las cámaras. La lista
// de más "rebeldes" está en lib/votosDistintos.js; aquí, el orden común y las de más "presentes" y más "ausentes" (#160),
// que salen de la misma cifra (ausencias, #29).

import { proporcion } from "./ficha.js";
import { comparativa } from "./legisladores.js";

/** Legisladores por cámara en cada ranking. */
export const CANTIDAD_RANKING = 10;
/** Votaciones nominales en su lista que necesita un legislador para entrar a las listas de más "presentes" y más "ausentes". */
export const MINIMO_VOTACIONES_AUSENCIAS = 100;

/**
 * Hasta `cantidad` filas con al menos `minimo` en el denominador de su cifra (`cifra(fila)`, un objeto
 * de proporcion), de mayor a menor porcentaje. A igual porcentaje, primero la de mayor denominador; si
 * también empatan, queda el orden de entrada (por apellido).
 */
export function masAltos(filas, cifra, { minimo, cantidad = CANTIDAD_RANKING }) {
  return filas
    .map((fila, posicion) => ({ fila, posicion, c: cifra(fila) }))
    .filter(({ c }) => c.total >= minimo)
    .sort((a, b) => b.c.porcentaje - a.c.porcentaje || b.c.total - a.c.total || a.posicion - b.posicion)
    .slice(0, cantidad)
    .map(({ fila }) => fila);
}

/**
 * Ranking de ausencias de una cámara a partir de sus filas de la vista comparativa (en orden por apellido).
 * - filas: hasta `cantidad` legisladores con al menos `minimo` votaciones nominales en su lista, de mayor
 *   a menor porcentaje de votaciones en que figuran como AUSENTE (masAltos).
 * - bajoMinimo: cuántos figuran en menos de `minimo` votaciones nominales.
 */
export function ausenciasDeCamara(filas, { minimo = MINIMO_VOTACIONES_AUSENCIAS, cantidad = CANTIDAD_RANKING } = {}) {
  return {
    filas: masAltos(filas, (f) => f.ausencias, { minimo, cantidad }),
    bajoMinimo: filas.filter((f) => f.ausencias.total < minimo).length,
  };
}

/**
 * Ranking de más "presentes" de una cámara: quienes menos figuran como AUSENTE, con el mismo mínimo y el
 * mismo denominador. Cada fila suma `presencias`, las votaciones en que no figura como AUSENTE (votó o
 * figura como NO VOTA).
 */
export function presenciasDeCamara(filas, { minimo = MINIMO_VOTACIONES_AUSENCIAS, cantidad = CANTIDAD_RANKING } = {}) {
  const conPresencias = filas.map((f) => ({ ...f, presencias: proporcion(f.ausencias.total - f.ausencias.cantidad, f.ausencias.total) }));
  return {
    filas: masAltos(conPresencias, (f) => f.presencias, { minimo, cantidad }),
    bajoMinimo: filas.filter((f) => f.ausencias.total < minimo).length,
  };
}

/** Partes del anillo de participación: votó, NO VOTA y AUSENTE. Suman 1. */
export function participacion({ ausencias, noVota }) {
  const parte = (n) => (ausencias.total ? n / ausencias.total : 0);
  return { voto: parte(ausencias.total - ausencias.cantidad - noVota.cantidad), noVota: parte(noVota.cantidad), ausente: parte(ausencias.cantidad) };
}

const deUnPeriodo = (periodo, lista) => ({
  periodo,
  minimo: MINIMO_VOTACIONES_AUSENCIAS,
  camaras: comparativa(periodo).camaras.map((c) => ({ camara: c.camara, votaciones: c.votaciones, ...lista(c.filas) })),
});

/** Ranking de más "ausentes" de un período, por cámara, en el orden de la vista comparativa. */
export const masAusentes = (periodo) => deUnPeriodo(periodo, ausenciasDeCamara);

/** Ranking de más "presentes" de un período, por cámara, en el orden de la vista comparativa. */
export const masPresentes = (periodo) => deUnPeriodo(periodo, presenciasDeCamara);
