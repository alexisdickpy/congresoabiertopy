// Pruebas de los temas en que se concentra cada partido (lib/proyectosPorPartido.js, #178) con los datos reales de datos/.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { afiliaciones, fuente, partidosConocidos } from "../../src/lib/datos.js";
import { perfilesDePartidos } from "../../src/lib/perfilPartidos.js";
import { TEMAS_PRINCIPALES, proyectosPorPartido } from "../../src/lib/proyectosPorPartido.js";
import { proyectosDeLey } from "../../src/lib/proyectos.js";
import { proyectosPorTema } from "../../src/lib/resumenTemas.js";

const PERIODO = "2023-2028";

/** Recuento propio, sin las funciones del sitio: "cámara|partido|tema" → { idProyecto: [legisladores] }. */
function recuento() {
  const { proyectos } = JSON.parse(readFileSync(new URL("../../../datos/propios/clasificacion-temas.json", import.meta.url), "utf-8"));
  const temas = Object.fromEntries(proyectos.filter((p) => p.periodoLegislativo === PERIODO).map((p) => [p.idProyecto, p.temas.map((t) => t.tema)]));
  const cambios = Object.fromEntries(afiliaciones().map((a) => [`${a.idLegislador}|${a.partidoOficial}`, a.partidoActual]));
  const legisladores = Object.fromEntries(fuente(PERIODO, "legisladores.json").map((l) => [l.idLegislador, l]));
  const unificado = Object.fromEntries(partidosConocidos().map((p) => [p.partidoPolitico, p.partidoUnificado]));
  const grupos = {};
  for (const e of fuente(PERIODO, "expedientes.json").filter((x) => x.tipoProyecto === "PROYECTO DE LEY")) {
    const l = legisladores[e.idLegislador];
    for (const t of ["todos", ...temas[e.idProyecto]]) ((grupos[`${l.camaraParlamentario}|${unificado[cambios[`${l.idLegislador}|${l.partidoPolitico}`] ?? l.partidoPolitico]}|${t}`] ??= {})[e.idProyecto] ??= []).push(e.idLegislador);
  }
  return grupos;
}

test("cada celda coincide con el recuento desde los expedientes, y no falta ni sobra ninguna", () => {
  const grupos = recuento();
  let celdas = 0;
  for (const c of proyectosPorPartido(PERIODO).camaras) {
    for (const t of [{ id: "todos", celdas: c.partidos }, ...c.temas]) {
      t.celdas.forEach((x, n) => {
        const clave = `${c.camara}|${c.partidos[n].id}|${t.id}`;
        const grupo = grupos[clave];
        if (!grupo) return assert.equal(x, null, clave);
        celdas++;
        const firmas = Object.values(grupo).map((f) => [...new Set(f)]);
        const solos = firmas.filter((f) => f.length === 1).map(([id]) => id);
        const deUna = Math.max(0, ...solos.map((id) => solos.filter((y) => y === id).length));
        assert.deepEqual([x.proyectos, x.firmantes, x.deUnaPersona], [firmas.length, new Set(firmas.flat()).size, deUna], clave);
        assert.equal(x.concentrada, deUna / firmas.length > 0.5, clave);
      });
    }
  }
  assert.equal(celdas, Object.keys(grupos).length);
});

test("orden: partidos por legisladores en ejercicio y temas por proyectos, con el de reserva al final", () => {
  const { camaras } = proyectosPorPartido(PERIODO);
  const perfiles = new Map(perfilesDePartidos(PERIODO).map((p) => [p.id, p]));
  camaras.forEach((c, n) => {
    const bancas = c.partidos.map((p) => perfiles.get(p.id).camaras[n].legisladores);
    assert.deepEqual(bancas, [...bancas].sort((a, b) => b - a), c.camara);
    const totales = c.temas.filter((t) => !t.reserva).map((t) => t.total);
    assert.deepEqual(totales, [...totales].sort((a, b) => b - a), c.camara);
    assert.ok(c.temas.findIndex((t) => t.reserva) % c.temas.length === c.temas.length - 1 || !c.temas.some((t) => t.reserva));
    for (const t of c.temas) for (const x of t.celdas) assert.ok((x?.proyectos ?? 0) <= t.total);
  });
});

test("porcentajes sobre los proyectos del partido; los principales son los más altos, sin el de reserva", () => {
  const { camaras, maximo } = proyectosPorPartido(PERIODO);
  for (const c of camaras) {
    for (const t of c.temas) {
      assert.equal(t.parte, t.total / c.total);
      t.celdas.forEach((x, n) => x && assert.equal(x.parte, x.proyectos / c.partidos[n].proyectos, `${c.camara} ${t.id}`));
    }
    c.partidos.forEach((p, n) => {
      const partes = c.temas.filter((t) => !t.reserva).map((t) => t.celdas[n]?.parte ?? 0).sort((a, b) => b - a);
      assert.deepEqual(p.principales.map((t) => t.parte), partes.slice(0, TEMAS_PRINCIPALES), `${c.camara} ${p.id}`);
      for (const t of p.principales) {
        assert.equal(t.habitual, c.temas.find((x) => x.id === t.id).parte);
        assert.ok(t.parte <= maximo && t.habitual <= maximo && maximo <= 1);
      }
    });
  }
});

test("proyectos por tema: los mismos de la lista de proyectos", () => {
  const lista = proyectosDeLey(PERIODO);
  const temas = proyectosPorTema(PERIODO);
  for (const t of temas) assert.equal(t.cantidad, lista.filter((p) => p.temas.temas.some((x) => x.id === t.id)).length, t.id);
  assert.equal(new Set(temas.map((t) => t.id)).size, new Set(lista.flatMap((p) => p.temas.filtro)).size);
});
