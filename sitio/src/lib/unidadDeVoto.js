// Unidad de voto en cada partido: votos que coincidieron con la mayoría de su partido, por cámara (#176).
// Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Votaciones: todas las nominales del período, de cualquier tipo de expediente, y la misma mayoría que en
//   los votos distintos a la mayoría de cada legislador (#39, mayoriasDelPeriodo).
// - Cuentan las votaciones en que emitieron voto al menos MINIMO_VOTANTES legisladores del partido y no hubo
//   empate en el primer lugar. Con dos votantes, si difieren hay empate, así que la cifra solo podría dar 100%.
// - Cifra: votos iguales a la mayoría ÷ votos emitidos por el partido en esas votaciones. AUSENTE y NO VOTA
//   no son votos emitidos: ni coinciden ni difieren.
// - Están todos los partidos con perfil, también los que no tienen cifra. Cada cámara por separado. Partido:
//   el que la API registra para el período, sin fecha.

import { indice, proporcion, valor } from "./ficha.js";
import { mayoriasDelPeriodo } from "./legisladores.js";
import { perfilesDePartidos } from "./perfilPartidos.js";

/** Legisladores de un partido que tienen que haber emitido voto para que la votación cuente. */
export const MINIMO_VOTANTES = 3;

const porPeriodo = new Map();

/**
 * { camaras: [{ camara, nombre }], partidos }. Un partido por perfil, en su orden (de más a menos
 * legisladores en ejercicio, no por la cifra): { id, sigla, nombre, clase, url, celdas }, con una celda por
 * cámara, o null si el partido no emitió votos en ella: { votaciones, maximo, ...proporcion }. `maximo` es la
 * mayor cantidad de sus legisladores que emitieron voto en una misma votación; sin votaciones que cuenten,
 * `votaciones` es 0 y no hay cifra.
 */
export function unidadDeVoto(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const i = indice(periodo);
  const mayorias = mayoriasDelPeriodo(periodo);
  const cuentas = new Map();
  for (const [idVotacion, votos] of i.votos) {
    const legislador = (v) => i.legisladores.get(Number(v.idLegislador));
    const camara = votos.map((v) => valor(legislador(v)?.camaraParlamentario)).find(Boolean);
    for (const [texto, m] of mayorias.get(idVotacion).partido) {
      if (!m.votantes) continue;
      const clave = `${camara}|${texto}`;
      if (!cuentas.has(clave)) cuentas.set(clave, { votaciones: 0, votos: 0, iguales: 0, maximo: 0 });
      const c = cuentas.get(clave);
      c.maximo = Math.max(c.maximo, m.votantes);
      if (m.votantes < MINIMO_VOTANTES || !m.mayoria) continue;
      c.votaciones++;
      c.votos += m.votantes;
      c.iguales += votos.filter((v) => v.sentidoVotacion === m.mayoria && valor(legislador(v)?.partidoPolitico) === texto).length;
    }
  }
  const perfiles = perfilesDePartidos(periodo);
  const resultado = {
    camaras: perfiles[0].camaras.map(({ camara, nombre }) => ({ camara, nombre })),
    partidos: perfiles.map((p) => ({
      id: p.id,
      sigla: p.sigla,
      nombre: p.nombreConocido && p.nombreConocido !== p.sigla ? `${p.nombre} (${p.nombreConocido})` : p.nombre,
      clase: p.clase,
      url: p.url,
      celdas: p.camaras.map(({ camara }) => {
        const texto = p.textos.find((t) => t.camara === camara)?.texto;
        const c = cuentas.get(`${camara}|${texto}`);
        return c ? { votaciones: c.votaciones, maximo: c.maximo, ...proporcion(c.iguales, c.votos) } : null;
      }),
    })),
  };
  porPeriodo.set(periodo, resultado);
  return resultado;
}
