// Mosaico proporcional (treemap) del cuadro de leyes por tema (#147). Sin HTML.
//
// Algoritmo "squarified" (Bruls, Huizing y van Wijk, 2000): reparte un rectángulo en rectángulos de área
// proporcional a cada valor, agregándolos en tiras a lo largo del lado más corto mientras eso no empeore
// la proporción (ancho/alto) del peor rectángulo de la tira. Se calcula al compilar el sitio.

/** Peor proporción (≥ 1) de una tira de áreas apoyada en un lado de largo `lado`. */
function peorProporcion(areas, lado) {
  const suma = areas.reduce((a, b) => a + b, 0);
  const mayor = Math.max(...areas);
  const menor = Math.min(...areas);
  return Math.max((lado * lado * mayor) / (suma * suma), (suma * suma) / (lado * lado * menor));
}

/**
 * Reparte un rectángulo de `ancho` × `alto` en un rectángulo por valor, de área proporcional al valor.
 * Devuelve [{ x, y, ancho, alto }] en el mismo orden que `valores`. Los valores deben ser positivos;
 * conviene pasarlos de mayor a menor (así queda el mayor arriba a la izquierda).
 */
export function mosaico(valores, ancho, alto) {
  const total = valores.reduce((a, b) => a + b, 0);
  const rects = new Array(valores.length);
  if (!(total > 0)) return rects.fill(null).map(() => ({ x: 0, y: 0, ancho: 0, alto: 0 }));
  const escala = (ancho * alto) / total;
  const pendientes = valores.map((v, i) => ({ i, area: v * escala }));
  const libre = { x: 0, y: 0, ancho, alto };

  // Coloca una tira: una columna a la izquierda si el espacio libre es apaisado, una fila arriba si no.
  const colocar = (tira, ultima) => {
    const suma = tira.reduce((a, t) => a + t.area, 0);
    const vertical = libre.ancho >= libre.alto;
    const grosor = ultima ? (vertical ? libre.ancho : libre.alto) : suma / (vertical ? libre.alto : libre.ancho);
    let corrido = 0;
    tira.forEach((t, k) => {
      const largo = vertical ? libre.alto : libre.ancho;
      // El último de la tira llega justo al borde para que no queden huecos por redondeo.
      const tramo = k === tira.length - 1 ? largo - corrido : (t.area / suma) * largo;
      rects[t.i] = vertical
        ? { x: libre.x, y: libre.y + corrido, ancho: grosor, alto: tramo }
        : { x: libre.x + corrido, y: libre.y, ancho: tramo, alto: grosor };
      corrido += tramo;
    });
    if (vertical) {
      libre.x += grosor;
      libre.ancho -= grosor;
    } else {
      libre.y += grosor;
      libre.alto -= grosor;
    }
  };

  let tira = [];
  while (pendientes.length > 0) {
    const lado = Math.min(libre.ancho, libre.alto);
    const siguiente = pendientes[0];
    const areas = tira.map((t) => t.area);
    if (tira.length === 0 || peorProporcion([...areas, siguiente.area], lado) <= peorProporcion(areas, lado)) {
      tira.push(pendientes.shift());
    } else {
      colocar(tira, false);
      tira = [];
    }
  }
  if (tira.length > 0) colocar(tira, true);
  return rects;
}
