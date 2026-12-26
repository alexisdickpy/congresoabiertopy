// Audios y videos de las sesiones (#196, #197, #236). La corre también la tarea semanal, antes de copiar los datos a main.
import assert from "node:assert/strict";
import test from "node:test";
import { textos } from "../../src/lib/contenido.js";
import { buscarSesiones, claveDeSesion, contiene, nombreDeProyecto, palabrasDe } from "../../src/lib/filtroVideos.js";
import { audios, audiosParaNavegador, videos, videosParaNavegador, votadoPorSesion } from "../../src/lib/grabaciones.js";
import { duracion } from "../../src/lib/tiempo.js";

test("la duración se lee como en un reproductor", () => {
  assert.deepEqual([5, 60, 727, 3750].map(duracion), ["0:05", "1:00", "12:07", "1:02:30"]);
});

test("cada audio llega al navegador con su dirección, su orador o su tema", () => {
  const a = audios();
  const n = audiosParaNavegador();
  const originales = new Map(a.sesiones.flatMap((s) => s.audios.map((x) => [x.url, { x, s }])));
  for (const s of n.sesiones)
    for (const x of s.audios) {
      const o = originales.get(x.u);
      assert.equal(o.s.id, s.id);
      if ("orador" in o.x) {
        assert.equal(x.d === undefined ? x.r : Number(n.diputados[x.d].id), o.x.idLegislador ?? o.x.orador, x.u);
        // Un audio dudoso no se le atribuye a nadie.
        if (x.x) assert.equal(x.d, undefined, x.u);
      } else assert.equal(x.t, o.x.asunto ?? "");
    }
  assert.equal(n.sesiones.reduce((c, s) => c + s.audios.length, 0), a.total);
  assert.ok(a.total > 2000 && originales.size === a.total && a.sesiones.length <= a.oficiales);
  assert.deepEqual(n.sesiones.map((s) => s.fecha), n.sesiones.map((s) => s.fecha).sort().reverse());
});

test("los videos cubren casi todas las sesiones de las dos cámaras, sin repetir los del Senado", () => {
  const { diputados, senado } = videos();
  assert.ok(diputados.sesiones.length / diputados.total > 0.8 && senado.sesiones.length / senado.total > 0.8);
  assert.equal(diputados.sesiones.length + diputados.sinVideo.length, diputados.total);
  const ids = senado.sesiones.flatMap((s) => s.videos);
  assert.equal(new Set(ids).size, ids.length);
  for (const camara of [diputados, senado])
    for (const s of camara.sesiones) assert.ok(textos.debate.audios.explorador.tipos[s.tipo], s.tipo);
});

test("cada enlace abre el video donde empieza la sesión, y desde los audios se llega al mismo", () => {
  const n = videosParaNavegador();
  for (const s of [...n.diputados, ...n.senado])
    for (const v of s.videos) assert.match(v.url, v.desde ? new RegExp(`^https://www\\.youtube\\.com/watch\\?v=[\\w-]{11}&t=${v.desde}s$`) : /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  const deAudios = audiosParaNavegador().sesiones.filter((s) => s.videos);
  assert.ok(deAudios.length > 100);
  for (const s of deAudios) assert.ok(n.diputados.some((v) => v.fecha === s.fecha && v.videos.some((x) => x.url === s.videos[0])), s.id);
});

test("lo votado se agrupa por sesión y proyecto, sin mezclar cámaras ni sesiones del mismo día", () => {
  const voto = (idVotacion, idProyecto, numeroSesion, camaraSesion, idSesion = 1) => ({
    idVotacion, appURL: `https://silpy/${idVotacion}`, proyecto: { idProyecto, acapite: `P${idProyecto}` },
    tramitacion: { resultadoTramite: "APROBADO", idSesion: { idSesion, camaraSesion, numeroSesion, tipoSesion: "ORDINARIA", _propio: { fechaSesion: "2026-01-02" } } },
  });
  const S = "CAMARA DE SENADORES", D = "CAMARA DE DIPUTADOS";
  const lista = [voto(3, 1, "7", S), voto(1, 1, "7", S), voto(2, 2, "7", S), voto(4, 9, "7", D, 2), voto(5, 9, "8", D, 3)];
  const senado = votadoPorSesion(lista, new Set([1]), "senado");
  assert.deepEqual(senado.sesiones.get("7").map((p) => [p.titulo, p.votos.map((v) => v.url)]), [["P1", ["/votacion/1/", "https://silpy/3"]], ["P2", ["https://silpy/2"]]]);
  const diputados = votadoPorSesion(lista, new Set(), "diputados");
  assert.deepEqual([[...diputados.sesiones.keys()], [...diputados.repetidas]], [["2026-01-02 ORDINARIA"], ["2026-01-02 ORDINARIA"]]);
});

test("se encuentra una sesión por fecha, mes, tipo o número, sin tildes ni mayúsculas", () => {
  const clave = claveDeSesion({ tipo: "ORDINARIA", numero: 211, fecha: "2026-12-06" });
  for (const si of ["211", "06/12/2026", "6-12-2026", "6 de Diciembre", "dic 2026", "ordinaria", ""]) assert.ok(contiene(clave, palabrasDe(si)), si);
  for (const no of ["11", "extraordinaria", "diciembre 2025", "12/06/2026", "inaria"]) assert.ok(!contiene(clave, palabrasDe(no)), no);
  assert.equal(nombreDeProyecto("Mensaje N.° 336, remite el Proyecto de Ley “QUE APRUEBA EL CONTRATO DE PRÉSTAMO”, de fecha 1"), "QUE APRUEBA EL CONTRATO DE PRÉSTAMO");
});

test("los ejemplos del buscador encuentran sesiones en las dos cámaras", () => {
  const n = videosParaNavegador();
  const ejemplos = [...textos.debate.videos.explorador.ayuda.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
  assert.ok(ejemplos.length > 1);
  for (const texto of ejemplos.slice(0, 2)) for (const c of ["diputados", "senado"]) assert.ok(buscarSesiones(n[c], { texto }).length > 0, `${texto} ${c}`);
  assert.deepEqual([...new Set(buscarSesiones(n.senado, { texto: "16/12/2026" }).map((x) => x.sesion.fecha))], ["2026-12-16"]);
  for (const x of buscarSesiones(n.senado, { anio: "2024" })) assert.ok(x.sesion.fecha.startsWith("2024"));
});
