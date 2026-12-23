// Pruebas de los votos que coincidieron con la mayoría de su partido (lib/mayoriaPartido.js, #176) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { indice } from "../../src/lib/ficha.js";
import { comparativa } from "../../src/lib/legisladores.js";
import { MINIMO_VOTANTES, mayoriaDelPartido, mayoriaPorPartido } from "../../src/lib/mayoriaPartido.js";
import { composicion } from "../../src/lib/portada.js";

const PERIODO = "2023-2028";

/** Recuento propio, sin usar mayoriaDe ni conDesacuerdo: por cámara y partido, las votaciones con mayoría. */
function recuento() {
  const i = indice(PERIODO);
  const cuentas = new Map();
  for (const [, votos] of i.votos) {
    const emitidos = votos.filter((v) => !["AUSENTE", "NO VOTA", ""].includes(v.sentidoVotacion ?? ""));
    const si = emitidos.filter((v) => v.sentidoVotacion === "SI").length;
    const no = emitidos.filter((v) => v.sentidoVotacion === "NO").length;
    const grupos = {};
    for (const v of emitidos) {
      const l = i.legisladores.get(Number(v.idLegislador));
      if (l?.partidoPolitico) (grupos[`${l.camaraParlamentario}|${l.partidoPolitico}`] ??= []).push(v.sentidoVotacion);
    }
    for (const [clave, sentidos] of Object.entries(grupos)) {
      const cantidades = Object.values(Object.groupBy(sentidos, (s) => s)).map((x) => x.length).sort((a, b) => b - a);
      if (!cuentas.has(clave)) cuentas.set(clave, { tres: [0, 0, 0], dos: [0, 0], desacuerdo: [0, 0, 0] });
      if (sentidos.length < 2 || cantidades[0] === cantidades[1]) continue;
      const c = cuentas.get(clave);
      const sumar = (x) => ((x[0] += cantidades[0]), (x[1] += sentidos.length), x.length > 2 && x[2]++);
      sumar(sentidos.length === 2 ? c.dos : c.tres);
      if (sentidos.length > 2 && Math.min(si, no) * 10 >= emitidos.length) sumar(c.desacuerdo);
    }
  }
  return cuentas;
}

test("las cifras de cada partido coinciden con el recuento desde los votos", () => {
  const cuentas = recuento();
  let revisados = 0;
  for (const c of mayoriaPorPartido(PERIODO)) {
    for (const p of [...c.partidos, ...c.sinCifra]) {
      const x = cuentas.get(`${c.camara}|${p.texto}`);
      assert.deepEqual([p.todas.cantidad, p.todas.total, p.todas.votaciones], x.tres, `${c.camara} ${p.sigla}`);
      assert.deepEqual([p.desacuerdo.cantidad, p.desacuerdo.total, p.desacuerdo.votaciones], x.desacuerdo, `${c.camara} ${p.sigla}, desacuerdo`);
      revisados++;
    }
  }
  assert.equal(revisados, cuentas.size, "Todos los partidos que emitieron votos figuran, con cifra o sin ella");
});

test("junto con las votaciones de dos votantes, suman lo mismo que las cifras por legislador", () => {
  const cuentas = recuento();
  for (const c of mayoriaPorPartido(PERIODO)) {
    const filas = comparativa(PERIODO).camaras.find((x) => x.camara === c.camara).filas;
    for (const p of c.partidos) {
      const suyas = filas.filter((f) => f.mayoriaPartido.grupo === p.texto).map((f) => f.mayoriaPartido);
      const { dos } = cuentas.get(`${c.camara}|${p.texto}`);
      const total = suyas.reduce((n, m) => n + m.total, 0);
      assert.equal(p.todas.total + dos[1], total, `${c.camara} ${p.sigla}`);
      assert.equal(p.todas.cantidad + dos[0], total - suyas.reduce((n, m) => n + m.cantidad, 0), `${c.camara} ${p.sigla}`);
    }
  }
});

test("orden por legisladores en ejercicio; quienes no llegan al mínimo de votantes van sin cifra", () => {
  const camaras = mayoriaPorPartido(PERIODO);
  assert.equal(camaras.length, 2);
  for (const c of camaras) {
    const bancas = new Map(composicion(PERIODO).find((x) => x.camara === c.camara).partidos.map((p) => [p.id, p.cantidad]));
    const orden = c.partidos.map((p) => bancas.get(p.id) ?? 0);
    assert.deepEqual(orden, [...orden].sort((a, b) => b - a));
    for (const p of c.partidos) assert.ok(p.todas.total >= MINIMO_VOTANTES * p.todas.votaciones && p.desacuerdo.votaciones <= p.todas.votaciones);
    for (const p of c.sinCifra) assert.deepEqual([p.todas.votaciones, p.todas.total], [0, 0]);
  }
  assert.equal(mayoriaDelPartido(PERIODO, "asociacion-nacional-republicana-anr").length, 2);
  assert.deepEqual(mayoriaDelPartido(PERIODO, "no-existe"), []);
});
