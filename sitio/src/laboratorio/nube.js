// Nube de palabras (#194): dónde va cada palabra y de qué tamaño. Sin HTML ni dependencias; el dibujo queda
// hecho al compilar, igual en cada compilación. El área crece con los usos: el tamaño de letra sigue su raíz.

// Ancho de cada letra de Public Sans en negrita, en centésimas del tamaño (medido en el navegador).
const ANCHOS = new Map(
  "23: |26:'|27:i|29:j|31:I|33:l|40:fJ|41:r|42:t|50:z|52:v|53:s|55:c|56:y|57:a|58:ekoL|59:hnx|60:u|61:bdpqF|62:T|63:gE|65:P|67:YZ|68:B|69:S|70:RV|72:CDKUX|73:A|76:GO|77:HQ|78:N|79:w|90:m|92:M|97:W"
    .split("|")
    .flatMap((x) => [...x.slice(3)].map((letra) => [letra, Number(x.slice(0, 2)) / 100])),
);
const sinTilde = (letra) => letra.normalize("NFD")[0];
/** Ancho aproximado de un texto con letra de tamaño 1. */
export const anchoDe = (texto) => [...texto].reduce((s, x) => s + (ANCHOS.get(sinTilde(x)) ?? 0.7), 0);

const redondo = (n) => Math.round(n * 10) / 10;

/**
 * Ubica los términos ({ texto, usos }) desde el centro hacia afuera, de más a menos usados y sin que se toquen.
 * `centro`: radio que queda libre en el medio, para una foto o una sigla. La que no entra se achica hasta
 * `minimo`; si ni así entra, queda afuera.
 * Devuelve { ancho, alto, palabras: [{ ...término, x, y, letra, nivel }] }, con el origen en el centro.
 */
export function armarNube(terminos, { ancho, alto, minimo = 14, maximo = 60, centro = 0, aire = 5 }) {
  const orden = [...terminos].sort((a, b) => b.usos - a.usos);
  if (!orden.length) return { ancho, alto, palabras: [] };
  const [mayor, menor] = [Math.sqrt(orden[0].usos), Math.sqrt(orden.at(-1).usos)];
  const puestas = [];
  const choca = (c) =>
    Math.abs(c.x) + c.w / 2 > ancho / 2 ||
    Math.abs(c.y) + c.h / 2 > alto / 2 ||
    Math.hypot(Math.max(0, Math.abs(c.x) - c.w / 2), Math.max(0, Math.abs(c.y) - c.h / 2)) < centro + (centro ? aire : 0) ||
    puestas.some((p) => Math.abs(p.x - c.x) < (p.w + c.w) / 2 + aire && Math.abs(p.y - c.y) < (p.h + c.h) / 2 + aire / 2);
  orden.forEach((t, k) => {
    const parte = mayor === menor ? 0.5 : (Math.sqrt(t.usos) - menor) / (mayor - menor);
    let letra = minimo + (maximo - minimo) * parte;
    const largo = anchoDe(t.texto);
    for (; letra >= minimo - 0.01; letra = letra > minimo ? Math.max(minimo, letra * 0.88) : 0) {
      const caja = { w: largo * letra, h: letra * 0.98 };
      let lugar = null;
      // Espiral estirada a la forma del dibujo. Cada palabra arranca en otro ángulo, para repartirlas.
      for (let paso = 0; paso < 2600; paso++) {
        const giro = paso * 0.16;
        const radio = paso / 2600;
        const c = { ...caja, x: Math.cos(giro + k * 2.4) * radio * (ancho / 2) * 1.2, y: Math.sin(giro + k * 2.4) * radio * (alto / 2) * 1.2 };
        if (!choca(c)) {
          lugar = c;
          break;
        }
      }
      if (!lugar) continue;
      puestas.push({ ...lugar, t, letra, nivel: parte > 0.45 ? 1 : parte > 0.12 ? 2 : 3 });
      break;
    }
  });
  // Recorta lo que sobra, parejo a los dos lados para que el centro siga en el medio.
  const lado = (eje, medida, base) => Math.max(base, ...puestas.map((p) => Math.abs(p[eje]) + p[medida] / 2)) * 2 + 4;
  return {
    ancho: redondo(lado("x", "w", centro)),
    alto: redondo(lado("y", "h", centro)),
    palabras: puestas.map((p) => ({ ...p.t, x: redondo(p.x), y: redondo(p.y + p.letra * 0.34), letra: redondo(p.letra), nivel: p.nivel })),
  };
}
