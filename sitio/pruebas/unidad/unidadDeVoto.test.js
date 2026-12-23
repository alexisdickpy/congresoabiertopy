// Pruebas de la unidad de voto en cada partido (lib/unidadDeVoto.js, #176) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { indice } from "../../src/lib/ficha.js";
import { comparativa } from "../../src/lib/legisladores.js";
import { perfilesDePartidos } from "../../src/lib/perfilPartidos.js";
import { MINIMO_VOTANTES, unidadDeVoto } from "../../src/lib/unidadDeVoto.js";

const PERIODO = "2023-2028";

/** Recuento propio, sin usar mayoriaDe: por cámara y partido oficial, [iguales, votos, votaciones]. */
function recuento() {
  const i = indice(PERIODO);
  const cuentas = new Map();
  for (const votos of i.votos.values()) {
    const grupos = {};
    for (const v of votos) {
      const l = i.legisladores.get(Number(v.idLegislador));
      if (["AUSENTE", "NO VOTA", ""].includes(v.sentidoVotacion ?? "") || !l?.partidoPolitico) continue;
      (grupos[`${l.camaraParlamentario}|${l.partidoPolitico}`] ??= []).push(v.sentidoVotacion);
    }
    for (const [clave, sentidos] of Object.entries(grupos)) {
      const cantidades = Object.values(Object.groupBy(sentidos, (s) => s)).map((x) => x.length).sort((a, b) => b - a);
      if (!cuentas.has(clave)) cuentas.set(clave, { tres: [0, 0, 0], dos: [0, 0, 0], maximo: 0 });
      const c = cuentas.get(clave);
      c.maximo = Math.max(c.maximo, sentidos.length);
      if (sentidos.length < 2 || cantidades[0] === cantidades[1]) continue;
      const x = sentidos.length === 2 ? c.dos : c.tres;
      x[0] += cantidades[0];
      x[1] += sentidos.length;
      x[2]++;
    }
  }
  return cuentas;
}

/** Cada celda con su cámara y el texto oficial del partido en ella. */
function celdas() {
  const { camaras, partidos } = unidadDeVoto(PERIODO);
  return partidos.flatMap((p) => {
    const { textos } = perfilesDePartidos(PERIODO).find((x) => x.id === p.id);
    return p.celdas.map((celda, k) => ({ celda, camara: camaras[k].camara, texto: textos.find((t) => t.camara === camaras[k].camara)?.texto, id: p.id }));
  });
}

test("están todos los partidos, en el orden de los perfiles, con una celda por cámara", () => {
  const { camaras, partidos } = unidadDeVoto(PERIODO);
  assert.equal(camaras.length, 2);
  assert.deepEqual(partidos.map((p) => p.id), perfilesDePartidos(PERIODO).map((p) => p.id));
  for (const p of partidos) assert.equal(p.celdas.length, 2, p.id);
});

test("las cifras coinciden con el recuento desde los votos; sin mínimo de votantes no hay cifra", () => {
  const cuentas = recuento();
  for (const { celda, camara, texto, id } of celdas()) {
    const x = cuentas.get(`${camara}|${texto}`);
    if (!x) {
      assert.equal(celda, null, `${camara} ${id}`);
      continue;
    }
    assert.deepEqual([celda.cantidad, celda.total, celda.votaciones], x.tres, `${camara} ${id}`);
    assert.equal(celda.maximo, x.maximo);
    if (celda.maximo < MINIMO_VOTANTES) assert.equal(celda.votaciones, 0);
  }
  assert.equal(celdas().filter((c) => c.celda).length, cuentas.size, "Ningún partido que emitió votos queda fuera");
});

test("junto con las votaciones de dos votantes, suman lo mismo que las cifras por legislador", () => {
  const cuentas = recuento();
  for (const { celda, camara, texto, id } of celdas().filter((c) => c.celda)) {
    const suyas = comparativa(PERIODO).camaras.find((x) => x.camara === camara).filas.map((f) => f.mayoriaPartido).filter((m) => m.grupo === texto);
    const { dos } = cuentas.get(`${camara}|${texto}`);
    const total = suyas.reduce((n, m) => n + m.total, 0);
    assert.equal(celda.total + dos[1], total, `${camara} ${id}`);
    assert.equal(celda.cantidad + dos[0], total - suyas.reduce((n, m) => n + m.cantidad, 0), `${camara} ${id}`);
  }
});
