// Datos de "Preguntale a un partido" (#100), preparados al compilar. Sin HTML: la respuesta la arma preguntaPartido.js.
//
// Criterios:
// - Propuestas y votaciones: las del test de afinidad (lib/testAfinidad.js), con su misma regla de posición: la opción
//   con más votos entre los votos emitidos del partido. "A favor" es el voto que la pregunta indica en votoAFavor.
// - Partido: el partido unificado que la API registra para cada legislador en el período, no por fecha. Los
//   independientes no entran: no son un partido y no tienen una posición común.
// - Orden de los partidos: el de sus perfiles, de más a menos legisladores en ejercicio. No es un ranking.
import { POSICION } from "../lib/afinidad.js";
import { posicionDe } from "../lib/coincidencia.js";
import { indice, valor } from "../lib/ficha.js";
import { esVotoEmitido, mayoriaDe } from "../lib/mayoria.js";
import { clasePartido, partidoUnificado } from "../lib/partidos.js";
import { perfilesDePartidos } from "../lib/perfilPartidos.js";
import { datosDelTest, letraDe } from "../lib/testAfinidad.js";
import textos from "./textos.json" with { type: "json" };

const { cortas } = textos.preguntale;

const OPUESTO = { SI: "NO", NO: "SI" };
/** Clase del color de un partido sin color propio: los independientes. */
const SIN_PARTIDO = "partido-otro";

/** "¿Crear un registro?" → "Crear un registro". */
export const tituloDe = (pregunta) => pregunta.trim().replace(/^¿\s*/, "").replace(/\s*\?$/, "");

/** Versión corta de una propuesta, para que la frase se lea entera (textos.json). La completa va debajo. */
function corta(id) {
  if (!cortas[id]) throw new Error(`Falta la versión corta de la propuesta ${id} en Preguntale a un partido`);
  return cortas[id];
}

/**
 * { partidos: [{ id, sigla, nombre, clase }], propuestas: [{ id, titulo, frase, explicacion, numeroLey, ley,
 * votaciones: [{ id, camara, fecha, url, votos }] }] }. `votos` va en el orden de `partidos`: null si el partido no
 * tuvo legisladores en la votación, o [posición (letra), a favor, en contra, otros votos emitidos, sin voto emitido].
 */
export function datosPreguntaPartido(periodo) {
  const { legisladores, votos } = indice(periodo);
  const partidos = perfilesDePartidos(periodo)
    .filter((p) => p.clase !== SIN_PARTIDO)
    .map((p) => ({ id: p.id, sigla: p.sigla, nombre: p.nombre, clase: p.clase }));

  const propuestas = datosDelTest(periodo).preguntas.map((p) => ({
    id: p.id,
    titulo: tituloDe(p.pregunta),
    frase: corta(p.id),
    explicacion: p.explicacion,
    numeroLey: p.numeroLey,
    ley: p.ley,
    votaciones: p.votaciones.map((v) => {
      const porPartido = new Map();
      for (const voto of votos.get(v.id) ?? []) {
        const texto = valor(legisladores.get(Number(voto.idLegislador))?.partidoPolitico);
        if (!texto) continue;
        const { id } = partidoUnificado(texto);
        if (!partidos.some((x) => x.id === id) && clasePartido(texto) !== SIN_PARTIDO) throw new Error(`Falta el partido ${id} en Preguntale a un partido`);
        porPartido.set(id, [...(porPartido.get(id) ?? []), voto.sentidoVotacion]);
      }
      return {
        id: v.id,
        camara: v.camara,
        fecha: v.fecha.split("-").reverse().join("/"),
        url: v.url,
        votos: partidos.map(({ id }) => {
          const sentidos = porPartido.get(id);
          if (!sentidos) return null;
          const posicion = posicionDe(mayoriaDe(sentidos));
          const emitidos = sentidos.filter(esVotoEmitido);
          const favor = emitidos.filter((s) => s === p.votoAFavor).length;
          const contra = emitidos.filter((s) => s === OPUESTO[p.votoAFavor]).length;
          return [posicion ? letraDe(posicion, p.votoAFavor) : POSICION.sinMayoria, favor, contra, emitidos.length - favor - contra, sentidos.length - emitidos.length];
        }),
      };
    }),
  }));
  return { partidos, propuestas };
}
