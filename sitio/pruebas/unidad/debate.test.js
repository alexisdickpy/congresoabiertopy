// Debate (#194, #198): palabras y buscador de los debates de cada cámara. Las búsquedas por el índice dan lo mismo que leer todo el texto.
import assert from "node:assert/strict";
import test from "node:test";
import { archivoDe, claves, conTodas, fragmento, lugaresDeFrase, parecidas, planear, porIntervencion, ubicar } from "../../src/lib/buscadorDebates.js";
import { debates, MUY_COMUN } from "../../src/lib/debates.js";
import { anchoDe, armarNube } from "../../src/lib/nube.js";
import { distintivos, MINIMO_DIPUTADO, palabras, sinRepetir, vaEnListas } from "../../src/lib/palabras.js";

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

for (const camara of ["diputados", "senadores"]) {
  const d = debates(camara);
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

  test(`${camara}: cada frase se encuentra en las mismas intervenciones y con los mismos usos que leyendo todo`, () => {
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

  test(`${camara}: “todas las palabras” trae las intervenciones que las tienen, juntas o no`, () => {
    const esperado = dichas.flatMap((p, n) => (p.includes("transporte") && p.includes("subsidio") ? [n] : []));
    const r = buscar("subsidio al transporte");
    assert.deepEqual(r.sueltas.map((x) => x.n), esperado);
    assert.ok(esperado.length > r.frase.length);
  });

  test(`${camara}: el fragmento es literal, marca lo buscado y da la página donde empieza`, () => {
    const { frase, plan } = buscar("caja de jubilaciones");
    for (const x of [frase[0], frase.at(-1), frase[frase.length >> 1]]) {
      const inicio = inicios[x.n];
      const f = fragmento(tramos.filter((t) => t.n === x.n), { n: x.n, inicio, cierre: inicio + guia.hablas[2 * x.n + 1], lugar: x.lugares[0], largo: plan.largo });
      assert.deepEqual(claves(f.partes.find((p) => p.marca).texto), ["caja", "de", "jubilaciones"]);
      // Los diarios del Senado son documentos sin páginas.
      assert.equal(f.pagina > 0, camara === "diputados");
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

  test(`${camara}: los archivos son chicos y cuadran con las sesiones`, () => {
    assert.equal(guia.sesiones.reduce((s, x) => s + x.intervenciones, 0), d.intervenciones);
    assert.equal(dichas.reduce((s, p) => s + p.length, 0), d.palabras);
    // Cloudflare Pages admite hasta 20.000 archivos por sitio.
    assert.ok(d.textos.length + d.indice.length < 4000);
    assert.ok(Math.max(...d.textos.map((t) => JSON.stringify(t).length)) < 60000);
    assert.ok(comunes.size < 60 && MUY_COMUN > 0);
  });

  test(`${camara}: los diarios que la Cámara quitó de su lista van señalados`, () => {
    const retirados = guia.sesiones.filter((s) => "retirado" in s);
    assert.ok(retirados.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.retirado) && s.retirado >= s.fecha));
    assert.ok(retirados.length < guia.sesiones.length / 10);
  });

  test(`${camara}: propone otras formas de la palabra, con sus tildes`, () => {
    const de = (p) => parecidas(p, d.indice[archivoDe(guia.primeras, p)]).map(([forma]) => forma);
    assert.ok(de("jubilado").includes("jubilación") && de("jubilado").includes("jubilados"));
    assert.ok(de("contralor").includes("contraloría") && !de("contralor").includes("contra"));
    assert.ok(!de("salud").includes("saludo"));
  });

  test(`${camara}: lo que no se une a un diputado conserva el rótulo del diario`, () => {
    const sueltos = guia.personas.filter((p) => p.rotulo);
    assert.ok(sueltos.length > 0 && sueltos.every((p) => !p.id && !p.nombre));
  });

  test(`${camara}: los conteos cuadran entre sí`, () => {
    const p = palabras(camara);
    const suma = (l) => l.reduce((s, x) => s + x.palabras, 0);
    assert.equal(suma(p.diputados), p.totalTodos);
    assert.equal(suma(p.partidos), p.totalTodos);
    assert.equal(suma(p.trimestres), p.totalTodos);
    assert.equal(suma(p.sesiones), p.totalTodos);
    assert.equal(p.datos.reparto[camara], p.totalTodos);
    assert.ok(p.atribuido > 0.98);
    // Las dos lecturas son de los mismos diarios: la página las muestra juntas.
    assert.deepEqual(p.sesiones.map((s) => s.url).sort(), d.sesiones.map((s) => s.url).sort());
    for (const d of p.diputados) assert.equal(d.compara, d.palabras >= MINIMO_DIPUTADO);
  });

  test(`${camara}: en la nube ninguna palabra se toca ni tapa el centro, y a más usos, más grande`, () => {
    const lista = palabras(camara).partidos[0].distintivas;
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

  test(`${camara}: no se muestran nombres de pila sueltos en ninguna nube`, () => {
    const p = palabras(camara);
    const todas = [p.masUsadas, ...p.partidos.map((g) => g.distintivas), ...p.trimestres.map((x) => x.distintivas), ...p.diputados.map((x) => x.distintivas)].flat();
    for (const nombre of ["fernanda", "maria", "diego", "rodrigo"]) assert.ok(!todas.some((x) => x.clave === nombre), nombre);
  });
}
