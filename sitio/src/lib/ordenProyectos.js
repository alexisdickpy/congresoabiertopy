// Orden y búsqueda de la tabla de proyectos por legislador (#184). Se usa en el navegador y en las pruebas.
// Ordenar solo cambia el lugar de las filas, de mayor a menor; los empates quedan por apellido.

import interaccion from "../contenido/interaccion.json" with { type: "json" };
import { normalizar } from "./texto.js";
const tx = interaccion.ordenProyectos;

/** Órdenes posibles: valor en la dirección, texto del selector y campo de la cifra (null = por apellido). */
export const ORDENES = [
  { valor: "", etiqueta: tx.apellido, campo: null },
  { valor: "presentados", etiqueta: tx.presentados, campo: "total" },
  { valor: "ley", etiqueta: tx.ley, campo: "ley" },
  { valor: "tramite", etiqueta: tx.tramite, campo: "tramite" },
  { valor: "archivados", etiqueta: tx.archivados, campo: "archivados" },
];

/** Orden pedido en la dirección; uno desconocido vuelve al orden por apellido. */
export const leerOrden = (valor) => (ORDENES.some((o) => o.valor === valor) ? valor : "");

/** Entradas en el orden pedido. Cada una: { posicion (por apellido), total, ley, tramite, archivados }. */
export function ordenar(entradas, valor) {
  const campo = ORDENES.find((o) => o.valor === valor)?.campo;
  return [...entradas].sort((a, b) => (campo ? b[campo] - a[campo] : 0) || a.posicion - b.posicion);
}

/** Si un nombre ya normalizado tiene todas las palabras buscadas, sin importar acentos ni el orden. */
export const coincide = (nombreNormalizado, busqueda) => normalizar(busqueda).split(" ").every((p) => nombreNormalizado.includes(p));
