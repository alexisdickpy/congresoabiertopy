// Proyectos de ley presentados por cada legislador, por cámara (#184), para la tabla ordenable. Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Las cifras son las de cada ficha (lib/expedientes.js, #27): proyectos de ley del período en que figura
//   entre los autores, por estado oficial. Un proyecto con varios autores cuenta para cada uno, así que las
//   filas no se suman: el total de la cámara cuenta cada proyecto una sola vez.
// - Estados: PUBLICADO es ley; EN TRAMITE, en trámite; ARCHIVADO y RETIRADO van juntos. Un estado que hoy
//   no existe iría en `otros`, para que nada quede sin contar.
// - Todos los legisladores del período, en ejercicio o no, incluidos los que no presentaron ninguno. Sin los
//   senadores vitalicios, como en la composición. Orden inicial por apellido: no es un ranking.

import { fuente } from "./datos.js";
import { PROYECTO_DE_LEY, expedientesDe } from "./expedientes.js";
import { listado } from "./legisladores.js";
import { clasePartido, siglaDe } from "./partidos.js";
import { CAMARAS, VITALICIO } from "./portada.js";
import * as rutas from "./rutas.js";
import { normalizar, slug } from "./texto.js";

/** Grupo de cada estado oficial. */
const GRUPOS = { PUBLICADO: "ley", "EN TRAMITE": "tramite", ARCHIVADO: "archivados", RETIRADO: "archivados" };
/** Partes de la barra, en orden. */
export const PARTES = ["ley", "tramite", "archivados", "otros"];

/** Cantidades por grupo a partir de una lista de { estado, cantidad }. */
export function agruparEstados(porEstado) {
  const r = { total: 0, ley: 0, tramite: 0, archivados: 0, otros: 0 };
  for (const { estado, cantidad } of porEstado) {
    r[GRUPOS[estado] ?? "otros"] += cantidad;
    r.total += cantidad;
  }
  return r;
}

const porPeriodo = new Map();

/** [{ camara, nombre, total (cada proyecto una vez), maximo, filas }] */
export function proyectosPorLegislador(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const { enEjercicio, noEjercen } = listado(periodo);
  const deLey = fuente(periodo, "expedientes.json").filter((e) => e.tipoProyecto === PROYECTO_DE_LEY);
  const camaras = CAMARAS.map(({ camara, nombre }) => {
    const filas = [...enEjercicio, ...noEjercen]
      .filter((l) => l.camara === camara && l.tipo !== VITALICIO)
      .map((l) => {
        const cifras = agruparEstados(expedientesDe(l.id, periodo).proyectosDeLey.porEstado);
        const lista = cifras.total ? rutas.expedientesLegislador(l.slug) : null;
        return {
          slug: l.slug,
          url: l.url,
          nombre: l.nombre,
          apellidos: l.apellidos,
          textoBusqueda: normalizar(l.nombre),
          vigente: l.vigente,
          foto: l.foto && rutas.fotoChica(periodo, l.id),
          sigla: siglaDe(l.partidoActual),
          clase: clasePartido(l.partidoActual),
          ...cifras,
          enlaces: {
            total: lista,
            ley: cifras.ley ? rutas.expedientesPorEstado(l.slug, slug("PUBLICADO")) : null,
            tramite: cifras.tramite ? rutas.expedientesPorEstado(l.slug, slug("EN TRAMITE")) : null,
          },
        };
      })
      .sort((a, b) => a.apellidos.localeCompare(b.apellidos, "es") || a.nombre.localeCompare(b.nombre, "es"));
    const ids = new Set([...enEjercicio, ...noEjercen].filter((l) => l.camara === camara && l.tipo !== VITALICIO).map((l) => l.id));
    const unicos = new Map(deLey.filter((e) => ids.has(e.idLegislador)).map((e) => [e.idProyecto, e]));
    return {
      camara,
      nombre,
      total: agruparEstados([...unicos.values()].map((e) => ({ estado: e.estadoProyecto, cantidad: 1 }))),
      maximo: Math.max(...filas.map((f) => f.total)),
      filas,
    };
  });
  porPeriodo.set(periodo, camaras);
  return camaras;
}
