// Ejemplo de la portada para el MCP y la API (#218): la última ley sancionada, primera del listado de leyes
// de la API (que devuelven también las herramientas del MCP), con los valores que publica ese listado. Sin HTML.
import { conjuntos } from "./api.js";
import * as rutas from "./rutas.js";

/** Campos oficiales del listado que se muestran, con el nombre que tienen en la API. */
export const CAMPOS_EJEMPLO = ["numeroLey", "fechaSancion", "origenProyecto"];

export function ejemploDeUso() {
  const [entrada] = conjuntos().find((c) => c.id === "leyes").archivos[0].entradas;
  const [ley] = entrada.datos();
  return {
    api: rutas.archivoApi(entrada.ruta),
    numero: ley.numeroLey,
    fecha: ley.fechaSancion,
    campos: CAMPOS_EJEMPLO.map((campo) => [campo, ley[campo]]),
  };
}
