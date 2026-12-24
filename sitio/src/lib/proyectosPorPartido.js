// En qué temas se concentran los proyectos de ley que firmó cada partido, por cámara (#178). Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Proyectos: los de ley de expedientes.json (#27), ingresados en el período y con al menos un legislador
//   como autor. La cámara es la del legislador, no la de ingreso del proyecto. Cada cámara por separado.
// - Un proyecto cuenta una vez por partido, lo firmen uno o varios de sus legisladores. Si firman
//   legisladores de varios partidos, cuenta una vez en cada uno: las cifras de una fila no se suman, y el
//   total del tema cuenta cada proyecto una sola vez. Con dos temas, cuenta en los dos.
// - Porcentaje (`parte`): proyectos del tema ÷ proyectos del partido en esa cámara. Compara a cada partido
//   consigo mismo, así que no depende de cuántos legisladores tiene. Con proyectos de dos temas, los
//   porcentajes pueden sumar más de 100. Referencia: la misma cuenta con todos los proyectos de la cámara.
// - Firmantes: legisladores distintos del partido que firmaron alguno de esos proyectos. `deUnaPersona`: la
//   mayor cantidad que una misma persona firmó sin otro legislador de su partido. Si es más de la mitad,
//   la cifra depende de una persona (`concentrada`).
// - Tema: clasificación propia (lib/temas.js). Partido: el actual (lib/afiliaciones.js).
// - Partidos de más a menos legisladores en ejercicio en la cámara, nunca por cantidad de proyectos: no es
//   un ranking. Temas de más a menos proyectos en la cámara; el de reserva, al final.

import { partidoActual } from "./afiliaciones.js";
import { fuente } from "./datos.js";
import { PROYECTO_DE_LEY } from "./expedientes.js";
import { indice } from "./ficha.js";
import { partidoUnificado } from "./partidos.js";
import { perfilesDePartidos } from "./perfilPartidos.js";
import { temas, temasDeProyectos } from "./temas.js";

/** Temas de cada partido a la vista: los de mayor porcentaje, sin el de reserva. */
export const TEMAS_PRINCIPALES = 3;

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
 * { maximo, camaras: [{ camara, nombre, total, partidos: [{ id, sigla, nombre, clase, url, ...cifras,
 * principales }], temas: [{ id, nombre, total, parte, celdas }] }] }. Una celda por partido, en su orden, con
 * { proyectos, firmantes, deUnaPersona, concentrada, parte }, o null si no tiene proyectos del tema.
 * `principales`: { id, nombre, habitual (la parte de ese tema en toda la cámara), ...celda }. `maximo` es la
 * parte más alta que se dibuja, para usar la misma escala en todas las tarjetas.
 */
export function proyectosPorPartido(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const { legisladores } = indice(periodo);
  // Cámara → partido → proyecto → legisladores que lo firmaron.
  const firmas = new Map();
  for (const e of fuente(periodo, "expedientes.json")) {
    if (e.tipoProyecto !== PROYECTO_DE_LEY) continue;
    const l = legisladores.get(Number(e.idLegislador));
    const partido = partidoUnificado(partidoActual(l))?.id;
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
      .map((t) => ({ t, total: [...todos].filter((id) => temasDe.get(id).includes(t.id)).length }))
      .map(({ t, total }) => ({
        id: t.id,
        nombre: t.nombre,
        reserva: t.reserva,
        total,
        parte: total / todos.size,
        celdas: partidos.map((p) => {
          const delTema = new Map([...deCamara.get(p.id)].filter(([id]) => temasDe.get(id).includes(t.id)));
          return delTema.size ? { ...cifras(delTema), parte: delTema.size / p.proyectos } : null;
        }),
      }))
      .filter((t) => t.total > 0)
      .sort((a, b) => a.reserva - b.reserva || b.total - a.total);
    const conPrincipales = partidos.map((p, k) => ({
      ...p,
      principales: filas
        .filter((t) => t.celdas[k] && !t.reserva)
        .map((t) => ({ id: t.id, nombre: t.nombre, habitual: t.parte, ...t.celdas[k] }))
        .sort((a, b) => b.parte - a.parte)
        .slice(0, TEMAS_PRINCIPALES),
    }));
    return { camara, nombre, total: todos.size, partidos: conPrincipales, temas: filas };
  });
  const maximo = Math.max(...camaras.flatMap((c) => c.partidos.flatMap((p) => p.principales.flatMap((t) => [t.parte, t.habitual]))));
  const resultado = { maximo, camaras };
  porPeriodo.set(periodo, resultado);
  return resultado;
}
