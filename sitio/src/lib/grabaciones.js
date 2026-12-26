// Audios y videos oficiales de las sesiones (#196, #197, #236), para la parte de abajo de /debate/. Sin HTML. Lee
// datos/propios/{audios-diputados,videos-diputados,videos-senado}.json, que renuevan cada semana las tareas de la rama
// laboratorio. No se copia ningún audio ni video: se enlazan los del sitio de la Cámara y los de YouTube.
import { fichas } from "./asistencia.js";
import { fuente, leerJson, periodos } from "./datos.js";
import { masVotaciones } from "./masVotaciones.js";
import { nombreCorto } from "./parecidos.js";
import * as rutas from "./rutas.js";
import { legible } from "./texto.js";
import { votacionesDelPeriodo } from "./votaciones.js";

const PERIODO = periodos().find((p) => p.vigente).id;
export const CAMARAS = { diputados: "CAMARA DE DIPUTADOS", senado: "CAMARA DE SENADORES" };
/** Minutos de una sesión breve, para explicar cuáles no tienen video. */
export const SESION_BREVE = 15;
/** Trámite que abre la sesión: se muestra aparte de los temas. */
const TRAMITE = /^(inicio de la sesi[oó]n|asuntos entrados)/i;

/** Clave de una sesión: en el Senado, su número; en Diputados, fecha y tipo, porque Sesión Digital no da el número. */
const claveDe = { senado: (s) => String(Number(s.numero)), diputados: (s) => `${s.fecha} ${s.tipo}` };

/**
 * Lo votado en cada sesión de una cámara: Map(clave → [{ titulo (el oficial entero), votos: [{ resultado, url }] }]).
 * Si hubo dos sesiones del mismo tipo el mismo día, la clave de Diputados no alcanza: van todas en `repetidas`.
 */
export function votadoPorSesion(votaciones, conPagina, camara) {
  const sesiones = new Map();
  const ids = new Map();
  for (const v of [...votaciones].sort((a, b) => a.idVotacion - b.idVotacion)) {
    const s = v.tramitacion?.idSesion;
    if (s?.camaraSesion !== CAMARAS[camara]) continue;
    const clave = claveDe[camara]({ numero: s.numeroSesion, fecha: s._propio?.fechaSesion, tipo: s.tipoSesion });
    if (!sesiones.has(clave)) sesiones.set(clave, new Map()), ids.set(clave, new Set());
    ids.get(clave).add(s.idSesion);
    const proyectos = sesiones.get(clave);
    const id = v.proyecto.idProyecto;
    if (!proyectos.has(id)) proyectos.set(id, { titulo: v.proyecto.acapite, votos: [] });
    proyectos.get(id).votos.push({
      resultado: legible(v.tramitacion.resultadoTramite) || null,
      url: conPagina.has(v.idVotacion) ? rutas.votacion(v.idVotacion) : (v.appURL ?? rutas.votacionSilpy(v.idVotacion)),
    });
  }
  return { sesiones: new Map([...sesiones].map(([k, p]) => [k, [...p.values()]])), repetidas: new Set([...ids].filter(([, x]) => x.size > 1).map(([k]) => k)) };
}

/** Proyectos votados que publica solo la Cámara de Diputados (#195), por código de sesión: Map(sesión → como en votadoPorSesion). */
function soloDeLaCamara() {
  const sesiones = new Map();
  for (const v of masVotaciones().votaciones) {
    if (v.tipo !== "proyecto") continue;
    if (!sesiones.has(v.sesion)) sesiones.set(v.sesion, new Map());
    const proyectos = sesiones.get(v.sesion);
    if (!proyectos.has(v.asunto)) proyectos.set(v.asunto, { titulo: v.asunto, votos: [] });
    proyectos.get(v.asunto).votos.push({ resultado: v.resultado || null, url: rutas.masVotaciones(v.id) });
  }
  return new Map([...sesiones].map(([k, p]) => [k, [...p.values()]]));
}

const enMinutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

let guardadoVideos;

/**
 * { diputados, senado }, cada uno con { datos, total (sesiones del período), sesiones (con video, de la más nueva a la más
 * vieja, con `votado`, y `dudoso` si hay votaciones oficiales que pueden ser de otra sesión de ese día), sinVideo }.
 */
export function videos() {
  if (guardadoVideos) return guardadoVideos;
  const conPagina = new Set(votacionesDelPeriodo(PERIODO).votaciones.map((v) => v.id));
  const votaciones = fuente(PERIODO, "votaciones.json");
  const deLaCamara = soloDeLaCamara();
  guardadoVideos = {};
  for (const camara of ["diputados", "senado"]) {
    const datos = leerJson(`propios/videos-${camara}.json`);
    const votado = votadoPorSesion(votaciones, conPagina, camara);
    const cuantas = new Map();
    for (const s of datos.sesiones) cuantas.set(claveDe[camara](s), (cuantas.get(claveDe[camara](s)) ?? 0) + 1);
    const sesiones = [...datos.sesiones].reverse().filter((s) => s.videos.length).map((s) => {
      const clave = claveDe[camara](s);
      const suyo = votado.sesiones.get(clave) ?? [];
      const dudoso = suyo.length > 0 && (cuantas.get(clave) > 1 || votado.repetidas.has(clave));
      return { ...s, camara, votado: [...(dudoso ? [] : suyo), ...((s.id && deLaCamara.get(s.id)) || [])], dudoso };
    });
    guardadoVideos[camara] = {
      datos,
      sesiones,
      total: camara === "senado" ? datos.ultima : datos.sesiones.length,
      sinVideo: camara === "senado" ? [] : datos.sesiones.filter((s) => !s.videos.length).map((s) => ({ ...s, minutos: s.inicio && s.fin ? enMinutos(s.fin) - enMinutos(s.inicio) : null })),
    };
  }
  return guardadoVideos;
}

/** Los videos de una sesión como enlaces: [{ url, desde }], con `desde` en segundos si la sesión empieza más adelante. */
export const enlacesDeVideo = (s) => s.videos.map((v) => (typeof v === "string" ? { url: rutas.youtube(v) } : { url: rutas.youtube(v.id, v.desde), desde: v.desde ?? undefined }));

/** Sesiones con video para el navegador, de las dos cámaras. */
export function videosParaNavegador() {
  const conAudio = new Set(audios().sesiones.map((s) => s.id));
  return Object.fromEntries(Object.entries(videos()).map(([camara, { sesiones }]) => [
    camara,
    sesiones.map((s) => ({
      fecha: s.fecha,
      tipo: s.tipo,
      numero: s.numero,
      inicio: s.inicio ?? undefined,
      fin: s.fin ?? undefined,
      oficial: s.url ?? undefined,
      tipoDelTitulo: s.tipoDelTitulo,
      audios: conAudio.has(s.id) ? rutas.debateAudios(s.id) : undefined,
      videos: enlacesDeVideo(s),
      votado: s.votado,
      dudoso: s.dudoso || undefined,
    })),
  ]));
}

let guardadoAudios;

export function audios() {
  if (guardadoAudios) return guardadoAudios;
  const datos = leerJson("propios/audios-diputados.json");
  // Un enlace que no responde no se ofrece.
  const sesiones = datos.sesiones.map((s) => ({ ...s, audios: s.audios.filter((a) => a.bytes) })).filter((s) => s.audios.length);
  const todos = sesiones.flatMap((s) => s.audios);
  const apellidos = new Map(fuente(PERIODO, "legisladores.json").map((l) => [l.idLegislador, l.apellidos]));
  const diputados = fichas(new Set(todos.map((a) => a.idLegislador).filter(Boolean)))
    .map(({ id, nombre, sigla, clase, url, foto }) => ({ id: String(id), nombre, corto: nombreCorto(nombre, apellidos.get(id)), sigla, clase, url, foto })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  guardadoAudios = { datos, sesiones, diputados, total: todos.length, oficiales: fuente(PERIODO, "sesiones-diputados.json").length, sinDiario: sesiones.filter((s) => !s.diario).length };
  return guardadoAudios;
}

/** Sesiones de la más reciente a la más antigua. Cada audio: u (dirección), s (segundos), h (hora) y, según el caso, el
 * orador (d: posición en `diputados`, o r: nombre sin unir) o el tema (t, con e, p y f: expediente, proyecto y resultado). */
export function audiosParaNavegador() {
  const { sesiones, diputados } = audios();
  const lugar = new Map(diputados.map((d, i) => [d.id, i]));
  const deVideo = new Map(videos().diputados.sesiones.filter((s) => s.id).map((s) => [s.id, enlacesDeVideo(s).map((v) => v.url)]));
  return {
    diputados,
    sesiones: [...sesiones].reverse().map((s) => ({
      id: s.id,
      fecha: s.fecha,
      tipo: s.tipo,
      url: s.url,
      diario: s.diario ?? undefined,
      videos: deVideo.get(s.id),
      audios: s.audios.map((a) => ({
        u: a.url,
        s: a.segundos ?? undefined,
        h: a.hora ?? undefined,
        ...("orador" in a
          ? { d: a.idLegislador ? lugar.get(String(a.idLegislador)) : undefined, r: a.idLegislador ? undefined : a.orador, x: a.dudoso || undefined }
          : { t: a.asunto ?? "", e: a.expediente ?? undefined, p: a.proyecto ?? undefined, f: a.resultado ?? undefined, i: TRAMITE.test(a.asunto ?? "") || undefined }),
      })),
    })),
  };
}
