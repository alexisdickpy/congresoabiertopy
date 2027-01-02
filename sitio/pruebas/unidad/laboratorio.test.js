// Laboratorio (#193) y palabras de los debates (#194).
import assert from "node:assert/strict";
import test from "node:test";
import { buscarTermino, cadaDiezMil, claveDe } from "../../src/laboratorio/buscador.js";
import { anchoDe, armarNube } from "../../src/laboratorio/nube.js";
import { filtrar, votoDe } from "../../src/laboratorio/filtroVotaciones.js";
import { votacionesLaboratorio } from "../../src/laboratorio/votaciones.js";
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

for (const camara of ["diputados", "senadores"]) test(`los conteos cuadran entre sí: ${camara}`, () => {
  const p = palabras(camara);
  const suma = (l) => l.reduce((s, x) => s + x.palabras, 0);
  assert.equal(suma(p.diputados), p.totalTodos);
  assert.equal(suma(p.partidos), p.totalTodos);
  assert.equal(suma(p.trimestres), p.totalTodos);
  assert.equal(suma(p.sesiones), p.totalTodos);
  assert.equal(p.datos.reparto[camara], p.totalTodos);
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

test("en la nube ninguna palabra se toca ni tapa el centro, y a más usos, más grande", () => {
  const lista = palabras().partidos[0].distintivas;
  const n = armarNube(lista, { ancho: 460, alto: 330, minimo: 15, maximo: 40, centro: 44 });
  assert.ok(n.palabras.length >= lista.length * 0.8);
  assert.deepEqual(n, armarNube(lista, { ancho: 460, alto: 330, minimo: 15, maximo: 40, centro: 44 }));
  const cajas = n.palabras.map((p) => ({ x: p.x, y: p.y - p.letra * 0.34, w: anchoDe(p.texto) * p.letra, h: p.letra * 0.98 }));
  cajas.forEach((a, i) => {
    for (const b of cajas.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > (a.w + b.w) / 2 || Math.abs(a.y - b.y) > (a.h + b.h) / 2);
    assert.ok(Math.hypot(Math.max(0, Math.abs(a.x) - a.w / 2), Math.max(0, Math.abs(a.y) - a.h / 2)) > 44);
  });
  assert.equal(n.palabras[0].letra, Math.max(...n.palabras.map((p) => p.letra)));
});

test("votaciones: filtros y voto de un diputado", () => {
  const v = [
    { tipo: "proyecto", nueva: true, asunto: "Proyecto de Ley de Energía", rotulo: "A consideración", si: "Aprobación", resultado: "Rechazado", expedientes: ["D-123456"], fecha: "2026-12-02", votos: [[0, 2], [3], [1]] },
    { tipo: "quorum", nueva: false, asunto: "Control de quórum", rotulo: null, si: null, resultado: null, expedientes: [], fecha: "2026-11-02", votos: [[0], [], []] },
  ];
  assert.deepEqual(filtrar(v, {}), v);
  assert.deepEqual(filtrar(v, { tipo: "quorum" }), [v[1]]);
  assert.deepEqual(filtrar(v, { soloNuevas: true }), [v[0]]);
  assert.deepEqual(filtrar(v, { texto: "energia rechazado" }), [v[0]]);
  assert.deepEqual(filtrar(v, { texto: "D-123456 02/12/2026" }), [v[0]]);
  assert.deepEqual(filtrar(v, { texto: "salud" }), []);
  assert.deepEqual([0, 1, 3, 9].map((k) => votoDe(v[0], k)), ["SI", "NO", "BLANCO", null]);
});

test("votaciones: lo que ve el navegador cuadra con las planillas", () => {
  const { datos, nuevas, coinciden, meses, porTipo, paraNavegador } = votacionesLaboratorio();
  assert.equal(nuevas + coinciden, datos.votaciones.length);
  assert.equal(Object.values(porTipo).reduce((s, n) => s + n, 0), nuevas);
  assert.equal(meses.reduce((s, m) => s + m.nuevas, 0), nuevas);
  const n = paraNavegador();
  assert.equal(n.votaciones.length, datos.votaciones.length);
  const originales = new Map(datos.votaciones.map((v) => [v.id, v]));
  for (const v of n.votaciones) {
    const o = originales.get(v.id);
    assert.deepEqual(v.votos.map((g) => g.length), [o.totales.SI, o.totales.BLANCO, o.totales.NO], v.id);
    ["SI", "BLANCO", "NO"].forEach((clave, i) => v.votos[i].forEach((k) => assert.equal(o.votos[n.diputados[k].id], clave, v.id)));
    if (o.enApi) assert.ok(!v.nueva);
  }
});
