// Laboratorio (#193) y palabras de los debates (#194).
import assert from "node:assert/strict";
import test from "node:test";
import { buscarTermino, cadaDiezMil, claveDe } from "../../src/laboratorio/buscador.js";
import { distintivos, MINIMO_DIPUTADO, palabras, sinRepetir, vaEnListas } from "../../src/laboratorio/palabras.js";
import { direccionesDelSitemap } from "../../src/lib/seo.js";
import { menuPrincipal } from "../../src/lib/navegacion.js";
import * as rutas from "../../src/lib/rutas.js";

test("la clave de búsqueda ignora tildes y mayúsculas, pero no la ñ", () => {
  assert.equal(claveDe("  Itaipú "), "itaipu");
  assert.equal(claveDe("Niñez, 2026"), "niñez");
  const terminos = [["caja", "caja", 9], ["caja fiscal", "Caja Fiscal", 5], ["encaja", "encaja", 4]];
  assert.deepEqual(buscarTermino(terminos, "CAJA"), { exacto: terminos[0], parecidos: [terminos[1]] });
  assert.deepEqual(buscarTermino(terminos, " "), { exacto: null, parecidos: [] });
  assert.equal(cadaDiezMil(5, 1000), 50);
});

test("distintivo es lo que se usa más que el resto, no lo que más se usa", () => {
  // Término 0: común en todos. Término 1: propio del grupo. Término 2: muy pocos usos.
  const r = distintivos({ usos: [[0, 100], [1, 40], [2, 5]], total: 10000, usosTodos: [1000, 50, 5], totalTodos: 100000 });
  assert.deepEqual(r.map((x) => x.i), [1]);
  assert.ok(Math.abs(r[0].razon - 36) < 1e-9);
});

test("las listas dejan afuera el trámite y las muletillas", () => {
  for (const x of ["proyecto", "proyecto de ley", "obviamente", "san"]) assert.equal(vaEnListas(x, x), false, x);
  assert.ok(vaEnListas("ips", "IPS") && vaEnListas("caja de jubilaciones"));
  assert.deepEqual(sinRepetir(["caja fiscal", "caja", "salud"], (x) => x, 5), ["caja fiscal", "salud"]);
});

test("los conteos cuadran entre sí", () => {
  const p = palabras();
  const suma = (l) => l.reduce((s, x) => s + x.palabras, 0);
  assert.equal(suma(p.diputados), p.totalTodos);
  assert.equal(suma(p.partidos), p.totalTodos);
  assert.equal(suma(p.trimestres), p.totalTodos);
  assert.equal(suma(p.sesiones), p.totalTodos);
  assert.equal(p.datos.reparto.diputados, p.totalTodos);
  assert.ok(p.atribuido > 0.98);
  const b = p.paraBuscador();
  for (const [clave, , usos, porPartido, porTrimestre] of b.terminos) {
    assert.equal(porTrimestre.reduce((s, x) => s + x, 0), usos, clave);
    assert.ok(porPartido.reduce((s, x) => s + x, 0) <= usos, clave);
  }
  for (const d of p.diputados) assert.equal(d.compara, d.palabras >= MINIMO_DIPUTADO);
});

test("el Laboratorio no aparece en el menú ni en el sitemap", () => {
  assert.ok(!direccionesDelSitemap().some((u) => u.includes(rutas.laboratorio())));
  assert.ok(!menuPrincipal().some((e) => e.url.startsWith(rutas.laboratorio())));
});
