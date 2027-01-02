// Videos de las sesiones del Senado (#197).
import assert from "node:assert/strict";
import test from "node:test";
import { fuente, periodos } from "../../src/lib/datos.js";
import { normalizar } from "../../src/lib/texto.js";
import textos from "../../src/laboratorio/textos.json" with { type: "json" };
import { claveDeSesion, contiene, palabrasDe } from "../../src/laboratorio/filtroVideos.js";
import { nombreDeProyecto, videos, votadoPorSesion } from "../../src/laboratorio/videos.js";

const voto = (idVotacion, idProyecto, numeroSesion, camaraSesion = "CAMARA DE SENADORES") => ({
  idVotacion, appURL: `https://silpy/${idVotacion}`, proyecto: { idProyecto, acapite: `P${idProyecto}` },
  tramitacion: { resultadoTramite: "APROBADO", idSesion: { camaraSesion, numeroSesion } },
});

test("lo votado se agrupa por sesión y proyecto, sin mezclar las cámaras", () => {
  const r = votadoPorSesion([voto(3, 1, "7"), voto(1, 1, "7"), voto(2, 2, "7"), voto(4, 9, "7", "CAMARA DE DIPUTADOS")], new Set([1]));
  assert.deepEqual([...r.keys()], [7]);
  assert.deepEqual(r.get(7).map((p) => [p.titulo, p.votos.map((v) => v.url)]), [["P1", ["/votacion/1/", "https://silpy/3"]], ["P2", ["https://silpy/2"]]]);
});

test("cada sesión muestra todas sus votaciones, de su misma fecha y tipo", () => {
  const todas = fuente(periodos().find((p) => p.vigente).id, "votaciones.json");
  for (const s of videos().sesiones) {
    const suyas = todas.filter((v) => v.tramitacion.idSesion?.camaraSesion === "CAMARA DE SENADORES" && Number(v.tramitacion.idSesion.numeroSesion) === s.numero);
    assert.equal(s.votado.reduce((n, p) => n + p.votos.length, 0), suyas.length, s.numero);
    for (const v of suyas) assert.deepEqual([v.tramitacion.idSesion._propio.fechaSesion, v.tramitacion.idSesion.tipoSesion], [s.fecha, s.tipo]);
  }
});

test("todo motivo y tipo de sesión tiene su texto", () => {
  const { datos, sesiones } = videos();
  for (const v of datos.sinUnir) assert.ok(textos.videos.sinUnir[v.motivo], v.motivo);
  for (const s of sesiones) assert.ok(textos.videos.tipos[s.tipo], s.tipo);
});

test("el nombre del proyecto es lo que va entre comillas, si lo hay", () => {
  assert.equal(nombreDeProyecto("Mensaje N.° 336, remite el Proyecto de Ley “QUE APRUEBA EL CONTRATO DE PRÉSTAMO”, de fecha 1"), "QUE APRUEBA EL CONTRATO DE PRÉSTAMO");
  assert.equal(nombreDeProyecto("Mensaje N.° 451, solicita el acuerdo"), "Mensaje N.° 451, solicita el acuerdo");
});

test("se encuentra una sesión por fecha, mes, tipo o número, sin tildes ni mayúsculas", () => {
  const clave = claveDeSesion({ tipo: "ORDINARIA", numero: 211, fecha: "2026-12-06" });
  for (const si of ["211", "06/12/2026", "6-12-2026", "6 de Diciembre", "dic 2026", "ordinaria", ""]) assert.ok(contiene(clave, palabrasDe(si)), si);
  for (const no of ["11", "extraordinaria", "diciembre 2025", "12/06/2026", "inaria"]) assert.ok(!contiene(clave, palabrasDe(no)), no);
});

test("los ejemplos del buscador encuentran sesiones, y una fecha exacta solo las de ese día", () => {
  const { sesiones } = videos();
  const buscar = (texto) => sesiones.filter((s) => [claveDeSesion(s), ...s.votado.map((p) => `${claveDeSesion(s)} ${normalizar(p.completo)}`)].some((c) => contiene(c, palabrasDe(texto))));
  const ejemplos = [...textos.videos.buscador.ayuda.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
  assert.ok(ejemplos.length > 1);
  for (const e of ejemplos) assert.ok(buscar(e).length > 0, e);
  assert.deepEqual([...new Set(buscar("16/12/2026").map((s) => s.fecha))], ["2026-12-16"]);
});
