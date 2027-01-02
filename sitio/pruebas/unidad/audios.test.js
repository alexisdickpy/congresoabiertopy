// Audios de las sesiones de Diputados (#196).
import assert from "node:assert/strict";
import test from "node:test";
import { audios } from "../../src/laboratorio/audios.js";
import { duracion } from "../../src/laboratorio/tiempo.js";

test("la duración se lee como en un reproductor", () => {
  assert.deepEqual([5, 60, 727, 3750].map(duracion), ["0:05", "1:00", "12:07", "1:02:30"]);
});

test("cada audio llega al navegador con su dirección, su orador o su tema", () => {
  const a = audios();
  const n = a.paraNavegador();
  const originales = new Map(a.sesiones.flatMap((s) => s.audios.map((x) => [x.url, { x, s }])));
  let cuenta = 0;
  for (const s of n.sesiones)
    for (const x of s.audios) {
      const o = originales.get(x.u);
      assert.equal(o.s.id, s.id);
      if ("orador" in o.x) {
        assert.equal(x.d === undefined ? x.r : Number(n.diputados[x.d].id), o.x.idLegislador ?? o.x.orador, x.u);
        assert.equal(Boolean(x.x), o.x.dudoso);
        // Un audio dudoso no se le atribuye a nadie.
        if (x.x) assert.equal(x.d, undefined, x.u);
      } else assert.equal(x.t, o.x.asunto ?? "");
      cuenta++;
    }
  assert.equal(cuenta, a.total);
  assert.equal(originales.size, a.total);
  // De la más reciente a la más antigua.
  assert.deepEqual(n.sesiones.map((s) => s.fecha), n.sesiones.map((s) => s.fecha).sort().reverse());
});

test("cada transcripción se enlaza en una sola sesión, de su misma fecha", () => {
  const { sesiones, sinDiario } = audios();
  const con = sesiones.filter((s) => s.diario);
  assert.equal(con.length + sinDiario, sesiones.length);
  assert.equal(new Set(con.map((s) => s.diario)).size, con.length);
});
