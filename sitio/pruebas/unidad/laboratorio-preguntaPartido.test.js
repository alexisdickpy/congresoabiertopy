// "Preguntale a un partido" en el Laboratorio (#100): su propia copia, aparte de la del sitio. Con los datos reales.
import assert from "node:assert/strict";
import { test } from "node:test";

import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { htmlRespuesta, porPosicion, posicion, TODAS } from "../../src/laboratorio/preguntaPartido.js";
import { CASI_UNANIMES, datosPreguntaPartido, tituloDe } from "../../src/laboratorio/preguntaPartidoDatos.js";
import { fuente } from "../../src/lib/datos.js";
import { datosDelTest, posicionCombinada } from "../../src/lib/testAfinidad.js";

const PERIODO = "2023-2028";
const datos = datosPreguntaPartido(PERIODO);
const conDatos = (p) => p.votaciones.filter((v) => !v.sinDatos);
const delTestSolo = (p) => conDatos(p).filter((v) => v.id !== CASI_UNANIMES[p.id]);
const tx = textos.preguntale.respuestas;

test("mismas propuestas y votaciones que el test de afinidad, sin signos de pregunta", () => {
  const { preguntas } = datosDelTest(PERIODO);
  assert.deepEqual(datos.propuestas.map((p) => [p.id, delTestSolo(p).map((v) => v.id)]), preguntas.map((p) => [p.id, p.votaciones.map((v) => v.id)]));
  for (const p of datos.propuestas) assert.ok(!/[¿?]/.test(p.titulo + p.frase), p.id);
  assert.equal(tituloDe("¿Dar almuerzo escolar?"), "Dar almuerzo escolar");
  // Cada propuesta tiene su versión corta, y no sobra ninguna. Más larga no entra en un celular.
  assert.deepEqual(Object.keys(textos.preguntale.cortas), datos.propuestas.map((p) => p.id));
  for (const p of datos.propuestas) assert.ok(p.frase.length <= 36, p.frase);
});

test("cada propuesta lleva las dos cámaras, y solo falta el voto donde los datos no lo traen", () => {
  const oficiales = fuente(PERIODO, "votaciones.json");
  const leyes = new Map(fuente(PERIODO, "leyes.json").map((l) => [l.idLey, l.numeroLey]));
  for (const p of datos.propuestas) {
    assert.deepEqual(p.votaciones.map((v) => v.camara), ["CAMARA DE SENADORES", "CAMARA DE DIPUTADOS"], p.id);
    const conVotacion = new Set(
      oficiales.filter((v) => (v._propio?.idLeyes ?? []).some((id) => leyes.get(id) === p.numeroLey)).map((v) => v.tramitacion.camaraTramite),
    );
    for (const v of p.votaciones) assert.equal(!v.sinDatos, conVotacion.has(v.camara), `${p.id} ${v.camara}`);
  }
});

test("la posición de cada partido es la misma del test, y entran todos menos los independientes", () => {
  const delTest = datosDelTest(PERIODO).partidos.filter((p) => !p.id.startsWith("independiente"));
  assert.deepEqual(datos.partidos.map((p) => p.id).sort(), delTest.map((p) => p.id).sort());
  for (const p of delTest) {
    const k = datos.partidos.findIndex((x) => x.id === p.id);
    datos.propuestas.forEach((q, n) => {
      const letras = delTestSolo(q).map((v) => v.votos[k]?.[0]).filter(Boolean);
      assert.equal(posicionCombinada(letras), p.posiciones[n], `${p.id} ${q.id}`);
    });
  }
});

test("los votos de cada partido coinciden con un recuento desde los datos oficiales", () => {
  const partidos = Object.fromEntries(fuente(PERIODO, "legisladores.json").map((l) => [l.idLegislador, l.partidoPolitico]));
  const votos = fuente(PERIODO, "votos.csv");
  const k = datos.partidos.findIndex((p) => p.sigla === "ANR");
  for (const v of datos.propuestas.flatMap(conDatos)) {
    const suyos = votos.filter((x) => Number(x.idVotacion) === v.id && partidos[x.idLegislador] === "Asociación Nacional Republicana ANR").map((x) => x.sentidoVotacion);
    const n = (...s) => suyos.filter((x) => s.includes(x)).length;
    // La página llama "Abstención o blanco" a los demás votos emitidos: no puede haber otros.
    for (const x of votos) if (Number(x.idVotacion) === v.id) assert.ok(["SI", "NO", "ABSTENCIÓN/BLANCO", "AUSENTE", "NO VOTA"].includes(x.sentidoVotacion), x.sentidoVotacion);
    assert.deepEqual(v.votos[k].slice(1), [n("SI"), n("NO"), suyos.length - n("SI", "NO", "AUSENTE", "NO VOTA"), n("AUSENTE", "NO VOTA")], String(v.id));
  }
});

test("cada partido con legisladores en la votación está en un solo grupo", () => {
  for (const v of datos.propuestas.flatMap(conDatos)) {
    const grupos = Object.values(porPosicion(datos, v)).flat();
    assert.equal(new Set(grupos).size, grupos.length);
    assert.equal(grupos.length, v.votos.filter(Boolean).length);
  }
  assert.equal(posicion(null), null);
  assert.equal(posicion(["E", 0, 0, 0, 3]), "nadie");
  assert.equal(posicion(["E", 2, 2, 0, 0]), "sin");
  assert.equal(posicion(["E", 0, 2, 6, 15]), "otros");
});

test("toda combinación tiene respuesta, con sus textos y los enlaces a las votaciones", () => {
  for (const p of datos.partidos) {
    for (const q of [...datos.propuestas, { id: TODAS, votaciones: [] }]) {
      const html = htmlRespuesta(datos, tx, p.id, q.id);
      assert.ok(!/undefined|null|\{\w+\}/.test(html), `${p.id} ${q.id}`);
      for (const v of q.votaciones) {
        if (v.sinDatos) assert.ok(html.includes(tx.sinDatos.texto), q.id);
        else assert.ok(html.includes(`href="${v.url}"`), v.url);
      }
    }
  }
  assert.equal(htmlRespuesta(datos, tx, "x", "x"), htmlRespuesta(datos, tx, datos.partidos[0].id, datos.propuestas[0].id));
  const raro = { ...datos, propuestas: [{ ...datos.propuestas[0], titulo: "<b>x</b>" }] };
  assert.ok(!htmlRespuesta(raro, tx, "", "").includes("<b>x</b>"));
});
