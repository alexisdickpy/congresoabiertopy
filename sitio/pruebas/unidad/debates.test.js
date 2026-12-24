// Buscador en los debates de Diputados (#198): las búsquedas por el índice dan lo mismo que leer todo el texto.
import assert from "node:assert/strict";
import test from "node:test";
import { archivoDe, claves, conTodas, fragmento, lugaresDeFrase, parecidas, planear, porIntervencion, ubicar } from "../../src/laboratorio/buscadorDebates.js";
import { debates, MUY_COMUN } from "../../src/laboratorio/debates.js";

const d = debates();
const { guia } = d;
const comunes = new Set(guia.comunes);
const inicios = [];
let total = 0;
for (let k = 1; k < guia.hablas.length; k += 2) {
  inicios.push(total);
  total += guia.hablas[k] + 1;
}
const tramos = d.textos.flat();
// Cada intervención completa, como lista de palabras.
const dichas = inicios.map(() => []);
for (const t of tramos) for (const c of claves(t.texto)) dichas[t.n].push(c);

/** Lo mismo que hace el navegador. */
function buscar(texto) {
  const plan = planear(texto, comunes);
  const entradas = new Map();
  for (const p of [...plan.frase.map((f) => f.palabra), ...plan.sueltas]) {
    const archivo = d.indice[archivoDe(guia.primeras, p)];
    if (Object.hasOwn(archivo, p)) entradas.set(p, archivo[p]);
  }
  return { plan, frase: porIntervencion(lugaresDeFrase(plan, entradas), inicios), sueltas: conTodas(plan, entradas, inicios) };
}

test("separa palabras sin tildes ni mayúsculas, con la ñ y el puso", () => {
  assert.deepEqual(claves("¡Itaipú, Ñemby y Niñez! N° 1.500 ko’ápe"), ["itaipu", "ñemby", "y", "niñez", "n", "1", "500", "ko'ape"]);
  assert.deepEqual([0, 4, 5, 99].map((x) => ubicar([0, 5, 9], x)), [0, 0, 1, 2]);
});

test("las palabras muy comunes van con la que las sigue, y las del final no cuentan", () => {
  const c = new Set(["de", "la", "a"]);
  assert.deepEqual(planear("caja de la Salud", c), {
    largo: 4,
    frase: [
      { palabra: "caja", tras: null, corre: 0 },
      { palabra: "la", tras: "de", corre: 2 },
      { palabra: "salud", tras: "la", corre: 3 },
    ],
    sueltas: ["caja", "salud"],
  });
  assert.equal(planear("voto de la", c).largo, 1);
  assert.equal(planear("de la", c).largo, 0);
});

test("cada frase se encuentra en las mismas intervenciones y con los mismos usos que leyendo todo", () => {
  for (const texto of ["Itaipú", "caja fiscal", "Hambre Cero", "transporte público", "voto en contra", "caja de jubilaciones", "la salud de los paraguayos", "a favor de la", "ministerio público", "zzz inexistente"]) {
    const buscada = claves(texto);
    while (comunes.has(buscada.at(-1))) buscada.pop();
    const esperado = [];
    dichas.forEach((palabras, n) => {
      const lugares = [];
      for (let i = palabras.indexOf(buscada[0]); i >= 0; i = palabras.indexOf(buscada[0], i + 1)) if (buscada.every((b, k) => palabras[i + k] === b)) lugares.push(inicios[n] + i);
      if (lugares.length) esperado.push({ n, lugares });
    });
    const { frase } = buscar(texto);
    assert.deepEqual(frase, esperado, texto);
    assert.equal(frase.length > 0, !texto.startsWith("zzz"), texto);
  }
});

test("“todas las palabras” trae las intervenciones que las tienen, juntas o no", () => {
  const esperado = dichas.flatMap((p, n) => (p.includes("transporte") && p.includes("subsidio") ? [n] : []));
  const r = buscar("subsidio al transporte");
  assert.deepEqual(r.sueltas.map((x) => x.n), esperado);
  assert.ok(esperado.length > r.frase.length);
});

test("el fragmento es literal, marca lo buscado y da la página donde empieza", () => {
  const { frase, plan } = buscar("caja de jubilaciones");
  for (const x of [frase[0], frase.at(-1), frase[frase.length >> 1]]) {
    const inicio = inicios[x.n];
    const f = fragmento(tramos.filter((t) => t.n === x.n), { n: x.n, inicio, cierre: inicio + guia.hablas[2 * x.n + 1], lugar: x.lugares[0], largo: plan.largo });
    assert.deepEqual(claves(f.partes.find((p) => p.marca).texto), ["caja", "de", "jubilaciones"]);
    const suyos = tramos.filter((t) => t.n === x.n);
    assert.ok(suyos.map((t) => t.texto).join(" ").includes(f.partes.map((p) => p.texto).join("")));
    assert.equal(f.pagina, suyos.findLast((t) => t.desde <= x.lugares[0]).pagina);
  }
  // Una frase que pasa de una página a la siguiente.
  const dos = [{ n: 0, pagina: 3, desde: 0, texto: "Habló de la caja" }, { n: 0, pagina: 4, desde: 4, texto: "fiscal ayer. Gracias." }];
  assert.deepEqual(fragmento(dos, { n: 0, inicio: 0, cierre: 7, lugar: 3, largo: 2, contexto: 1 }), {
    pagina: 3,
    partes: [{ texto: "la ", marca: false }, { texto: "caja fiscal", marca: true }, { texto: " ayer", marca: false }],
    antes: true,
    despues: true,
  });
  const cifra = [{ n: 0, pagina: 1, desde: 0, texto: "Son 40.000.000 de agua y 1.500 más" }];
  const f = fragmento(cifra, { n: 0, inicio: 0, cierre: 10, lugar: 5, largo: 1, contexto: 2 });
  assert.equal(f.partes.map((p) => p.texto).join(""), "40.000.000 de agua y 1.500");
});

test("los archivos son chicos y cuadran con las sesiones", () => {
  assert.equal(guia.sesiones.reduce((s, x) => s + x.intervenciones, 0), d.intervenciones);
  assert.equal(dichas.reduce((s, p) => s + p.length, 0), d.palabras);
  // Cloudflare Pages admite hasta 20.000 archivos por sitio.
  assert.ok(d.textos.length + d.indice.length < 4000);
  assert.ok(Math.max(...d.textos.map((t) => JSON.stringify(t).length)) < 60000);
  assert.ok(comunes.size < 60 && MUY_COMUN > 0);
});

test("propone otras formas de la palabra, con sus tildes", () => {
  const de = (p) => parecidas(p, d.indice[archivoDe(guia.primeras, p)]).map(([forma]) => forma);
  assert.ok(de("jubilado").includes("jubilación") && de("jubilado").includes("jubilados"));
  assert.ok(de("contralor").includes("contraloría") && !de("contralor").includes("contra"));
  assert.ok(!de("salud").includes("saludo"));
});

test("lo que no se une a un diputado conserva el rótulo del diario", () => {
  const sueltos = guia.personas.filter((p) => p.rotulo);
  assert.ok(sueltos.length > 0 && sueltos.every((p) => !p.id && !p.nombre));
});
