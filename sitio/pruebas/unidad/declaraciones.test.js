// Declaraciones juradas de bienes (#46).
import assert from "node:assert/strict";
import test from "node:test";
import { leerJson } from "../../src/lib/datos.js";
import { declaraciones, declaracionesDe, porAnio } from "../../src/lib/declaraciones.js";
import { textos } from "../textos.js";

test("los años cuentan a cada persona una vez, por su última declaración", () => {
  const p = (fecha) => ({ ultima: { fecha } });
  assert.deepEqual(
    porAnio([p("2023-07-01"), p("2025-01-01"), p("2023-08-01"), p("2023-09-01")]).map((a) => [a.anio, a.cantidad, a.porcentaje]),
    [["2025", 1, 0.25], ["2023", 3, 0.75]],
  );
});

test("cada persona en ejercicio está una sola vez, con documento o sin él", () => {
  const { camaras } = declaraciones();
  assert.deepEqual(camaras.map((c) => c.id), ["senado", "diputados"]);
  for (const c of camaras) {
    assert.ok(c.encontradas.porcentaje > 0.5, c.id);
    assert.equal(new Set([...c.con, ...c.sin].map((p) => p.id)).size, c.encontradas.total);
    assert.equal(c.anios.reduce((n, a) => n + a.cantidad, 0), c.con.length);
    for (const p of [...c.con, ...c.anteriores]) {
      assert.ok(p.declaraciones.every((d) => d.fecha <= p.ultima.fecha && textos.declaraciones.motivos[d.motivo]), p.nombre);
      assert.match(p.ultima.url, /^https:\/\/portaldjbr\.contraloria\.gov\.py\/.+\/\d+$/);
      assert.deepEqual(declaracionesDe(p.id).lista, p.declaraciones);
    }
  }
});

test("los datos no llevan nada más que la fecha, el motivo, el cargo y el número", () => {
  for (const d of Object.values(leerJson("propios/declaraciones.json").legisladores).flat())
    assert.deepEqual(Object.keys(d).sort(), d.aMano ? ["aMano", "fecha", "id", "motivo"] : ["cargo", "fecha", "id", "institucion", "motivo"]);
});
