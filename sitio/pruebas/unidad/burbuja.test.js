import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { lugarDe, sugerenciasDe } from "../../src/laboratorio/burbuja.js";

const textos = JSON.parse(readFileSync(new URL("../../src/laboratorio/textos.json", import.meta.url))).burbuja.sugerencias;

test("la burbuja reconoce la sección y la ficha de cada página (#169)", () => {
  assert.deepEqual(lugarDe("/"), { seccion: "portada" });
  assert.deepEqual(lugarDe("/leyes/"), { seccion: "leyes" });
  assert.deepEqual(lugarDe("/leyes/7513/"), { seccion: "ley", clave: "7513" });
  assert.deepEqual(lugarDe("/legisladores/mapa/"), { seccion: "legisladores" });
  assert.equal(lugarDe("/legisladores/raul-luis-latorre-martinez/").seccion, "legislador");
});

test("las sugerencias son de la página y nunca quedan sin completar (#169)", () => {
  assert.deepEqual(sugerenciasDe(textos, "ley", "7513")[1], "¿Cómo se votó la ley 7513?");
  assert.deepEqual(sugerenciasDe(textos, "ley", ""), textos.general);
  assert.deepEqual(sugerenciasDe(textos, "otra"), textos.general);
  assert.deepEqual(sugerenciasDe(textos, "constructor"), textos.general);
  for (const s of Object.keys(textos)) assert.ok(sugerenciasDe(textos, s, "X").every((x) => !x.includes("{")));
});
