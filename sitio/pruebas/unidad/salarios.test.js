// Salario de cada legislador en su ficha (#52).
import assert from "node:assert/strict";
import test from "node:test";
import { calcular, CONCEPTOS, datosDeSalarios, guaranies, mesesEntre, mesLargo, salarioDe } from "../../src/lib/salarios.js";
import { legisladores } from "../../src/lib/legisladores.js";
import { textos } from "../textos.js";

const nomina = (mes, filas, otros = {}) => ({ mes, nomina: `https://ejemplo.test/${mes}.pdf`, filas, ...otros });

test("los montos y los meses se escriben bien", () => {
  assert.equal(guaranies(37900000), "G.\u00a037.900.000");
  assert.equal(guaranies(0), "G.\u00a00");
  assert.equal(mesLargo("2026-11"), "noviembre de 2026");
  assert.deepEqual(mesesEntre("2024-11", "2025-02"), ["2024-11", "2024-12", "2025-01", "2025-02"]);
});

test("por mes y acumulado suman solo dieta y gastos de representación", () => {
  const camara = {
    nominas: [
      nomina("2025-01", [[1, 112, 100, 80], [1, 113, 10, 8], [1, 133, 50, 50], [1, 232, 70, 70], [2, 112, 999, 999]]),
      nomina("2025-03", [[2, 112, 999, 999]], { incompleta: true }),
      nomina("2025-04", [[1, 112, 100, 80], [1, 113, 20, 16], [1, 112, 100, 80, "2025-03"], [1, 114, 120, 0]]),
      nomina("2025-05", [[1, 112, 100, 0]]),
    ],
  };
  const s = calcular(camara, 1);
  // La última fila está sin devengar: ni es su monto mensual ni se acumula.
  assert.deepEqual([s.mensual.mes, s.mensual.esLaUltima, s.mensual.presupuestado, s.mensual.devengado], ["2025-04", false, 120, 96]);
  assert.deepEqual([s.acumulado.desde, s.acumulado.hasta, s.acumulado.nominas, s.acumulado.presupuestado, s.acumulado.devengado], ["2025-01", "2025-04", 2, 330, 264]);
  assert.deepEqual(s.otros, [{ concepto: "aguinaldo", presupuestado: 120, veces: 1 }, { concepto: "responsabilidad", presupuestado: 50, veces: 1 }, { concepto: "viaticos", presupuestado: 70, veces: 1 }]);
  assert.deepEqual([s.sinNomina, s.incompletas], [["2025-02"], ["2025-03"]]);
  assert.deepEqual(s.meses.map((m) => m.total), [160, 0, 0, 340, 100]);
  assert.equal(calcular(camara, 3), null);
});

test("cada fila es de un legislador del período y de un concepto con nombre", () => {
  const ids = new Set(legisladores().flatMap((p) => p.registros.map((r) => r.id)));
  const camaras = datosDeSalarios();
  assert.deepEqual(Object.keys(camaras).sort(), ["diputados", "senado"]);
  for (const c of Object.values(camaras)) {
    const meses = c.nominas.map((n) => n.mes);
    assert.deepEqual(meses, [...new Set(meses)].sort());
    assert.equal(meses[0], "2023-07");
    for (const n of c.nominas) {
      assert.match(n.nomina, /^https:\/\/(adminweb\.senado|diputados)\.gov\.py\//);
      for (const [id, objeto, presupuestado, devengado] of n.filas) {
        assert.ok(ids.has(id) && textos.legisladores.salario.conceptos[CONCEPTOS[objeto]], `${n.mes} ${id} ${objeto}`);
        assert.ok(devengado >= 0 && devengado <= presupuestado, `${n.mes} ${id}`);
      }
    }
  }
});

test("el acumulado de cada legislador coincide con un recuento directo", () => {
  for (const c of Object.values(datosDeSalarios())) {
    const filas = c.nominas.flatMap((n) => n.filas);
    for (const id of new Set(filas.map((f) => f[0]))) {
      const suyas = filas.filter((f) => f[0] === id && (f[1] === 112 || f[1] === 113) && f[3] > 0);
      const s = salarioDe(id);
      if (!s) { assert.equal(suyas.length, 0); continue; }
      assert.equal(s.acumulado.presupuestado, suyas.reduce((n, f) => n + f[2], 0));
      assert.equal(s.acumulado.devengado, suyas.reduce((n, f) => n + f[3], 0));
      assert.ok(s.mensual.presupuestado <= s.acumulado.presupuestado);
    }
  }
});
