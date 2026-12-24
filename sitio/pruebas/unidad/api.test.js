// Pruebas de la API pública (#205) con los datos reales de datos/.
import assert from "node:assert/strict";
import { test } from "node:test";

import { archivosDeLaApi, conjuntos, INDICE } from "../../src/lib/api.js";
import { CONJUNTOS } from "../../src/lib/apiConjuntos.js";
import { estado, fuente } from "../../src/lib/datos.js";
import * as rutas from "../../src/lib/rutas.js";
import { textos } from "../textos.js";

const PERIODO = "2023-2028";
/** Peso máximo de un archivo: quien la use con poco tiempo de cálculo no debe leer varios MB. */
const MAXIMO_LISTADO = 1.5 * 1024 * 1024;
const MAXIMO_REGISTRO = 512 * 1024;

const archivos = new Map(archivosDeLaApi().map((a) => [a.ruta, a.contenido()]));
const leer = (ruta) => {
  assert.ok(archivos.has(ruta), `Falta ${ruta}`);
  return JSON.parse(archivos.get(ruta));
};
const datos = (ruta) => leer(ruta).datos;
/** Los campos oficiales de un registro, sin lo que agrega este proyecto ni las listas sumadas. */
const sin = (objeto, ...campos) => Object.fromEntries(Object.entries(objeto).filter(([k]) => ![...campos, "_propio"].includes(k)));

test("cada archivo lleva cita, licencia, período y fecha de actualización", () => {
  for (const [ruta, contenido] of archivos) {
    const { meta, datos: d } = JSON.parse(contenido);
    assert.ok(d, ruta);
    assert.equal(meta.api, "v1", ruta);
    assert.deepEqual(meta.periodos, [PERIODO], ruta);
    assert.equal(meta.actualizado, estado().ultimaComprobacion, ruta);
    assert.ok(meta.licencia.nombre && meta.licencia.url && meta.fuente.url, ruta);
    if (meta.conjunto === "sesiones-diputados") {
      assert.equal(meta.cita, textos.api.fuentes.sesionDigitalCita);
      assert.ok(!meta.licencia.nombre.includes("CC BY"), "La fuente de las sesiones no indica licencia");
    } else {
      assert.equal(meta.cita, textos.general.sitio.cita, ruta);
      assert.equal(meta.licencia.nombre, estado().fuente.licencia, ruta);
    }
  }
});

test("sin rutas repetidas y con archivos livianos", () => {
  assert.equal(archivos.size, archivosDeLaApi().length);
  for (const [ruta, contenido] of archivos) {
    assert.match(ruta, /^[a-z0-9/-]+\.json$/, ruta);
    const maximo = ruta.split("/").length === 1 || ruta.startsWith("busqueda/") ? MAXIMO_LISTADO : MAXIMO_REGISTRO;
    assert.ok(Buffer.byteLength(contenido) <= maximo, `${ruta} pesa ${Buffer.byteLength(contenido)} bytes`);
  }
});

test("el índice nombra todos los archivos y sus ejemplos existen", () => {
  const indice = datos(INDICE);
  assert.deepEqual(indice.conjuntos.map((c) => c.id), CONJUNTOS.map((c) => c.id));
  const direcciones = indice.conjuntos.flatMap((c) => c.archivos);
  // El índice mismo no se cuenta.
  assert.equal(direcciones.reduce((n, a) => n + a.cantidad, 0), archivos.size - 1);
  for (const a of direcciones) assert.ok(archivos.has(a.ejemplo.replace(rutas.carpetaApi(), "")), a.ejemplo);
});

test("cada dirección que aparece en un archivo existe", () => {
  const vistas = new Set();
  const recorrer = (valor) => {
    if (typeof valor === "string") {
      if (valor.startsWith(rutas.carpetaApi()) && !valor.includes("{")) vistas.add(valor.slice(rutas.carpetaApi().length));
    } else if (valor && typeof valor === "object") Object.values(valor).forEach(recorrer);
  };
  for (const contenido of archivos.values()) recorrer(JSON.parse(contenido).datos);
  assert.ok(vistas.size > 3000);
  for (const ruta of vistas) assert.ok(archivos.has(ruta), ruta);
});

test("los textos de contenido/api.json corresponden a los conjuntos", () => {
  assert.deepEqual(textos.api.conjuntos.map((c) => c.id), CONJUNTOS.map((c) => c.id));
  for (const c of CONJUNTOS) {
    assert.equal(textos.api.conjuntos.find((t) => t.id === c.id).archivos.length, c.archivos.length, c.id);
    for (const a of c.avisos) assert.ok(textos.api.avisos[a], a);
  }
});

test("votaciones: valores oficiales sin cambios y todos sus votos", () => {
  const oficiales = fuente(PERIODO, "votaciones.json");
  const votos = Map.groupBy(fuente(PERIODO, "votos.csv"), (v) => v.idVotacion);
  const lista = new Map(datos("votaciones.json").map((v) => [v.idVotacion, v]));
  assert.equal(lista.size, oficiales.length);
  for (const v of oficiales) {
    const x = datos(`votaciones/${v.idVotacion}.json`);
    assert.deepEqual(sin(x, "votos"), sin(v), String(v.idVotacion));
    for (const [k, valor] of Object.entries(v._propio)) assert.deepEqual(x._propio[k], valor);
    assert.deepEqual(
      x.votos.map((y) => [String(y.idLegislador), y.sentidoVotacion]),
      votos.get(String(v.idVotacion)).map((y) => [y.idLegislador, y.sentidoVotacion]),
    );
    const l = lista.get(v.idVotacion);
    for (const c of ["totalSI", "totalNO", "totalAbstencion", "totalNoVota", "totalAusente"]) assert.equal(l[c], v[c]);
    assert.equal(l.camaraTramite, v.tramitacion.camaraTramite);
  }
});

test("leyes: cada registro oficial está completo en la ficha de su número", () => {
  const oficiales = fuente(PERIODO, "leyes.json");
  const autores = Map.groupBy(fuente(PERIODO, "autores.json"), (a) => a.idProyecto);
  assert.equal(datos("leyes.json").length, new Set(oficiales.map((l) => l._propio.numeroLey)).size);
  for (const l of oficiales) {
    const r = datos(`leyes/${l._propio.numeroLey}.json`).registros.find((x) => x.idLey === l.idLey);
    assert.deepEqual(sin(r, "autores", "tramitaciones", "votaciones"), sin(l), String(l.idLey));
    assert.equal(r.votaciones.length, l._propio.idVotaciones.length);
    assert.equal(r.autores.length, (autores.get(l.proyecto.idProyecto) ?? []).length);
  }
});

test("proyectos: todos los del listado oficial, con su título, su estado y su expediente", () => {
  const lista = datos("proyectos.json");
  const ids = new Set(lista.map((p) => p.idProyecto));
  assert.equal(ids.size, lista.length);
  for (const p of fuente(PERIODO, "proyectos.json")) {
    assert.ok(ids.has(p.idProyecto), String(p.idProyecto));
    const x = datos(`proyectos/${p.idProyecto}.json`);
    for (const c of ["acapite", "estadoProyecto", "expedienteCamara", "fechaIngresoExpediente", "iniciativa", "origenProyecto", "tipoProyecto", "appURL"]) {
      if (p[c]) assert.equal(x[c], p[c], `${p.idProyecto} ${c}`);
    }
  }
});

test("legisladores: registro oficial, votos y ausencias en votaciones nominales", () => {
  const votos = Map.groupBy(fuente(PERIODO, "votos.csv"), (v) => Number(v.idLegislador));
  const oficiales = fuente(PERIODO, "legisladores.json");
  const lista = datos("legisladores.json");
  assert.equal(lista.length, oficiales.length);
  for (const l of oficiales) {
    const { slug } = l._propio;
    const x = datos(`legisladores/${slug}.json`).periodos.find((p) => p.idLegislador === l.idLegislador);
    assert.deepEqual(sin(x, "comisiones"), sin(l), slug);
    const suyos = votos.get(l.idLegislador) ?? [];
    const enApi = datos(`legisladores/${slug}/votos.json`).periodos.find((p) => p.idLegislador === l.idLegislador).votos;
    assert.equal(enApi.length, suyos.length, slug);
    const ausente = suyos.filter((v) => v.sentidoVotacion === "AUSENTE").length;
    if (suyos.length) assert.deepEqual([x._propio.votacionesNominales.ausente, x._propio.votacionesNominales.votacionesEnSuLista], [ausente, suyos.length], slug);
  }
  // El correo y el teléfono que publica el Congreso están en cada ficha, no en la lista.
  assert.ok(!archivos.get("legisladores.json").includes("emailParlamentario"));
});

test("un cambio de partido conocido no reemplaza el valor oficial", () => {
  const conCambio = datos("legisladores.json").filter((l) => l._propio.partidoActual !== l.partidoPolitico);
  for (const l of conCambio) {
    const x = datos(`legisladores/${l._propio.slug}.json`).periodos[0];
    assert.equal(x.partidoPolitico, fuente(PERIODO, "legisladores.json").find((o) => o.idLegislador === l.idLegislador).partidoPolitico);
    assert.ok(x._propio.cambioDePartido.fuentes.length, l._propio.slug);
  }
});

test("sesiones de Diputados: todas y sin cambios", () => {
  assert.deepEqual(datos("sesiones-diputados.json").sesiones, fuente(PERIODO, "sesiones-diputados.json"));
});

test("estadísticas: Senadores y Diputados por separado", () => {
  const e = datos("estadisticas.json")._propio;
  const oficiales = fuente(PERIODO, "leyes.json");
  assert.equal(e.leyesSancionadas.total, new Set(oficiales.map((l) => l._propio.numeroLey)).size);
  for (const lista of [e.composicion, e.decisionesSinVotacionNominal, e.proyectosDeLey.presentadosPorLegisladores, ...e.votacionesNominalesSobreProyectosDeLey.map((a) => a.porCamara)]) {
    assert.ok(lista.length && lista.every((x) => /^CAMARA DE (SENADORES|DIPUTADOS)$/.test(x.camara)));
  }
});

test("índices de búsqueda: un registro por cada elemento, con palabras sin acentos", () => {
  for (const [indice, lista] of [["leyes", "leyes.json"], ["proyectos", "proyectos.json"], ["legisladores", "legisladores.json"]]) {
    const { entradas } = datos(`busqueda/${indice}.json`)._propio;
    assert.equal(entradas.length, datos(lista).length);
    for (const e of entradas) {
      assert.ok(archivos.has(`${indice}/${e.id}.json`), String(e.id));
      assert.match(e.palabras, /^[a-z0-9ñ ]+$/);
    }
  }
  assert.ok(conjuntos().length);
});
