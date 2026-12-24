// Videos de las sesiones del Senado (#197).
import assert from "node:assert/strict";
import test from "node:test";
import { fuente, periodos } from "../../src/lib/datos.js";
import textos from "../../src/laboratorio/textos.json" with { type: "json" };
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
