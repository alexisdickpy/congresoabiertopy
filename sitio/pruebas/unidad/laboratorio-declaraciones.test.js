// Declaraciones juradas de bienes (#46).
import assert from "node:assert/strict";
import test from "node:test";
import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { declaraciones, porAnio } from "../../src/laboratorio/declaraciones.js";

test("los años cuentan a cada persona una vez, por su última declaración", () => {
  const p = (fecha) => ({ ultima: { fecha } });
  assert.deepEqual(porAnio([p("2023-07-01"), p("2025-01-01"), p("2023-08-01"), p("2023-09-01")]), [{ anio: "2025", cantidad: 1, parte: 0.25 }, { anio: "2023", cantidad: 3, parte: 0.75 }]);
});

test("cada persona en ejercicio está una sola vez, con documento o sin él", () => {
  const { camaras } = declaraciones();
  assert.deepEqual(camaras.map((c) => c.id), ["senado", "diputados"]);
  for (const c of camaras) {
    assert.ok(c.con.length > c.total / 2, c.id);
    assert.equal(new Set([...c.con, ...c.sin].map((p) => p.id)).size, c.total);
    assert.equal(c.anios.reduce((n, a) => n + a.cantidad, 0), c.con.length);
    for (const p of [...c.con, ...c.anteriores]) {
      assert.ok(p.declaraciones.every((d) => d.fecha <= p.ultima.fecha && textos.declaraciones.motivos[d.motivo]), p.nombre);
      assert.match(p.ultima.url, /^https:\/\/portaldjbr\.contraloria\.gov\.py\/.+\/\d+$/);
    }
  }
});
