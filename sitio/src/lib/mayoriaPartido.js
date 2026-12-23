// Votos que coincidieron con la mayoría de su partido, por partido y cámara (#176). Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Votaciones: todas las nominales del período, de cualquier tipo de expediente, y la misma mayoría que en
//   los votos distintos a la mayoría de cada legislador (#39, mayoriasDelPeriodo).
// - Cuentan las votaciones en que emitieron voto al menos MINIMO_VOTANTES legisladores del partido y no hubo
//   empate en el primer lugar. Con dos votantes, si difieren hay empate, así que la cifra solo podría dar 100%.
// - Cifra: votos iguales a la mayoría ÷ votos emitidos por el partido en esas votaciones. AUSENTE y NO VOTA
//   no son votos emitidos: ni coinciden ni difieren.
// - Segunda cifra, solo en las votaciones con desacuerdo en la cámara (conDesacuerdo de lib/parecidos.js,
//   #159), porque las casi unánimes suben la primera.
// - Cada cámara por separado. Partido: el que la API registra para el período, sin fecha.

import { indice, proporcion, valor } from "./ficha.js";
import { mayoriasDelPeriodo } from "./legisladores.js";
import { conDesacuerdo } from "./parecidos.js";
import { clasePartido, partidoUnificado, siglaDe } from "./partidos.js";
import { composicion } from "./portada.js";
import * as rutas from "./rutas.js";

/** Legisladores de un partido que tienen que haber emitido voto para que la votación cuente. */
export const MINIMO_VOTANTES = 3;

const porPeriodo = new Map();

/**
 * Por cámara, en el orden de la composición: { camara, nombre, partidos, sinCifra }. Cada partido: { id,
 * texto, sigla, clase, url, votaciones, todas, desacuerdo: { votaciones, ...proporcion } }, de más a menos
 * legisladores en ejercicio (no por la cifra) y, a igualdad, por sigla. `sinCifra` son los partidos que
 * emitieron votos y no tienen ninguna votación que cuente.
 */
export function mayoriaPorPartido(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const i = indice(periodo);
  const mayorias = mayoriasDelPeriodo(periodo);
  const cuentas = new Map();
  for (const [idVotacion, votos] of i.votos) {
    const enDesacuerdo = conDesacuerdo(votos.map((v) => v.sentidoVotacion));
    const camara = votos.map((v) => valor(i.legisladores.get(Number(v.idLegislador))?.camaraParlamentario)).find(Boolean);
    if (!cuentas.has(camara)) cuentas.set(camara, new Map());
    const partidos = cuentas.get(camara);
    for (const [texto, m] of mayorias.get(idVotacion).partido) {
      if (!m.votantes) continue;
      if (!partidos.has(texto)) partidos.set(texto, { todas: { votaciones: 0, votos: 0, iguales: 0 }, desacuerdo: { votaciones: 0, votos: 0, iguales: 0 } });
      if (m.votantes < MINIMO_VOTANTES || !m.mayoria) continue;
      const iguales = votos.filter((v) => v.sentidoVotacion === m.mayoria && valor(i.legisladores.get(Number(v.idLegislador))?.partidoPolitico) === texto).length;
      for (const c of [partidos.get(texto).todas, ...(enDesacuerdo ? [partidos.get(texto).desacuerdo] : [])]) {
        c.votaciones++;
        c.votos += m.votantes;
        c.iguales += iguales;
      }
    }
  }
  const cifra = (c) => ({ votaciones: c.votaciones, ...proporcion(c.iguales, c.votos) });
  const resultado = composicion(periodo).map((c) => {
    const bancas = new Map(c.partidos.map((p) => [p.id, p.cantidad]));
    const filas = [...(cuentas.get(c.camara) ?? [])]
      .map(([texto, x]) => {
        const { id } = partidoUnificado(texto);
        return { id, texto, sigla: siglaDe(texto), clase: clasePartido(texto), url: rutas.partidos(id), todas: cifra(x.todas), desacuerdo: cifra(x.desacuerdo) };
      })
      .sort((a, b) => (bancas.get(b.id) ?? 0) - (bancas.get(a.id) ?? 0) || a.sigla.localeCompare(b.sigla, "es"));
    return {
      camara: c.camara,
      nombre: c.nombre,
      partidos: filas.filter((f) => f.todas.votaciones > 0),
      sinCifra: filas.filter((f) => f.todas.votaciones === 0),
    };
  });
  porPeriodo.set(periodo, resultado);
  return resultado;
}

/** Cifras de un partido unificado en cada cámara donde las tiene: [{ camara, nombre, ...partido }]. */
export const mayoriaDelPartido = (periodo, id) =>
  mayoriaPorPartido(periodo).flatMap((c) => c.partidos.filter((p) => p.id === id).map((p) => ({ ...p, camara: c.camara, nombre: c.nombre })));
