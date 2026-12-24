// Cambios de partido conocidos que la API todavía no registra (datos/propios/afiliaciones.json, #180). Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Dato propio, con fecha y fuentes. El valor oficial no cambia y se sigue mostrando junto al cambio.
// - Vale para el partido actual: listado, ficha, composición, mapa y proyectos presentados. Los votos
//   siguen con el partido que registra la API, porque el cambio no describe los votos anteriores.
// - Cada entrada guarda el texto oficial que corrige. Si la API publica otro, deja de aplicarse sola.

import { afiliaciones } from "./datos.js";

/** Cambio de partido vigente de un registro oficial de legislador, o null. */
export const cambioDePartido = (l) =>
  afiliaciones().find((a) => a.idLegislador === l?.idLegislador && a.periodoLegislativo === l.periodoLegislativo && a.partidoOficial === l.partidoPolitico) ?? null;

/** Partido actual de un registro oficial: el del cambio conocido o, si no hay, el texto oficial. */
export const partidoActual = (l) => cambioDePartido(l)?.partidoActual ?? l?.partidoPolitico;
