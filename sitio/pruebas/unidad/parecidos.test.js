// Pruebas de "Quiénes votan parecido" (lib/parecidos.js y lib/comparador.js, #159).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { comprimir, MINIMO_EN_COMUN, ordenados, porcentajeDe, TRAMOS, tramoDe } from "../../src/lib/comparador.js";
import { agrupar, azar, conDesacuerdo, enlacePromedio, FIRMEZA_GRUPO, jaccard, MINIMO_EMITIDOS, MINIMO_GRUPO, nombreCorto, parecidos, votosEnComun } from "../../src/lib/parecidos.js";

const PERIODO = "2023-2028";

test("votaciones con desacuerdo: la opción menos votada entre SI y NO tiene al menos 10 % de los votos emitidos", () => {
  const votos = (si, no, otros = []) => [...Array(si).fill("SI"), ...Array(no).fill("NO"), ...otros];
  assert.ok(conDesacuerdo(votos(9, 1)));
  assert.ok(!conDesacuerdo(votos(10, 1)));
  assert.ok(!conDesacuerdo(votos(20, 0)));
  // AUSENTE y NO VOTA no son votos emitidos; la abstención sí.
  assert.ok(conDesacuerdo(votos(9, 1, Array(30).fill("AUSENTE"))));
  assert.ok(conDesacuerdo(votos(9, 1, Array(30).fill("NO VOTA"))));
  assert.ok(!conDesacuerdo(votos(9, 1, ["ABSTENCIÓN/BLANCO"])));
  assert.ok(!conDesacuerdo([]));
});

test("porcentaje de un par: mínimo en común y 100 % solo si votaron igual en todas", () => {
  assert.equal(porcentajeDe(19, MINIMO_EN_COMUN - 1), null);
  assert.equal(porcentajeDe(20, 20), 100);
  assert.equal(porcentajeDe(299, 300), 99);
  assert.equal(porcentajeDe(0, 40), 0);
  assert.equal(porcentajeDe(30, 40), 75);
  assert.deepEqual([100, 90, 89, 75, 74, 50, 49, 25, 24, 0].map((p) => TRAMOS[tramoDe(p)]), [90, 90, 75, 75, 50, 50, 25, 25, 0, 0]);
});

test("votos en común y orden del comparador", () => {
  const { iguales, comun } = votosEnComun([["SI", "NO", undefined], ["SI", "SI", "SI"], ["NO", "NO", "SI"]], [0, 1, 2]);
  assert.deepEqual([iguales[0][1], comun[0][1]], [1, 2]);
  assert.deepEqual([iguales[1][2], comun[1][2]], [1, 3]);
  // Persona 0 con las demás: 1 y 3 con la misma proporción (primero la de más en común) y 2 bajo el mínimo.
  const i = [[0, 15, 9, 30], [15, 0, 0, 0], [9, 0, 0, 0], [30, 0, 0, 0]];
  const c = [[0, 20, 10, 40], [20, 0, 0, 0], [10, 0, 0, 0], [40, 0, 0, 0]];
  const r = ordenados({ personas: 4, iguales: comprimir(i), comun: comprimir(c) }, 0);
  assert.deepEqual(r.filas.map((f) => f.n), [3, 1]);
  assert.deepEqual(r.sinCifra.map((f) => f.n), [2]);
});

test("enlace promedio: une primero lo más cercano", () => {
  const d = [[0, 1, 9, 9], [1, 0, 9, 9], [9, 9, 0, 2], [9, 9, 2, 0]];
  assert.deepEqual(enlacePromedio(d).get(2).map((g) => [...g].sort()).sort(), [[0, 1], [2, 3]]);
  assert.equal(jaccard([1, 2, 3], [2, 3, 4]), 0.5);
});

/** Votos inventados: bloques que votan casi siempre igual y, entre bloques, al azar. */
function inventar(tamanos, votaciones = 120, ruido = 0.05) {
  const rnd = azar(5);
  const lineas = tamanos.map(() => Array.from({ length: votaciones }, () => (rnd() < 0.5 ? "SI" : "NO")));
  const votos = tamanos.flatMap((t, b) => Array.from({ length: t }, () => lineas[b].map((x) => (rnd() < ruido ? (x === "SI" ? "NO" : "SI") : x))));
  return { votos, dias: lineas[0].map((_, v) => `d${Math.floor(v / 3)}`) };
}

test("grupos: encuentra los bloques, no inventa grupos donde no los hay y no usa el partido", () => {
  const { votos, dias } = inventar([8, 5, 4]);
  const g = agrupar(votos, dias, { repeticiones: 100 });
  assert.deepEqual(g.grupos, [[0, 1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12], [13, 14, 15, 16]]);
  assert.ok(g.entreDos.every((x) => !x));
  const uno = inventar([14], 120, 0.2);
  assert.equal(agrupar(uno.votos, uno.dias, { repeticiones: 100 }).grupos.length, 1);
});

const datos = parecidos(PERIODO);

test("datos reales: personas, mínimos y grupos firmes en las dos cámaras", () => {
  assert.equal(datos.camaras.length, 2);
  for (const c of datos.camaras) {
    assert.ok(c.votaciones > 50 && c.personas.length > 40, c.camara);
    assert.deepEqual(c.grupos.flat().sort((a, b) => a - b), c.personas.map((_, n) => n), "Cada persona está en un solo grupo");
    c.grupos.forEach((g, k) => {
      if (k) assert.ok(g.length <= c.grupos[k - 1].length, "Los grupos van de mayor a menor");
      assert.ok(g.length >= MINIMO_GRUPO && c.firmezaDeGrupos[k] >= FIRMEZA_GRUPO);
      for (const n of g) assert.equal(c.personas[n].grupo, k);
    });
    for (const [n, p] of c.personas.entries()) assert.ok(p.url && p.corto && p.clase && c.iguales[n].every((x, m) => x <= c.comun[n][m]), p.nombre);
  }
});

test("datos reales: el resultado no depende del orden de las personas ni de la semilla", () => {
  // El Senado, que es el caso más parejo. El orden al revés cambia los empates; otra semilla, los días quitados.
  const c = datos.camaras.find((x) => /SENADORES/.test(x.camara));
  const { votos, dias } = votosDe(c);
  const n = votos.length;
  const nombres = (grupos, alReves) => grupos.map((g) => g.map((i) => (alReves ? n - 1 - i : i)).sort((a, b) => a - b));
  assert.deepEqual(nombres(agrupar(votos, dias).grupos), nombres(c.grupos));
  assert.deepEqual(nombres(agrupar([...votos].reverse(), dias, { semilla: 7 }).grupos, true), nombres(c.grupos));
});

test("datos reales: los pares recalculados desde votos.csv", () => {
  for (const c of datos.camaras) {
    const { votos } = votosDe(c);
    assert.equal(votos[0].length, c.votaciones);
    votos.forEach((v, a) => {
      assert.ok(v.filter(Boolean).length >= MINIMO_EMITIDOS);
      for (let b = 0; b < a; b++) {
        let [iguales, comun] = [0, 0];
        v.forEach((x, k) => {
          if (!x || !votos[b][k]) return;
          comun++;
          if (x === votos[b][k]) iguales++;
        });
        assert.deepEqual([c.iguales[a][b], c.comun[a][b]], [iguales, comun], `${c.personas[a].nombre} / ${c.personas[b].nombre}`);
      }
    });
  }
});

test("mapas: todas las fotos dentro del dibujo y sin taparse", () => {
  for (const c of datos.camaras) {
    for (const m of Object.values(c.mapas)) {
      m.puntos.forEach(([x, y], a) => {
        assert.ok(x >= m.r && x <= m.ancho - m.r && y >= m.r && y <= m.alto - m.r);
        for (let b = 0; b < a; b++) assert.ok(Math.hypot(x - m.puntos[b][0], y - m.puntos[b][1]) >= 1.9 * m.r, `${c.personas[a].nombre} tapa a ${c.personas[b].nombre}`);
        for (const t of m.nombres) assert.ok(Math.hypot(x - t.x, y - t.y) >= m.r, "Una foto tapa el nombre de un grupo");
      });
      assert.equal(m.nombres.length, c.grupos.length);
      assert.equal(m.contornos.length, c.grupos.length);
    }
  }
});

test("nombre corto: primer nombre y primer apellido, con las partículas y los nombres compuestos usuales", () => {
  assert.equal(nombreCorto("Dionisio Oswaldo Amarilla Guirland", "AMARILLA GUIRLAND"), "Dionisio Amarilla");
  assert.equal(nombreCorto("María Rocío Abed de Zacarías", "ABED DE ZACARIAS"), "María Rocío Abed");
  assert.equal(nombreCorto("Miguel Angel del Puerto Silva", "DEL PUERTO SILVA"), "Miguel del Puerto");
  assert.equal(nombreCorto("Ana", ""), "Ana");
});

/** Votos emitidos de las personas de una cámara en sus votaciones con desacuerdo, leídos directo de los CSV. */
function votosDe(c) {
  const { votos, dias } = leerCsv();
  const camara = c.camara;
  const elegidas = [...votos].filter(([id, v]) => dias.get(id).camara === camara && conDesacuerdo([...v.values()])).sort(([a], [b]) => a - b);
  const emitido = (s) => (s && s !== "AUSENTE" && s !== "NO VOTA" ? s : undefined);
  return { votos: c.personas.map((p) => elegidas.map(([, v]) => emitido(v.get(p.id)))), dias: elegidas.map(([id]) => dias.get(id).fecha) };
}
let leidos;
function leerCsv() {
  if (leidos) return leidos;
  const filas = (archivo) => {
    const texto = readFileSync(resolve(process.cwd(), "..", "datos", "fuente", PERIODO, archivo), "utf-8").replace(/^\uFEFF/, "");
    const r = [[""]];
    let comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const x = texto[i];
      if (x === '"') {
        if (comillas && texto[i + 1] === '"') r.at(-1)[r.at(-1).length - 1] += texto[i++];
        else comillas = !comillas;
      } else if (x === "," && !comillas) r.at(-1).push("");
      else if (x === "\n" && !comillas) r.push([""]);
      else if (x !== "\r" || comillas) r.at(-1)[r.at(-1).length - 1] += x;
    }
    const [cabecera, ...resto] = r.filter((f) => f.length > 1);
    return resto.map((f) => Object.fromEntries(cabecera.map((k, i) => [k, f[i]])));
  };
  const dias = new Map(filas("votaciones.csv").map((v) => [Number(v.idVotacion), { camara: v["tramitacion.idSesion.camaraSesion"], fecha: v["tramitacion.idSesion._propio.fechaSesion"] }]));
  const votos = new Map();
  for (const v of filas("votos.csv")) {
    const id = Number(v.idVotacion);
    if (!votos.has(id)) votos.set(id, new Map());
    votos.get(id).set(Number(v.idLegislador), v.sentidoVotacion);
  }
  return (leidos = { votos, dias });
}
