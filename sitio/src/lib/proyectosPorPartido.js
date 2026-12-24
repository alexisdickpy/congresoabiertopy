// Proyectos de ley por tema y partido de quienes los firmaron, por cámara (#178). Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Proyectos: los de ley de expedientes.json (#27), ingresados en el período y con al menos un legislador
//   como autor. La cámara es la del legislador, no la de ingreso del proyecto. Cada cámara por separado.
// - Un proyecto cuenta una vez por partido, lo firmen uno o varios de sus legisladores. Si firman
//   legisladores de varios partidos, cuenta una vez en cada uno: las cifras de una fila no se suman, y el
//   total del tema cuenta cada proyecto una sola vez. Con dos temas, cuenta en los dos.
// - Firmantes: legisladores distintos del partido que firmaron alguno de esos proyectos. `deUnaPersona`: la
//   mayor cantidad que una misma persona firmó sin otro legislador de su partido. Si es más de la mitad,
//   la cifra depende de una persona (`concentrada`).
// - Tema: clasificación propia (lib/temas.js). Partido: el que la API registra para el período, sin fecha.
// - Partidos de más a menos legisladores en ejercicio en la cámara, nunca por cantidad de proyectos: no es
//   un ranking. Temas de más a menos proyectos en la cámara; el de reserva, al final.

import { fuente } from "./datos.js";
import { PROYECTO_DE_LEY } from "./expedientes.js";
import { indice } from "./ficha.js";
import { partidoUnificado } from "./partidos.js";
import { perfilesDePartidos } from "./perfilPartidos.js";
import { temas, temasDeProyectos } from "./temas.js";

const porPeriodo = new Map();

/** Cifras de un grupo de firmas: Map de idProyecto a los legisladores del partido que lo firmaron. */
function cifras(proyectos) {
  const solos = new Map();
  for (const firmantes of proyectos.values()) {
    if (firmantes.size !== 1) continue;
    const [id] = firmantes;
    solos.set(id, (solos.get(id) ?? 0) + 1);
  }
  const deUnaPersona = Math.max(0, ...solos.values());
  return {
    proyectos: proyectos.size,
    firmantes: new Set([...proyectos.values()].flatMap((f) => [...f])).size,
    deUnaPersona,
    concentrada: deUnaPersona * 2 > proyectos.size,
  };
}

/**
 * { maximo, camaras: [{ camara, nombre, total, partidos: [{ id, sigla, nombre, clase, url, ...cifras }],
 * temas: [{ id, nombre, total, celdas }] }] }. Una celda por partido, en su orden, con
 * { proyectos, firmantes, deUnaPersona, concentrada }, o null si no tiene proyectos del tema. `maximo` es la
 * celda más alta de las dos cámaras, para dibujarlas con la misma escala.
 */
export function proyectosPorPartido(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const { legisladores } = indice(periodo);
  // Cámara → partido → proyecto → legisladores que lo firmaron.
  const firmas = new Map();
  for (const e of fuente(periodo, "expedientes.json")) {
    if (e.tipoProyecto !== PROYECTO_DE_LEY) continue;
    const l = legisladores.get(Number(e.idLegislador));
    const partido = partidoUnificado(l?.partidoPolitico)?.id;
    if (!partido) continue;
    const deCamara = firmas.get(l.camaraParlamentario) ?? firmas.set(l.camaraParlamentario, new Map()).get(l.camaraParlamentario);
    const dePartido = deCamara.get(partido) ?? deCamara.set(partido, new Map()).get(partido);
    if (!dePartido.has(e.idProyecto)) dePartido.set(e.idProyecto, new Set());
    dePartido.get(e.idProyecto).add(l.idLegislador);
  }

  const perfiles = perfilesDePartidos(periodo);
  const camaras = perfiles[0].camaras.map(({ camara, nombre }, n) => {
    const deCamara = firmas.get(camara) ?? new Map();
    const partidos = perfiles
      .filter((p) => deCamara.has(p.id))
      .sort((a, b) => b.camaras[n].legisladores - a.camaras[n].legisladores)
      .map((p) => ({
        id: p.id,
        sigla: p.sigla,
        nombre: p.nombreConocido && p.nombreConocido !== p.sigla ? `${p.nombre} (${p.nombreConocido})` : p.nombre,
        clase: p.clase,
        url: p.url,
        ...cifras(deCamara.get(p.id)),
      }));
    const todos = new Set([...deCamara.values()].flatMap((x) => [...x.keys()]));
    const temasDe = new Map([...todos].map((idProyecto) => [idProyecto, temasDeProyectos([{ periodo, idProyecto }]).filtro]));
    const filas = temas()
      .map((t) => ({
        id: t.id,
        nombre: t.nombre,
        reserva: t.reserva,
        total: [...todos].filter((id) => temasDe.get(id).includes(t.id)).length,
        celdas: partidos.map((p) => {
          const delTema = new Map([...deCamara.get(p.id)].filter(([id]) => temasDe.get(id).includes(t.id)));
          return delTema.size ? cifras(delTema) : null;
        }),
      }))
      .filter((t) => t.total > 0)
      .sort((a, b) => a.reserva - b.reserva || b.total - a.total);
    return { camara, nombre, total: todos.size, partidos, temas: filas };
  });
  const maximo = Math.max(...camaras.flatMap((c) => c.temas.flatMap((t) => t.celdas.map((x) => x?.proyectos ?? 0))));
  const resultado = { maximo, camaras };
  porPeriodo.set(periodo, resultado);
  return resultado;
}
