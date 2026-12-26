// Salarios de los legisladores (#52).
import assert from "node:assert/strict";
import test from "node:test";
import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { resumir } from "../../src/laboratorio/personaSalarios.js";
import { CONCEPTOS, cambios, descuentos, fijoDe, generalDe, guaranies, mesesEntre, salarios } from "../../src/laboratorio/salarios.js";

test("los montos y los meses se escriben bien", () => {
  assert.equal(guaranies(37900000), "G. 37.900.000");
  assert.equal(guaranies(0), "G. 0");
  assert.deepEqual(mesesEntre("2024-11", "2025-02"), ["2024-11", "2024-12", "2025-01", "2025-02"]);
});

test("el monto fijo no suma viáticos, bonificaciones ni pagos de otros meses", () => {
  const filas = [[1, 112, 100, 80], [1, 113, 10, 8], [1, 133, 50, 50], [1, 232, 70, 70], [1, 112, 100, 80, "2025-01"]];
  assert.deepEqual(fijoDe(filas).get(1), { dieta: 100, representacion: 10, presupuestado: 110, devengado: 88 });
  assert.equal(fijoDe([[1, 112, 100, 80]]).get(1).representacion, null);
  assert.equal(fijoDe([[1, 112, 100, 80], [1, 113, 0, 0]]).get(1).representacion, 0);
});

test("el monto general es el que más se repite", () => {
  const filas = [1, 2, 3].flatMap((id) => [[id, 112, 100, 80], [id, 113, id === 3 ? 30 : 10, 8]]);
  assert.deepEqual(generalDe(filas), { dieta: 100, representacion: 10, presupuestado: 110, devengado: 88, cantidad: 2 });
});

test("los cambios y los porcentajes saltean los meses sin nómina", () => {
  const mes = (m, presupuestado, devengado) => ({ mes: m, general: presupuestado ? { presupuestado, devengado } : null });
  const serie = [mes("2025-01", 100, 80), mes("2025-02"), mes("2025-03", 100, 80), mes("2025-04", 200, 156)];
  assert.deepEqual(cambios(serie), [{ mes: "2025-01", presupuestado: 100 }, { mes: "2025-04", presupuestado: 200 }]);
  assert.deepEqual(descuentos(serie), [{ desde: "2025-01", hasta: "2025-03", porcentaje: 20 }, { desde: "2025-04", hasta: "2025-04", porcentaje: 22 }]);
});

test("cada fila es de una persona con ficha y de un concepto con nombre", () => {
  const { camaras, paraNavegador } = salarios();
  assert.deepEqual(camaras.map((c) => c.id), ["senado", "diputados"]);
  for (const clave of Object.values(CONCEPTOS)) assert.ok(textos.salarios.conceptos[clave], clave);
  const datos = paraNavegador();
  for (const c of camaras) {
    assert.ok(c.general.cantidad > (c.distintos.length + c.iguales.length) / 2, c.id);
    assert.equal(c.general.cantidad, c.iguales.length);
    for (const p of Object.values(datos[c.id].personas)) {
      assert.ok(p.url && p.nombre && p.filas.length);
      for (const [mes, objeto, presupuestado, devengado] of p.filas) {
        assert.ok(datos[c.id].nominas[datos[c.id].meses[mes]] && CONCEPTOS[objeto], p.nombre);
        assert.ok(devengado <= presupuestado, p.nombre);
      }
    }
  }
});

test("lo que la página explica del devengado es lo que muestran los datos", () => {
  const [senado, diputados] = salarios().camaras;
  assert.deepEqual(senado.descuentos.map((d) => d.porcentaje), [0]);
  assert.ok(diputados.descuentos.every((d) => d.porcentaje > 0));
});

test("cada mes de una persona dice si tiene datos o por qué no", () => {
  const camara = { meses: ["2025-01", "2025-02", "2025-03", "2025-04"], nominas: { "2025-01": "a", "2025-03": "c", "2025-04": "d" }, incompletas: ["2025-03"],
    personas: { 1: { filas: [[0, 232, 70, 70], [0, 112, 100, 80], [0, 113, 10, 8]] } } };
  const meses = resumir(camara, "1");
  assert.deepEqual(meses.map((m) => m.estado), ["con", "sinNomina", "incompleta", "sinDatos"]);
  assert.equal(meses[0].total, 110);
  assert.deepEqual(meses[0].partes.map((p) => p.concepto), ["viaticos", "representacion", "dieta"]);
});
