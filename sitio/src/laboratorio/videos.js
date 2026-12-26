// Videos de las sesiones del Senado (#197), con lo que se votó en cada una. Sin HTML. Lee
// laboratorio/datos/videos-senado.json, que genera laboratorio/videos.py, y las votaciones nominales de datos/.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import textos from "./textos.json" with { type: "json" };
import { fuente, periodos } from "../lib/datos.js";
import * as rutas from "../lib/rutas.js";
import { legible } from "../lib/texto.js";
import { votacionesDelPeriodo } from "../lib/votaciones.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "videos-senado.json");
const SENADO = "CAMARA DE SENADORES";

/**
 * Nombre del proyecto: lo que el título oficial pone entre comillas ("QUE APRUEBA…"), que suele venir después del
 * trámite ("Mensaje del Poder Ejecutivo N.° 336…"). Sin esas comillas, el título entero.
 */
export const nombreDeProyecto = (acapite) => /[“"]\s*(QUE\s[^”"]{15,})/i.exec(acapite)?.[1].trim() ?? acapite;

/** Proyectos votados en cada sesión: Map(número → [{ titulo, completo (el título oficial entero), votos: [{ resultado, url }] }]). */
export function votadoPorSesion(votaciones, conPagina) {
  const sesiones = new Map();
  for (const v of [...votaciones].sort((a, b) => a.idVotacion - b.idVotacion)) {
    const s = v.tramitacion?.idSesion;
    if (s?.camaraSesion !== SENADO) continue;
    const numero = Number(s.numeroSesion);
    if (!sesiones.has(numero)) sesiones.set(numero, new Map());
    const proyectos = sesiones.get(numero);
    const id = v.proyecto.idProyecto;
    if (!proyectos.has(id)) proyectos.set(id, { titulo: nombreDeProyecto(v.proyecto.acapite), completo: v.proyecto.acapite, votos: [] });
    proyectos.get(id).votos.push({
      resultado: legible(v.tramitacion.resultadoTramite) || textos.videos.verVotacion,
      url: conPagina.has(v.idVotacion) ? rutas.votacion(v.idVotacion) : (v.appURL ?? rutas.votacionSilpy(v.idVotacion)),
    });
  }
  return new Map([...sesiones].map(([n, p]) => [n, [...p.values()]]));
}

let guardado;

/** { datos, sesiones (de la más reciente a la más antigua, con `votado`), anios } */
export function videos() {
  if (guardado) return guardado;
  const datos = JSON.parse(readFileSync(RUTA, "utf-8"));
  const periodo = periodos().find((p) => p.vigente).id;
  const conPagina = new Set(votacionesDelPeriodo(periodo).votaciones.map((v) => v.id));
  const votado = votadoPorSesion(fuente(periodo, "votaciones.json"), conPagina);
  const sesiones = [...datos.sesiones].reverse().map((s) => ({ ...s, votado: votado.get(s.numero) ?? [] }));
  const anios = [...new Set(sesiones.map((s) => s.fecha.slice(0, 4)))].map((anio) => ({ anio, sesiones: sesiones.filter((s) => s.fecha.startsWith(anio)) }));
  guardado = { datos, sesiones, anios };
  return guardado;
}
