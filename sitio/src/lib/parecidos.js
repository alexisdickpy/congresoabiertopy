// Quiénes votan parecido (#159): coincidencia de votos entre legisladores de una misma cámara, grupos que
// salen de esa coincidencia y posiciones del mapa. Sin HTML y sin librerías.
//
// Criterios (docs/metodologia.md):
// - Cada cámara por separado. Solo las votaciones nominales con desacuerdo: el menor entre SI y NO es al
//   menos DESACUERDO de los votos emitidos (todo menos AUSENTE y NO VOTA).
// - Personas con al menos MINIMO_EMITIDOS votos emitidos en esas votaciones. Un par tiene porcentaje solo
//   con al menos MINIMO_EN_COMUN votaciones en que los dos emitieron voto.
// - Los grupos no usan el partido. Se repite REPETICIONES veces la agrupación por enlace promedio sin una
//   parte de los días de votación, y quedan juntos quienes caen juntos en la mayoría de las repeticiones.
//   Así el resultado no depende de unos pocos días ni del orden de los datos (hay muchas distancias iguales).
// - Cantidad de grupos: la mayor en que todos los grupos tienen al menos MINIMO_GRUPO personas y una firmeza
//   de al menos FIRMEZA_GRUPO. La firmeza de un grupo es su parecido (índice de Jaccard) con el grupo más
//   parecido de cada repetición, en promedio; desde 0,85 un grupo se considera muy estable (Hennig, 2007).
//   Si ninguna cantidad cumple, un solo grupo.
// - Determinista: semilla fija y personas y días siempre en el mismo orden.

import { MINIMO_EN_COMUN } from "./comparador.js";
import { comparativa } from "./legisladores.js";
import { indice } from "./ficha.js";
import { esVotoEmitido } from "./mayoria.js";
import { clasePartido, siglaDe } from "./partidos.js";
import * as rutas from "./rutas.js";

export const DESACUERDO = 0.1;
export const MINIMO_EMITIDOS = 40;
export const REPETICIONES = 500;
/** Parte de los días de votación que se quita al azar en cada repetición. */
export const PARTE_QUITADA = 0.2;
export const MAXIMO_GRUPOS = 6;
export const MINIMO_GRUPO = 3;
export const FIRMEZA_GRUPO = 0.85;
/** Por debajo de cualquiera de las dos, la persona "queda entre dos grupos". */
export const FIRMEZA_PERSONA = 0.9;
export const SILUETA_PERSONA = 0.15;
const SEMILLA = 2026;

/** Números al azar entre 0 y 1, siempre los mismos para una semilla (mulberry32). */
export function azar(semilla) {
  let s = semilla;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Si una votación tuvo desacuerdo, a partir de los sentidos de voto de su lista. */
export function conDesacuerdo(sentidos) {
  const emitidos = sentidos.filter(esVotoEmitido);
  const cuenta = (s) => emitidos.filter((x) => x === s).length;
  return emitidos.length > 0 && Math.min(cuenta("SI"), cuenta("NO")) >= DESACUERDO * emitidos.length;
}

/**
 * Votos iguales entre cada par: iguales[a][b] de comun[a][b]. `votos[p][v]` es el voto emitido de la persona
 * p en la votación v, o undefined. `incluidas` limita el cálculo a esas votaciones.
 */
export function votosEnComun(votos, incluidas) {
  const n = votos.length;
  const iguales = votos.map(() => new Array(n).fill(0));
  const comun = votos.map(() => new Array(n).fill(0));
  // Cada sentido de voto con un número (0 si no emitió voto), para comparar más rápido.
  const numero = new Map();
  const codigos = votos.map((p) =>
    Uint8Array.from(incluidas, (v) => {
      if (!p[v]) return 0;
      if (!numero.has(p[v])) numero.set(p[v], numero.size + 1);
      return numero.get(p[v]);
    }),
  );
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < a; b++) {
      const x = codigos[a];
      const y = codigos[b];
      let i = 0;
      let c = 0;
      for (let v = 0; v < x.length; v++) {
        if (x[v] === 0 || y[v] === 0) continue;
        c++;
        if (x[v] === y[v]) i++;
      }
      iguales[a][b] = iguales[b][a] = i;
      comun[a][b] = comun[b][a] = c;
    }
  }
  return { iguales, comun };
}

/** Distancia de cada par: la parte de sus votaciones en común en que votaron distinto; NaN si no llegan al mínimo. */
const distancias = ({ iguales, comun }, minimo) =>
  comun.map((fila, a) => fila.map((c, b) => (a === b ? 0 : c >= minimo && c > 0 ? 1 - iguales[a][b] / c : NaN)));

/**
 * Agrupación por enlace promedio: une cada vez los dos grupos con menor distancia promedio entre sus
 * miembros. Devuelve, por cantidad de grupos (hasta `maximo`), la lista de grupos (posiciones). Los pares
 * sin distancia no cuentan en el promedio. `orden` es el orden en que se resuelven las distancias iguales.
 */
export function enlacePromedio(distancia, maximo = MAXIMO_GRUPOS, orden = distancia.map((_, i) => i)) {
  let grupos = orden.map((i) => [i]);
  // Suma y cantidad de distancias entre cada par de grupos: al unir dos grupos se suman.
  const suma = orden.map((a) => orden.map((b) => (Number.isNaN(distancia[a][b]) ? 0 : distancia[a][b])));
  const cuantas = orden.map((a) => orden.map((b) => (Number.isNaN(distancia[a][b]) ? 0 : 1)));
  const cortes = new Map();
  if (grupos.length <= maximo) cortes.set(grupos.length, grupos);
  while (grupos.length > 1) {
    let mejor = null;
    for (let i = 0; i < grupos.length; i++) {
      for (let j = i + 1; j < grupos.length; j++) {
        const d = cuantas[i][j] ? suma[i][j] / cuantas[i][j] : 1;
        if (!mejor || d < mejor.d - 1e-12) mejor = { d, i, j };
      }
    }
    const { i, j } = mejor;
    for (const m of [suma, cuantas]) {
      for (let k = 0; k < grupos.length; k++) if (k !== i && k !== j) m[i][k] = m[k][i] = m[i][k] + m[j][k];
      m.splice(j, 1);
      for (const fila of m) fila.splice(j, 1);
    }
    grupos = grupos.map((g, k) => (k === i ? [...g, ...grupos[j]] : g)).filter((_, k) => k !== j);
    if (grupos.length <= maximo) cortes.set(grupos.length, grupos);
  }
  return cortes;
}

/** Grupo de cada persona a partir de la lista de grupos. */
const etiquetas = (grupos) => {
  const e = [];
  grupos.forEach((g, k) => g.forEach((i) => (e[i] = k)));
  return e;
};

const promedio = (lista) => (lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : NaN);

/** Parecido entre dos grupos (Jaccard): personas en los dos ÷ personas en alguno. */
export function jaccard(a, b) {
  const enB = new Set(b);
  const juntas = a.filter((i) => enB.has(i)).length;
  return juntas / (a.length + b.length - juntas);
}

/** Silueta de cada persona: de -1 a 1, cuánto más cerca está de su grupo que del grupo más próximo. */
export function siluetas(distancia, grupos) {
  const e = etiquetas(grupos);
  const media = (i, g) => promedio(g.filter((j) => j !== i && !Number.isNaN(distancia[i][j])).map((j) => distancia[i][j]));
  return distancia.map((_, i) => {
    const propia = media(i, grupos[e[i]]);
    const otra = Math.min(...grupos.map((g, k) => (k === e[i] ? NaN : media(i, g))).filter((x) => !Number.isNaN(x)));
    if (Number.isNaN(propia) || !Number.isFinite(otra)) return 0;
    return Math.max(propia, otra) === 0 ? 0 : (otra - propia) / Math.max(propia, otra);
  });
}

/**
 * Pasa a cada persona al grupo con cuyos miembros cayó junta más veces, en promedio, hasta que nadie cambie.
 * Quien está solo en su grupo no se mueve, para no cambiar la cantidad de grupos.
 * `juntas[a][b]` es la parte de las repeticiones en que a y b quedaron en el mismo grupo.
 */
export function conSuMayoria(grupos, juntas) {
  let actuales = grupos;
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const e = etiquetas(actuales);
    const nuevas = juntas.map((fila, i) => {
      if (actuales[e[i]].length === 1) return e[i];
      const con = actuales.map((g) => promedio(g.filter((j) => j !== i).map((j) => fila[j])) || 0);
      const mejor = con.indexOf(Math.max(...con));
      return con[mejor] > con[e[i]] ? mejor : e[i];
    });
    if (nuevas.every((g, i) => g === e[i])) break;
    actuales = actuales.map((_, k) => nuevas.flatMap((g, i) => (g === k ? [i] : []))).filter((g) => g.length);
  }
  return actuales;
}

/**
 * Grupos de una cámara. `votos` como en votosEnComun; `dias[v]` es el día de la votación v.
 * - grupos: de mayor a menor, cada uno con las posiciones de sus personas.
 * - firmeza: por persona, en qué parte de las repeticiones quedó con más de la mitad de su grupo.
 * - silueta: por persona. entreDos: si "queda entre dos grupos".
 */
export function agrupar(votos, dias, { semilla = SEMILLA, repeticiones = REPETICIONES } = {}) {
  const n = votos.length;
  const votaciones = dias.map((_, v) => v);
  const todas = votosEnComun(votos, votaciones);
  const distancia = distancias(todas, MINIMO_EN_COMUN);
  const unSoloGrupo = { ...todas, distancia, grupos: [votos.map((_, i) => i)], firmezaDeGrupos: [1], firmeza: votos.map(() => 1), silueta: votos.map(() => 0), entreDos: votos.map(() => false) };
  if (n < 2 * MINIMO_GRUPO) return unSoloGrupo;

  const rnd = azar(semilla);
  const distintos = [...new Set(dias)].sort();
  const muestras = [];
  for (let r = 0; r < repeticiones; r++) {
    const quedan = new Set(distintos.filter(() => rnd() >= PARTE_QUITADA));
    // Con menos días hay menos votaciones en común: el mínimo baja en la misma proporción.
    const d = distancias(votosEnComun(votos, votaciones.filter((v) => quedan.has(dias[v]))), Math.round(MINIMO_EN_COMUN * (1 - PARTE_QUITADA)));
    // Orden al azar, para que las distancias iguales no se resuelvan siempre a favor de los mismos.
    const orden = votos.map((_, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    muestras.push(enlacePromedio(d, MAXIMO_GRUPOS, orden));
  }

  for (let k = Math.min(MAXIMO_GRUPOS, Math.floor(n / MINIMO_GRUPO)); k >= 2; k--) {
    const porMuestra = muestras.map((m) => etiquetas(m.get(k)));
    /** Parte de las repeticiones en que dos personas quedaron en el mismo grupo. */
    const juntas = votos.map((_, a) => votos.map((_, b) => porMuestra.filter((e) => e[a] === e[b]).length / repeticiones));
    const grupos = conSuMayoria(enlacePromedio(juntas.map((f) => f.map((x) => 1 - x)), k).get(k), juntas)
      .map((g) => [...g].sort((a, b) => a - b))
      .sort((a, b) => b.length - a.length || a[0] - b[0]);
    const firmezaDeGrupos = grupos.map((g) => promedio(muestras.map((m) => Math.max(...m.get(k).map((h) => jaccard(g, h))))));
    if (grupos.length !== k || !grupos.every((g, n) => g.length >= MINIMO_GRUPO && firmezaDeGrupos[n] >= FIRMEZA_GRUPO)) continue;
    const e = etiquetas(grupos);
    const firmeza = votos.map((_, i) => {
      const otros = grupos[e[i]].filter((j) => j !== i);
      return porMuestra.filter((m) => otros.filter((j) => m[j] === m[i]).length > otros.length / 2).length / repeticiones;
    });
    const silueta = siluetas(distancia, grupos);
    return { ...todas, distancia, grupos, firmezaDeGrupos, firmeza, silueta, entreDos: votos.map((_, i) => firmeza[i] < FIRMEZA_PERSONA || silueta[i] < SILUETA_PERSONA) };
  }
  return unSoloGrupo;
}

/** Vuelta convexa de una lista de puntos [x, y]. */
function envolvente(puntos) {
  const p = [...puntos].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const media = (lista) => {
    const r = [];
    for (const q of lista) {
      while (r.length > 1 && (r.at(-1)[0] - r.at(-2)[0]) * (q[1] - r.at(-2)[1]) - (r.at(-1)[1] - r.at(-2)[1]) * (q[0] - r.at(-2)[0]) <= 0) r.pop();
      r.push(q);
    }
    r.pop();
    return r;
  };
  return [...media(p), ...media(p.reverse())];
}

const redondear = (x) => Math.round(x * 10) / 10;

/**
 * Posiciones del mapa en un lienzo de ancho × alto, con fotos de radio r: cada par queda a una distancia lo
 * más parecida posible a su distancia de votos (escalado multidimensional, SMACOF) y después se separan las
 * fotos que se tapan. `alto` es el máximo: lo que sobra se recorta. Devuelve los puntos, el contorno de cada grupo y el lugar de su nombre.
 */
export function ubicar({ distancia, grupos }, { ancho, alto, r, semilla = SEMILLA }) {
  const n = distancia.length;
  const rnd = azar(semilla);
  const e = etiquetas(grupos);
  const vertical = alto > ancho;
  let mejor = null;
  for (let intento = 0; intento < 12; intento++) {
    let x = distancia.map(() => [rnd() - 0.5, rnd() - 0.5]);
    for (let paso = 0; paso < 250; paso++) {
      x = x.map((p, i) => {
        let sx = 0;
        let sy = 0;
        let w = 0;
        for (let j = 0; j < n; j++) {
          if (j === i || Number.isNaN(distancia[i][j])) continue;
          const dx = p[0] - x[j][0];
          const dy = p[1] - x[j][1];
          const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
          sx += x[j][0] + (distancia[i][j] * dx) / d;
          sy += x[j][1] + (distancia[i][j] * dy) / d;
          w++;
        }
        return w ? [sx / w, sy / w] : p;
      });
    }
    let error = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        if (!Number.isNaN(distancia[i][j])) error += (distancia[i][j] - Math.hypot(x[i][0] - x[j][0], x[i][1] - x[j][1])) ** 2;
      }
    }
    if (!mejor || error < mejor.error - 1e-9) mejor = { error, x };
  }

  // Gira el mapa para que su lado más largo siga el del lienzo, con el grupo más grande primero.
  const centro = [0, 1].map((k) => promedio(mejor.x.map((p) => p[k])));
  let x = mejor.x.map((p) => [p[0] - centro[0], p[1] - centro[1]]);
  const s = (f) => x.reduce((a, p) => a + f(p), 0);
  let giro = 0.5 * Math.atan2(2 * s((p) => p[0] * p[1]), s((p) => p[0] ** 2) - s((p) => p[1] ** 2));
  if (vertical) giro -= Math.PI / 2;
  x = x.map((p) => [p[0] * Math.cos(giro) + p[1] * Math.sin(giro), -p[0] * Math.sin(giro) + p[1] * Math.cos(giro)]);
  const eje = vertical ? 1 : 0;
  const centroDe = (g) => promedio(g.map((i) => x[i][eje]));
  if (grupos.length > 1 && centroDe(grupos[0]) > centroDe(grupos[1])) x = x.map((p) => [-p[0], -p[1]]);

  const margen = r * 1.75;
  const minimo = [0, 1].map((k) => Math.min(...x.map((p) => p[k])));
  const maximo = [0, 1].map((k) => Math.max(...x.map((p) => p[k])));
  const escala = Math.min((ancho - 2 * margen) / (maximo[0] - minimo[0] || 1), (alto - 2 * margen) / (maximo[1] - minimo[1] || 1));
  x = x.map((p) => [ancho / 2 + (p[0] - (minimo[0] + maximo[0]) / 2) * escala, alto / 2 + (p[1] - (minimo[1] + maximo[1]) / 2) * escala]);

  const original = x.map((p) => [...p]);
  const PASOS = 1500;
  for (let paso = 0; paso < PASOS + 200; paso++) {
    const vuelta = Math.max(0, 0.02 * (1 - paso / PASOS));
    x.forEach((p, i) => {
      p[0] += (original[i][0] - p[0]) * vuelta;
      p[1] += (original[i][1] - p[1]) * vuelta;
    });
    for (let q = 0; q < 3; q++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < i; j++) {
          const dx = x[i][0] - x[j][0];
          const dy = x[i][1] - x[j][1];
          const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          const separacion = 2 * r + (e[i] === e[j] ? r * 0.2 : r * 1.9);
          if (d >= separacion) continue;
          const f = (separacion - d) / 2 / d;
          x[i][0] += dx * f;
          x[i][1] += dy * f;
          x[j][0] -= dx * f;
          x[j][1] -= dy * f;
        }
      }
    }
    for (const p of x) {
      p[0] = Math.max(margen, Math.min(ancho - margen, p[0]));
      p[1] = Math.max(margen, Math.min(alto - margen, p[1]));
    }
  }

  // Recorta el alto que sobra arriba y abajo.
  const arriba = Math.min(...x.map((p) => p[1])) - margen;
  for (const p of x) p[1] -= arriba;
  alto = Math.ceil(Math.max(...x.map((p) => p[1])) + margen);

  const VUELTA = 24;
  const holgura = r * 1.5;
  const contornos = grupos.map((g) => {
    const borde = envolvente(
      g.flatMap((i) => Array.from({ length: VUELTA }, (_, k) => [x[i][0] + holgura * Math.cos((2 * Math.PI * k) / VUELTA), x[i][1] + holgura * Math.sin((2 * Math.PI * k) / VUELTA)])),
    );
    return `M${borde.map((p) => p.map(redondear).join(" ")).join("L")}Z`;
  });
  return { ancho, alto, r, puntos: x.map((p) => p.map(redondear)), contornos, nombres: lugaresDeNombres({ puntos: x, grupos, e, ancho, alto, r }) };
}

/** Lugar libre para el nombre de cada grupo y, debajo, cuántas personas tiene: cerca de su grupo, sin tapar fotos ni otros nombres. */
function lugaresDeNombres({ puntos, grupos, e, ancho, alto, r }) {
  const letra = ancho > 600 ? 22 : 17;
  const mitad = letra * 2.6;
  const medioAlto = letra * 1.1;
  const puestos = [];
  for (const [k, g] of grupos.entries()) {
    const cx = promedio(g.map((i) => puntos[i][0]));
    const cy = promedio(g.map((i) => puntos[i][1]));
    let mejor = { costo: Infinity, x: cx, y: cy };
    for (let x = mitad + 2; x <= ancho - mitad - 2; x += 6) {
      for (let y = medioAlto + 2; y <= alto - medioAlto - 2; y += 6) {
        let cerca = Infinity;
        let grupo = -1;
        for (let i = 0; i < puntos.length && cerca >= r; i++) {
          const d = Math.hypot(Math.max(0, Math.abs(puntos[i][0] - x) - mitad), Math.max(0, Math.abs(puntos[i][1] - y) - medioAlto));
          if (d < cerca) {
            cerca = d;
            grupo = e[i];
          }
        }
        if (cerca < r * 1.25 || grupo !== k || puestos.some((q) => Math.abs(q.x - x) < 2 * mitad && Math.abs(q.y - y) < 2 * medioAlto)) continue;
        const costo = cerca * 2 + Math.hypot(x - cx, y - cy);
        if (costo < mejor.costo) mejor = { costo, x, y };
      }
    }
    puestos.push({ x: mejor.x, y: mejor.y });
  }
  return puestos.map((p) => ({ x: redondear(p.x), y: redondear(p.y), letra }));
}

const PARTICULAS = /^(de|del|la|las|los|vda\.?)$/i;
const COMPUESTOS = /^(del|maría|juan|josé|luis|carlos)$/i;

/**
 * Nombre corto para los lugares chicos: el primer nombre (con el segundo si suele ir compuesto, como María
 * Rocío) y el primer apellido. El nombre completo queda en la ficha y en el título de cada foto.
 */
export function nombreCorto(nombreCompleto, apellidos) {
  const total = String(nombreCompleto ?? "").split(/\s+/).filter(Boolean);
  const cuantosApellidos = String(apellidos ?? "").split(/\s+/).filter(Boolean).length;
  const nombres = total.slice(0, total.length - cuantosApellidos);
  const deApellido = total.slice(total.length - cuantosApellidos);
  if (!nombres.length || !deApellido.length) return total.join(" ");
  let n = 1;
  if (COMPUESTOS.test(nombres[0]) && nombres.length > 1) {
    n = 2;
    while (n < nombres.length && PARTICULAS.test(nombres[n - 1])) n++;
  }
  let a = 0;
  while (a < deApellido.length - 1 && PARTICULAS.test(deApellido[a])) a++;
  return [...nombres.slice(0, n), ...deApellido.slice(0, a + 1)].join(" ");
}

/** Lienzos del mapa: computadora y celular. El alto crece con la cantidad de personas. */
const lienzos = (n) => ({
  ancho: { ancho: 1000, alto: Math.round(430 + n * 3), r: n > 60 ? 25 : 28 },
  angosto: { ancho: 360, alto: Math.round(300 + n * 6.6), r: n > 60 ? 16 : 18 },
});

/** "Afara Maciel, Juan Eudes", para la lista ordenada por apellido del comparador. */
function porApellido(nombreCompleto, apellidos) {
  const palabras = nombreCompleto.split(" ");
  const corte = palabras.length - String(apellidos ?? "").split(/\s+/).filter(Boolean).length;
  return corte > 0 && corte < palabras.length ? `${palabras.slice(corte).join(" ")}, ${palabras.slice(0, corte).join(" ")}` : nombreCompleto;
}

const resultados = new Map();

/**
 * Página "Quiénes votan parecido" de un período: por cámara, las votaciones con desacuerdo, las personas
 * (por apellido), sus grupos, los votos iguales y en común de cada par y las posiciones de los dos mapas.
 */
export function parecidos(periodo) {
  if (resultados.has(periodo)) return resultados.get(periodo);
  const i = indice(periodo);
  const camaras = comparativa(periodo).camaras.map(({ camara, filas }) => {
    const emitidosDe = new Map(filas.map((f) => [f.id, []]));
    const votaciones = [...i.votos]
      .filter(([id, votos]) => i.votaciones.has(id) && votos.some((v) => emitidosDe.has(Number(v.idLegislador))) && conDesacuerdo(votos.map((v) => v.sentidoVotacion)))
      .sort(([a], [b]) => a - b);
    const dias = votaciones.map(([id]) => {
      const t = i.votaciones.get(id).tramitacion;
      return t?.idSesion?._propio?.fechaSesion ?? t?.fechaTramite ?? String(id);
    });
    votaciones.forEach(([, votos], v) => {
      for (const voto of votos) {
        const suyos = emitidosDe.get(Number(voto.idLegislador));
        if (suyos && esVotoEmitido(voto.sentidoVotacion)) suyos[v] = voto.sentidoVotacion;
      }
    });
    const entran = filas.filter((f) => emitidosDe.get(f.id).filter(Boolean).length >= MINIMO_EMITIDOS);
    const g = agrupar(entran.map((f) => emitidosDe.get(f.id)), dias);
    const tamanos = lienzos(entran.length);
    const deGrupo = etiquetas(g.grupos);
    return {
      camara,
      votaciones: votaciones.length,
      fuera: filas.length - entran.length,
      personas: entran.map((f, n) => ({
        id: f.id,
        slug: f.slug,
        url: f.url,
        nombre: f.nombre,
        corto: nombreCorto(f.nombre, f.apellidos),
        porApellido: porApellido(f.nombre, f.apellidos),
        vigente: f.vigente,
        sigla: siglaDe(f.mayoriaPartido.grupo),
        clase: clasePartido(f.mayoriaPartido.grupo),
        foto: f.foto,
        fotoChica: f.foto && rutas.fotoChica(periodo, f.id),
        grupo: deGrupo[n],
        entreDos: g.entreDos[n],
        firmeza: g.firmeza[n],
        silueta: g.silueta[n],
      })),
      grupos: g.grupos,
      firmezaDeGrupos: g.firmezaDeGrupos,
      iguales: g.iguales,
      comun: g.comun,
      mapas: { ancho: ubicar(g, tamanos.ancho), angosto: ubicar(g, tamanos.angosto) },
    };
  });
  const resultado = { periodo, camaras };
  resultados.set(periodo, resultado);
  return resultado;
}
