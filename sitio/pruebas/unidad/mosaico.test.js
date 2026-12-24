// Mosaico proporcional de leyes por tema (#147): el algoritmo y el contraste de sus colores.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mosaico } from "../../src/lib/mosaico.js";
import { proyectosPorTema, resumenPorTema } from "../../src/lib/resumenTemas.js";

const CERCA = 1e-9;

function revisar(valores, ancho, alto) {
  const rects = mosaico(valores, ancho, alto);
  const total = valores.reduce((a, b) => a + b, 0);
  assert.equal(rects.length, valores.length);
  rects.forEach((r, i) => {
    assert.ok(r.x >= -CERCA && r.y >= -CERCA && r.x + r.ancho <= ancho + CERCA && r.y + r.alto <= alto + CERCA, `fuera: ${JSON.stringify(r)}`);
    const esperada = (valores[i] / total) * ancho * alto;
    assert.ok(Math.abs(r.ancho * r.alto - esperada) < 1e-6 * ancho * alto, `área ${i}: ${r.ancho * r.alto} en vez de ${esperada}`);
  });
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const solapa = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x) > CERCA && Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y) > CERCA;
      assert.ok(!solapa, `se solapan ${i} y ${j}`);
    }
  }
  const cubierta = rects.reduce((a, r) => a + r.ancho * r.alto, 0);
  assert.ok(Math.abs(cubierta - ancho * alto) < 1e-6, "cubre todo el contenedor");
  return rects;
}

test("mosaico: áreas proporcionales, sin solapes y dentro del contenedor", () => {
  revisar([1], 2, 1);
  revisar([6, 6, 4, 3, 2, 2, 1], 6, 4);
  revisar([124, 109, 64, 62, 51, 46, 44, 43, 36, 36, 34, 27, 26, 20, 20, 10], 2, 1);
  revisar([5, 5, 5, 5], 1, 3);
});

test("mosaico: el mayor queda arriba a la izquierda y las proporciones son razonables", () => {
  const [primero] = revisar([6, 6, 4, 3, 2, 2, 1], 6, 4);
  assert.deepEqual([primero.x, primero.y], [0, 0]);
  // Ejemplo del artículo original: con squarified ningún rectángulo pasa de 3 a 1.
  for (const r of mosaico([6, 6, 4, 3, 2, 2, 1], 6, 4)) assert.ok(Math.max(r.ancho / r.alto, r.alto / r.ancho) < 3, JSON.stringify(r));
});

test("mosaico con los datos reales: un rectángulo por tema con leyes y cada uno legible", () => {
  const leyes = [true, false].map((conPendiente) => resumenPorTema("2023-2028", { conPendiente }).map((c) => c.leyes).filter(Boolean));
  const proyectos = proyectosPorTema("2023-2028").filter((t) => t.enMosaico).map((t) => t.cantidad);
  for (const [cantidades, alto] of [...leyes.map((x) => [x, 3]), [proyectos, 2]]) {
    assert.ok(cantidades.length > 0);
    const rects = revisar(cantidades, 5, alto);
    // A 60rem (el ancho desde el que se dibuja el mosaico) el lado menor de cada rectángulo debe dejar
    // lugar a la cifra y al nombre: al menos 4rem. Proporción 5:3, o 5:2 con los proyectos (CuadroTemas.astro).
    for (const r of rects) assert.ok(Math.min(r.ancho, r.alto) * (60 / 5) >= 4, `rectángulo muy chico: ${JSON.stringify(r)}`);
  }
});

// Contraste AA (4,5:1) del texto sobre el fondo de cada rectángulo, en los dos modos. color-mix en srgb
// mezcla los componentes tal cual, como acá.
const tokens = readFileSync(new URL("../../src/estilos/tokens.css", import.meta.url), "utf-8");
const [claro, oscuro] = tokens.split(':root:not([data-modo="claro"])');
const variable = (css, nombre) => css.match(new RegExp(`--${nombre}:\\s*([^;]+);`))?.[1].trim();
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminancia = (c) =>
  c
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test("mosaico: contraste AA de cifras y nombres en modo claro y oscuro", () => {
  const mezcla = parseFloat(variable(claro, "mezcla-mosaico-tema")) / 100;
  const temas = [...claro.matchAll(/--color-tema-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(([, id, hex]) => [id, rgb(hex)]);
  assert.ok(temas.length >= 17);
  for (const [modo, css] of [
    ["claro", claro],
    ["oscuro", oscuro],
  ]) {
    const color = (n) => rgb(variable(css, n) ?? variable(claro, n));
    const texto = color("color-texto");
    const fondo = color("color-fondo");
    const fondos = [...temas, ["pendiente", color("color-borde")]].map(([id, c]) => [id, c.map((v, i) => v * mezcla + fondo[i] * (1 - mezcla))]);
    // En filas, el texto también queda sobre la superficie (la parte sin barra).
    fondos.push(["superficie", color("color-superficie")]);
    for (const [id, f] of fondos) assert.ok(contraste(texto, f) >= 4.5, `${modo}, ${id}: ${contraste(texto, f).toFixed(2)}`);
  }
});
