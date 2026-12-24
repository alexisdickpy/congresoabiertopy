// Pruebas de la geometría del gráfico de bancadas (lib/burbujas.js, #183).
import assert from "node:assert/strict";
import { test } from "node:test";

import { composicionPorBancada, partidosDelGrafico } from "../../src/lib/bancadas.js";
import { RADIO_PUNTO, burbujas, circuloDePuntos } from "../../src/lib/burbujas.js";

const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test("los puntos de una bancada no se tocan y quedan dentro de su círculo", () => {
  for (let n = 1; n <= 50; n++) {
    const { r, puntos } = circuloDePuntos(n);
    assert.equal(puntos.length, n);
    puntos.forEach((p, i) => {
      assert.ok(Math.hypot(...p) + RADIO_PUNTO < r, `${n}: fuera del círculo`);
      for (const q of puntos.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 2 * RADIO_PUNTO, `${n}: se tocan`);
    });
  }
});

test("con los datos reales, un círculo por fila, sin superponerse ni salir del dibujo", () => {
  for (const c of composicionPorBancada("2023-2028")) {
    const partidos = partidosDelGrafico(c);
    assert.equal(partidos.flatMap((p) => p.filas).length, c.grupos.flatMap((g) => g.filas).length);
    const d = burbujas(partidos.map((p) => ({ rotulo: [p.sigla ?? "", `${p.cantidad} legisladores`], cantidades: p.filas.map((x) => x.cantidad) })));
    const circulos = d.grupos.flatMap((g) => g.circulos);
    assert.equal(circulos.reduce((n, x) => n + x.puntos.length, 0), c.total);
    circulos.forEach((a, i) => {
      assert.ok(a.x - a.r >= 0 && a.y - a.r >= 0 && a.x + a.r <= d.ancho && a.y + a.r <= d.alto, "Fuera del dibujo");
      for (const b of circulos.slice(i + 1)) assert.ok(distancia(a, b) > a.r + b.r, "Se superponen");
    });
    // Casi cuadrado: entra en un celular sin achicar los puntos.
    assert.ok(d.ancho / d.alto > 0.7 && d.ancho / d.alto < 1.7, `${c.camara}: ${d.ancho} × ${d.alto}`);
  }
});
