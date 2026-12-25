// Pruebas de "Preguntale a un partido" (#100) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { htmlRespuesta, porPosicion, posicion, TODAS } from "../../src/laboratorio/preguntaPartido.js";
import { datosPreguntaPartido, tituloDe } from "../../src/laboratorio/preguntaPartidoDatos.js";
import { fuente } from "../../src/lib/datos.js";
import { datosDelTest, posicionCombinada } from "../../src/lib/testAfinidad.js";

const PERIODO = "2023-2028";
const datos = datosPreguntaPartido(PERIODO);
const tx = textos.preguntale.respuestas;

test("mismas propuestas y votaciones que el test de afinidad, sin signos de pregunta", () => {
  const { preguntas } = datosDelTest(PERIODO);
  assert.deepEqual(datos.propuestas.map((p) => [p.id, p.votaciones.map((v) => v.id)]), preguntas.map((p) => [p.id, p.votaciones.map((v) => v.id)]));
  for (const p of datos.propuestas) assert.ok(!/[¿?]/.test(p.titulo + p.frase), p.id);
  assert.equal(tituloDe("¿Dar almuerzo escolar?"), "Dar almuerzo escolar");
  // Cada propuesta tiene su versión corta, y no sobra ninguna. Más larga no entra en un celular.
  assert.deepEqual(Object.keys(textos.preguntale.cortas), datos.propuestas.map((p) => p.id));
  for (const p of datos.propuestas) assert.ok(p.frase.length <= 36, p.frase);
});

test("la posición de cada partido es la misma del test, y entran todos menos los independientes", () => {
  const delTest = datosDelTest(PERIODO).partidos.filter((p) => !p.id.startsWith("independiente"));
  assert.deepEqual(datos.partidos.map((p) => p.id).sort(), delTest.map((p) => p.id).sort());
  for (const p of delTest) {
    const k = datos.partidos.findIndex((x) => x.id === p.id);
    datos.propuestas.forEach((q, n) => {
      const letras = q.votaciones.map((v) => v.votos[k]?.[0]).filter(Boolean);
      assert.equal(posicionCombinada(letras), p.posiciones[n], `${p.id} ${q.id}`);
    });
  }
});

test("los votos de cada partido coinciden con un recuento desde los datos oficiales", () => {
  const partidos = Object.fromEntries(fuente(PERIODO, "legisladores.json").map((l) => [l.idLegislador, l.partidoPolitico]));
  const votos = fuente(PERIODO, "votos.csv");
  const k = datos.partidos.findIndex((p) => p.sigla === "ANR");
  for (const v of datos.propuestas.flatMap((p) => p.votaciones)) {
    const suyos = votos.filter((x) => Number(x.idVotacion) === v.id && partidos[x.idLegislador] === "Asociación Nacional Republicana ANR").map((x) => x.sentidoVotacion);
    const n = (...s) => suyos.filter((x) => s.includes(x)).length;
    assert.deepEqual(v.votos[k].slice(1), [n("SI"), n("NO"), suyos.length - n("SI", "NO", "AUSENTE", "NO VOTA"), n("AUSENTE", "NO VOTA")], String(v.id));
  }
});

test("cada partido con legisladores en la votación está en un solo grupo", () => {
  for (const v of datos.propuestas.flatMap((p) => p.votaciones)) {
    const grupos = Object.values(porPosicion(datos, v)).flat();
    assert.equal(new Set(grupos).size, grupos.length);
    assert.equal(grupos.length, v.votos.filter(Boolean).length);
  }
  assert.equal(posicion(null), null);
  assert.equal(posicion(["E", 0, 0, 0, 3]), "nadie");
  assert.equal(posicion(["E", 2, 2, 0, 0]), "sin");
});

test("toda combinación tiene respuesta, con sus textos y los enlaces a las votaciones", () => {
  for (const p of datos.partidos) {
    for (const q of [...datos.propuestas, { id: TODAS, votaciones: [] }]) {
      const html = htmlRespuesta(datos, tx, p.id, q.id);
      assert.ok(!/undefined|null|\{\w+\}/.test(html), `${p.id} ${q.id}`);
      for (const v of q.votaciones) assert.ok(html.includes(`href="${v.url}"`), v.url);
    }
  }
  assert.equal(htmlRespuesta(datos, tx, "x", "x"), htmlRespuesta(datos, tx, datos.partidos[0].id, datos.propuestas[0].id));
  const raro = { ...datos, propuestas: [{ ...datos.propuestas[0], titulo: "<b>x</b>" }] };
  assert.ok(!htmlRespuesta(raro, tx, "", "").includes("<b>x</b>"));
});
