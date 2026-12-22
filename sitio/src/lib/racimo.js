// Forma de un grupo de fotos redondas (#163): lugares en panal alrededor de un centro y el contorno que las
// rodea. Sin HTML ni lectura de archivos: se usa en el navegador.

/** Separación entre centros y margen del contorno, en veces el lado de la foto. */
const PASO = 1.13;
const MARGEN = 0.74;
const RADIO = 14;

/**
 * Lugares de `cantidad` fotos de `lado` píxeles, centrados en (0, 0) y ordenados de izquierda a derecha.
 * `forma` es cuánto más ancho que alto es el grupo.
 */
export function racimo(cantidad, lado, forma) {
  const margen = lado * MARGEN;
  if (!cantidad) return { lugares: [], ancho: 0, alto: 0, margen };
  const paso = lado * PASO;
  const panal = [];
  for (let j = -RADIO; j <= RADIO; j++) {
    for (let i = -RADIO; i <= RADIO; i++) {
      const x = (i + (j & 1 ? 0.5 : 0)) * paso;
      const y = j * paso * 0.87;
      panal.push([x, y, (x / forma) ** 2 + y * y + x * 1e-3 + y * 1e-4]);
    }
  }
  const lugares = panal.sort((a, b) => a[2] - b[2]).slice(0, cantidad);
  const xs = lugares.map((l) => l[0]);
  const ys = lugares.map((l) => l[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return {
    lugares: lugares.map(([x, y]) => [x - (x0 + x1) / 2, y - (y0 + y1) / 2]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    ancho: x1 - x0 + 2 * margen,
    alto: y1 - y0 + 2 * margen,
    margen,
  };
}

/** Trazo SVG del contorno convexo que rodea los puntos a la distancia `margen`. */
export function contorno(puntos, margen) {
  const borde = puntos.flatMap(([x, y]) => Array.from({ length: 24 }, (_, t) => [x + margen * Math.cos((t * Math.PI) / 12), y + margen * Math.sin((t * Math.PI) / 12)]));
  borde.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const mitad = (lista) => {
    const r = [];
    for (const q of lista) {
      while (r.length > 1 && (r.at(-1)[0] - r.at(-2)[0]) * (q[1] - r.at(-2)[1]) - (r.at(-1)[1] - r.at(-2)[1]) * (q[0] - r.at(-2)[0]) <= 0) r.pop();
      r.push(q);
    }
    r.pop();
    return r;
  };
  return `M${[...mitad(borde), ...mitad([...borde].reverse())].map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
}
