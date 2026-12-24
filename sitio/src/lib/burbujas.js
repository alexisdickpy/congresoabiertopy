// Geometría del gráfico de bancadas (#183): un círculo por bancada con un punto por legislador adentro, y las
// bancadas de cada partido juntas, con la sigla y la cantidad arriba. Sin HTML. La posición no significa nada: solo reúne
// cada partido y aprovecha el espacio. Siempre da el mismo resultado con los mismos datos.

/** Radio de cada punto y distancia entre centros, en unidades del dibujo. */
export const RADIO_PUNTO = 10;
const PASO = 24;
/** Del borde del último punto al borde de su círculo, y entre círculos de un partido y de partidos distintos. */
const MARGEN = 7;
const ENTRE_BANCADAS = 4;
const ENTRE_PARTIDOS = 16;
/** Rótulo de cada partido, en dos renglones (sigla y cantidad): tamaños de letra, alto y ancho aproximado de cada letra. */
export const LETRA_ROTULO = 19;
export const LETRA_DETALLE = 16;
const ALTO_ROTULO = 42;
const ANCHO_LETRA = 0.54;
/** Cuánto más cuesta alejarse hacia arriba o abajo que hacia los costados. */
const APAISADO = 1.15;
const BORDE = 4;

const redondear = (v) => Math.round(v * 10) / 10;

/** `n` puntos en panal alrededor de (0, 0), con el centro que da el círculo más chico, y el radio de ese círculo. */
export function circuloDePuntos(n) {
  const alto = (PASO * Math.sqrt(3)) / 2;
  const centros = [[0, 0], [PASO / 2, 0], [PASO / 2, alto / 3]];
  let mejor = null;
  for (const [cx, cy] of centros) {
    const panal = [];
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) panal.push([(i + (j & 1 ? 0.5 : 0)) * PASO - cx, j * alto - cy]);
    const puntos = panal.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]).slice(0, n);
    // Con pocos puntos el grupo queda corrido: se centra en su caja.
    const medio = (k) => (Math.min(...puntos.map((p) => p[k])) + Math.max(...puntos.map((p) => p[k]))) / 2;
    const [mx, my] = [medio(0), medio(1)];
    const centrados = puntos.map(([x, y]) => [x - mx, y - my]);
    const r = Math.max(...centrados.map((p) => Math.hypot(...p))) + RADIO_PUNTO + MARGEN;
    if (!mejor || r < mejor.r - 1e-6) mejor = { r, puntos: centrados };
  }
  return { r: mejor.r, puntos: mejor.puntos.sort((a, b) => a[1] - b[1] || a[0] - b[0]) };
}

const lejos = (x, y) => Math.hypot(x, y * APAISADO);

/** Círculos pegados entre sí alrededor del primero. Devuelve sus centros, en el mismo orden. */
function empaquetar(radios) {
  const puestos = [];
  for (const r of radios) {
    if (!puestos.length) {
      puestos.push({ x: 0, y: 0, r });
      continue;
    }
    const total = puestos.reduce((s, c) => s + c.r ** 2, 0);
    const mx = puestos.reduce((s, c) => s + c.x * c.r ** 2, 0) / total;
    const my = puestos.reduce((s, c) => s + c.y * c.r ** 2, 0) / total;
    let mejor = null;
    for (const c of puestos) {
      for (let g = 0; g < 360; g += 3) {
        const d = c.r + r + ENTRE_BANCADAS;
        const [x, y] = [c.x + d * Math.cos((g * Math.PI) / 180), c.y + d * Math.sin((g * Math.PI) / 180)];
        if (puestos.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + ENTRE_BANCADAS - 1e-6)) continue;
        const costo = lejos(x - mx, y - my);
        if (!mejor || costo < mejor.costo - 1e-6) mejor = { x, y, r, costo };
      }
    }
    puestos.push({ x: mejor.x, y: mejor.y, r });
  }
  return puestos;
}

const seTocan = (a, b) => {
  for (const c of a.circulos) for (const o of b.circulos) if (Math.hypot(c.x - o.x, c.y - o.y) < c.r + o.r + ENTRE_PARTIDOS) return true;
  const conRotulo = (g, h) =>
    h.circulos.some((c) => {
      const dx = Math.max(Math.abs(c.x - g.rotulo.x) - g.rotulo.ancho / 2, 0);
      const dy = Math.max(Math.abs(c.y - g.rotulo.y) - ALTO_ROTULO / 2, 0);
      return Math.hypot(dx, dy) < c.r + ENTRE_BANCADAS;
    });
  if (conRotulo(a, b) || conRotulo(b, a)) return true;
  return Math.abs(a.rotulo.x - b.rotulo.x) < (a.rotulo.ancho + b.rotulo.ancho) / 2 + ENTRE_BANCADAS && Math.abs(a.rotulo.y - b.rotulo.y) < ALTO_ROTULO;
};

const mover = (g, dx, dy) => ({
  circulos: g.circulos.map((c) => ({ ...c, x: c.x + dx, y: c.y + dy })),
  rotulo: { ...g.rotulo, x: g.rotulo.x + dx, y: g.rotulo.y + dy },
});

/**
 * Dibujo de una cámara. `grupos`: uno por partido, de mayor a menor, con su `rotulo` (los dos renglones) y las `cantidades` de
 * cada una de sus bancadas. Devuelve el ancho y el alto y, en el mismo orden, el lugar de cada rótulo y de
 * cada círculo con sus puntos.
 */
export function burbujas(grupos) {
  const puestos = [];
  for (const { rotulo, cantidades } of grupos) {
    const formas = cantidades.map(circuloDePuntos);
    const circulos = empaquetar(formas.map((f) => f.r)).map((c, n) => ({ ...c, puntos: formas[n].puntos }));
    const izquierda = Math.min(...circulos.map((c) => c.x - c.r));
    const derecha = Math.max(...circulos.map((c) => c.x + c.r));
    const arriba = Math.min(...circulos.map((c) => c.y - c.r));
    const centro = [(izquierda + derecha) / 2, (arriba + Math.max(...circulos.map((c) => c.y + c.r))) / 2];
    const grupo = mover({ circulos, rotulo: { x: centro[0], y: arriba - ALTO_ROTULO / 2, ancho: Math.max(rotulo[0].length * LETRA_ROTULO, rotulo[1].length * LETRA_DETALLE) * ANCHO_LETRA } }, -centro[0], -centro[1]);
    if (!puestos.length) {
      puestos.push(grupo);
      continue;
    }
    // Desde cada dirección, lo más cerca del centro del dibujo que entre sin tocar a los demás.
    const todos = puestos.flatMap((g) => g.circulos);
    const mitad = (k) => (Math.min(...todos.map((c) => c[k] - c.r)) + Math.max(...todos.map((c) => c[k] + c.r))) / 2;
    const [mx, my] = [mitad("x"), mitad("y")];
    let mejor = null;
    for (let g = 0; g < 360; g += 5) {
      const [ux, uy] = [Math.cos((g * Math.PI) / 180), Math.sin((g * Math.PI) / 180)];
      for (let d = 0; ; d += 3) {
        const costo = lejos(d * ux, d * uy);
        if (mejor && costo >= mejor.costo) break;
        const probado = mover(grupo, mx + d * ux, my + d * uy);
        if (puestos.some((p) => seTocan(p, probado))) continue;
        mejor = { costo, probado };
        break;
      }
    }
    puestos.push(mejor.probado);
  }
  const cajas = puestos.flatMap((g) => [
    ...g.circulos.map((c) => [c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r]),
    [g.rotulo.x - g.rotulo.ancho / 2, g.rotulo.y - ALTO_ROTULO / 2, g.rotulo.x + g.rotulo.ancho / 2, g.rotulo.y + ALTO_ROTULO / 2],
  ]);
  const [x0, y0] = [0, 1].map((k) => Math.min(...cajas.map((c) => c[k])) - BORDE);
  const [x1, y1] = [2, 3].map((k) => Math.max(...cajas.map((c) => c[k])) + BORDE);
  return {
    ancho: Math.ceil(x1 - x0),
    alto: Math.ceil(y1 - y0),
    grupos: puestos.map((g) => ({
      rotulo: { x: redondear(g.rotulo.x - x0), y: redondear(g.rotulo.y - y0) },
      circulos: g.circulos.map((c) => ({
        x: redondear(c.x - x0),
        y: redondear(c.y - y0),
        r: redondear(c.r),
        puntos: c.puntos.map(([x, y]) => ({ x: redondear(c.x - x0 + x), y: redondear(c.y - y0 + y) })),
      })),
    })),
  };
}
