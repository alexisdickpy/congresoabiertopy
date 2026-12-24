// Composición de cada cámara por bancada (#183), para /partidos/. Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Los mismos legisladores de la composición por partido (lib/portada.js): en ejercicio y sin los
//   senadores vitalicios. Cada cámara por separado; nunca se suman.
// - La bancada es el texto oficial, sin cambios: dos textos distintos son dos bancadas. Es la que la API
//   registra hoy, sin fecha ni historial. Quien no tiene va en una fila propia, sin bancada registrada.
// - El partido es el actual (lib/afiliaciones.js, #180). Solo ordena y da color: las bancadas cuyos
//   integrantes son todos de un partido van bajo ese partido.

import { clasePartido, siglaDe } from "./partidos.js";
import { enEjercicioPorCamara } from "./portada.js";
import * as rutas from "./rutas.js";

/** Grupos que no son un partido: bancadas con integrantes de varios, y partidos con una sola fila. */
export const VARIOS = "varios-partidos";
export const OTROS = "otros";

const deMasAMenos = (a, b) => b.cantidad - a.cantidad || (a.nombre ?? "").localeCompare(b.nombre ?? "", "es");

/** Reúne elementos por clave, en el orden en que aparecen. */
function agrupar(elementos, clave) {
  const grupos = new Map();
  for (const x of elementos) {
    const k = clave(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  }
  return [...grupos.values()];
}

/** Una fila: una bancada (o, con nombre null, los de un partido sin bancada registrada) y sus integrantes. */
function fila(miembros) {
  const partidos = agrupar(miembros, (f) => f.partidoUnificado?.id ?? null)
    .map((m) => ({ id: m[0].partidoUnificado?.id ?? null, sigla: siglaDe(m[0].partidoActual), cantidad: m.length }))
    .sort((a, b) => b.cantidad - a.cantidad);
  const orden = new Map(partidos.map((p, n) => [p.id, n]));
  return {
    nombre: miembros[0].bancada,
    cantidad: miembros.length,
    partidos,
    integrantes: miembros
      .map((f) => ({ nombre: f.nombre, url: f.url, sigla: siglaDe(f.partidoActual), clase: clasePartido(f.partidoActual), partido: f.partidoUnificado?.id ?? null }))
      .sort((a, b) => orden.get(a.partido) - orden.get(b.partido)),
  };
}

/**
 * Grupos de filas de una cámara, a partir de sus legisladores: primero cada partido con dos filas o más,
 * de más a menos legisladores; después, las bancadas con integrantes de varios partidos y, al final, los
 * partidos con una sola fila. Dentro de cada grupo, de más a menos integrantes y al final los que no
 * tienen bancada registrada.
 */
export function gruposDeBancadas(miembros) {
  const filas = [
    ...agrupar(miembros.filter((f) => f.bancada), (f) => f.bancada),
    ...agrupar(miembros.filter((f) => !f.bancada), (f) => f.partidoUnificado?.id ?? null),
  ].map(fila);
  const varios = filas.filter((x) => x.partidos.length > 1);
  const porPartido = agrupar(filas.filter((x) => x.partidos.length === 1), (x) => x.partidos[0].id);
  const grupo = (id, suyas) => ({
    id,
    cantidad: suyas.reduce((n, x) => n + x.cantidad, 0),
    bancadas: suyas.filter((x) => x.nombre).length,
    filas: suyas.sort((a, b) => Number(!a.nombre) - Number(!b.nombre) || deMasAMenos(a, b)),
  });
  const conTitulo = porPartido
    .filter((f) => f.length > 1 && f[0].partidos[0].id)
    .map((f) => {
      const { id, sigla } = f[0].partidos[0];
      return { ...grupo(id, f), sigla, clase: f[0].integrantes[0].clase, url: rutas.partidos(id) };
    })
    .sort((a, b) => b.cantidad - a.cantidad || a.sigla.localeCompare(b.sigla, "es"));
  const ids = new Set(conTitulo.map((g) => g.id));
  const otros = porPartido.filter((f) => !ids.has(f[0].partidos[0].id)).flat();
  return [...conTitulo, ...(varios.length ? [grupo(VARIOS, varios)] : []), ...(otros.length ? [grupo(OTROS, otros)] : [])];
}

/** Las dos cámaras, cada una con sus totales y sus grupos de bancadas. */
export function composicionPorBancada(periodo) {
  return enEjercicioPorCamara(periodo).map(({ camara, nombre, miembros }) => {
    const grupos = gruposDeBancadas(miembros);
    const filas = grupos.flatMap((g) => g.filas);
    return {
      camara,
      nombre,
      total: miembros.length,
      bancadas: filas.filter((x) => x.nombre).length,
      deUnaPersona: filas.filter((x) => x.nombre && x.cantidad === 1).length,
      sinBancada: miembros.filter((f) => !f.bancada).length,
      grupos,
    };
  });
}

/**
 * Los partidos del gráfico de una cámara (lib/burbujas.js), de más a menos legisladores: sus siglas, su
 * cantidad y sus filas, cada una con su posición `n` en la lista completa. Las bancadas con integrantes de
 * varios partidos van solas, con las siglas de todos.
 */
export function partidosDelGrafico({ grupos }) {
  let n = 0;
  const sueltos = grupos.flatMap((g) => {
    const filas = g.filas.map((x) => ({ ...x, n: n++ }));
    if (g.url) return [{ id: g.id, filas }];
    return g.id === VARIOS ? filas.map((x) => ({ id: `${VARIOS}-${x.n}`, filas: [x] })) : agrupar(filas, (x) => x.partidos[0].id).map((f) => ({ id: f[0].partidos[0].id, filas: f }));
  });
  return sueltos
    .map((p) => {
      const cantidad = p.filas.reduce((s, x) => s + x.cantidad, 0);
      const siglas = p.filas[0].partidos.map((x) => x.sigla ?? "").filter(Boolean).join(" y ");
      return { ...p, cantidad, clase: p.filas[0].integrantes[0].clase, sigla: siglas || null };
    })
    .sort((a, b) => b.cantidad - a.cantidad || (a.sigla ?? "").localeCompare(b.sigla ?? "", "es"));
}
