// Pruebas de las sesiones de Diputados y su control de quórum (#185) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { fuente } from "../../src/lib/datos.js";
import { ESTADOS, sesionesDiputados } from "../../src/lib/sesiones.js";

const PERIODO = "2023-2028";
const datos = fuente(PERIODO, "sesiones-diputados.json");
const s = sesionesDiputados(PERIODO);

test("cada sesión se cuenta una vez, en su tipo, su año y uno solo de los tres estados", () => {
  assert.equal(s.sesiones.length, datos.length);
  for (const t of s.tipos) {
    const suyas = datos.filter((d) => d._propio.tipo === t.tipo);
    assert.equal(t.total, suyas.length);
    for (const e of ESTADOS) assert.equal(t[e.clave], suyas.filter((d) => d._propio.estado === e.valor).length, `${t.tipo} ${e.clave}`);
    assert.equal(t.inicio + t.levantada + t.ninguna, t.total);
    assert.deepEqual(t.anios.flatMap((a) => a.sesiones.map((x) => x.id)).sort(), suyas.map((d) => d.idSesion).sort());
  }
});

test("el estado concuerda con el texto oficial guardado", () => {
  for (const d of datos) {
    const sinQuorum = /^No .*qu[oó]rum/i;
    if (d._propio.estado === "sin quórum al inicio") assert.match(d.controlInicial, sinQuorum, d.idSesion);
    else assert.ok(!sinQuorum.test(d.controlInicial ?? ""), d.idSesion);
    if (d._propio.estado === "levantada por falta de quórum") assert.match(d.cierre, /^No .*qu[oó]rum.*Se levanta la sesi[oó]n\.$/i, d.idSesion);
    else assert.equal(d.cierre, null, d.idSesion);
    assert.ok(d.url.includes(`/${d.idSesion}/`), d.idSesion);
  }
});

test("las cifras revisadas a mano hasta el 24/12/2026 no cambian", () => {
  const hasta = datos.filter((d) => d._propio.fecha <= "2026-12-24");
  const cifras = (tipo, anio) => ESTADOS.map((e) => hasta.filter((d) => d._propio.tipo === tipo && d._propio.fecha.startsWith(anio) && d._propio.estado === e.valor).length);
  assert.deepEqual(cifras("ORDINARIA", "2025"), [4, 22, 4]);
  assert.deepEqual(cifras("ORDINARIA", "2026"), [16, 19, 4]);
  assert.deepEqual(cifras("EXTRAORDINARIA", "2025"), [4, 4, 7]);
  assert.deepEqual(cifras("EXTRAORDINARIA", "2026"), [3, 21, 17]);
});

test("solo cuenta como extraordinaria del mismo día una que sí comenzó", () => {
  const porUrl = new Map(s.sesiones.map((x) => [x.url, x]));
  for (const x of s.sesiones) {
    if (!x.extraordinaria) continue;
    const otra = porUrl.get(x.extraordinaria);
    assert.deepEqual([x.tipo, x.estado, otra.tipo, otra.iso], ["ORDINARIA", "inicio", "EXTRAORDINARIA", x.iso], x.id);
    assert.notEqual(otra.estado, "inicio", x.id);
  }
  assert.ok(s.conExtraordinaria <= s.ordinariasSinInicio);
  assert.equal(s.ordinariasSinInicio, s.tipos[0].inicio);
});
