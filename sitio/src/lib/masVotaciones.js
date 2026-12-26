// Votaciones que publica la Cámara de Diputados y no están en los datos abiertos del Congreso (#195). Sin HTML. Lee
// datos/propios/votaciones-diputados.json, que arma cada semana .github/workflows/laboratorio-diputados.yml.
//
// Criterios (docs/metodologia.md):
// - Son otra fuente: no entran en rankings, porcentajes ni gráficos del resto del sitio.
// - Fuera las que ya están en el sitio, de la API o de SILpy, y los controles de quórum.
// - La planilla nombra a quienes votaron. Los demás no se cuentan ni se llaman ausentes.
import { fichas } from "./asistencia.js";
import { leyes } from "./catalogo.js";
import { fuente, leerJson, periodos } from "./datos.js";
import { normalizar } from "./texto.js";
import * as rutas from "./rutas.js";

const PERIODO = periodos().find((p) => p.vigente).id;
export const TIPOS = ["proyecto", "mocion"];
export const VOTOS = ["SI", "BLANCO", "NO"];
const OFICIAL = { SI: "SI", NO: "NO", "ABSTENCIÓN/BLANCO": "BLANCO" };
/** Votos distintos que se admiten para decir que dos votaciones sobre lo mismo son la misma. */
const DISTINTOS = 0.25;

const iso = (fecha) => fecha.split("/").reverse().join("-");

/** Votaciones de Diputados que ya muestra el sitio: { id, fecha, idProyecto, expediente, votos: Map id → voto }. */
function yaPublicadas() {
  const votos = new Map();
  for (const v of fuente(PERIODO, "votos.csv")) {
    if (!OFICIAL[v.sentidoVotacion]) continue;
    if (!votos.has(v.idVotacion)) votos.set(v.idVotacion, new Map());
    votos.get(v.idVotacion).set(String(v.idLegislador), OFICIAL[v.sentidoVotacion]);
  }
  const deSilpy = (v) => new Map(v.votaciones.filter((x) => OFICIAL[x.sentidoVotacion]).map((x) => [String(x.legislador.idLegislador), OFICIAL[x.sentidoVotacion]]));
  return [...fuente(PERIODO, "votaciones.json"), ...fuente(PERIODO, "votaciones-silpy.json")]
    .filter((v) => v.tramitacion?.camaraTramite === "CAMARA DE DIPUTADOS")
    .map((v) => ({
      id: v.idVotacion,
      fecha: iso(v.tramitacion.fechaTramite),
      idProyecto: v.proyecto?.idProyecto,
      expediente: v.proyecto?.expedienteCamara,
      votos: v.votaciones ? deSilpy(v) : (votos.get(String(v.idVotacion)) ?? new Map()),
    }));
}

/** Si dos votaciones de la misma fecha son la misma: votos idénticos, o el mismo proyecto con pocos votos distintos. */
export function esLaMisma(planilla, oficial) {
  const ids = new Set([...Object.keys(planilla.votos), ...oficial.votos.keys()]);
  const distintos = [...ids].filter((id) => planilla.votos[id] !== oficial.votos.get(id)).length;
  if (distintos === 0) return true;
  const mismoProyecto = planilla.proyectos.includes(oficial.idProyecto) || planilla.expedientes.includes(oficial.expediente);
  return mismoProyecto && distintos <= DISTINTOS * Object.keys(planilla.votos).length;
}

let guardado;

export function masVotaciones() {
  if (guardado) return guardado;
  const datos = leerJson("propios/votaciones-diputados.json");
  const oficiales = yaPublicadas();
  const usadas = new Set(datos.votaciones.map((v) => v.enApi).filter(Boolean));
  const votaciones = datos.votaciones.filter((v) => {
    if (v.enApi || !TIPOS.includes(v.tipo)) return false;
    // La copia oficial se actualiza todos los días y esta lectura, cada semana: puede haber llegado después.
    const misma = oficiales.find((o) => o.fecha === v.fecha && !usadas.has(o.id) && esLaMisma(v, o));
    if (misma) usadas.add(misma.id);
    return !misma;
  });
  const desde = datos.votaciones[0].fecha;
  const anios = [...new Set(votaciones.map((v) => v.fecha.slice(0, 4)))].sort().map((anio) => {
    const abiertas = oficiales.filter((o) => o.fecha >= desde && o.fecha.startsWith(anio)).length;
    const nuevas = votaciones.filter((v) => v.fecha.startsWith(anio)).length;
    return { anio, abiertas, nuevas, total: abiertas + nuevas };
  });
  guardado = {
    datos,
    votaciones,
    desde,
    hasta: datos.votaciones.at(-1).fecha,
    porTipo: Object.fromEntries(TIPOS.map((t) => [t, votaciones.filter((v) => v.tipo === t).length])),
    anios,
    paraNavegador: () => paraNavegador(votaciones),
  };
  return guardado;
}

let deProyecto;
/** Las de un proyecto, de la más reciente a la más antigua. Solo las que tratan de ese proyecto y de ningún otro. */
export function masVotacionesDe(idProyecto) {
  if (!deProyecto) {
    deProyecto = new Map();
    for (const v of [...masVotaciones().votaciones].reverse()) {
      if (v.proyectos.length !== 1) continue;
      if (!deProyecto.has(v.proyectos[0])) deProyecto.set(v.proyectos[0], []);
      deProyecto.get(v.proyectos[0]).push(v);
    }
  }
  return deProyecto.get(idProyecto) ?? [];
}

/** Lo que descarga el navegador, de la más reciente a la más antigua. Los votos van como posiciones en `diputados`. */
function paraNavegador(votaciones) {
  const numeros = new Map(leyes().flatMap((l) => l.registros.map((r) => [r.idProyecto, l.numero])));
  const diputados = fichas(new Set(votaciones.flatMap((v) => Object.keys(v.votos).map(Number))));
  // Por partido, del más numeroso al menos, para que cada bloque de votos agrupe los colores.
  const tamano = new Map();
  for (const x of diputados) tamano.set(x.sigla, (tamano.get(x.sigla) ?? 0) + 1);
  diputados.sort((a, b) => tamano.get(b.sigla) - tamano.get(a.sigla) || a.sigla.localeCompare(b.sigla, "es") || normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
  const lugar = new Map(diputados.map((x, i) => [String(x.id), i]));
  return {
    diputados: diputados.map(({ nombre, sigla, clase, url, foto }) => ({ nombre, sigla, clase, url, foto })),
    votaciones: [...votaciones].reverse().map((v) => {
      const proyecto = v.proyectos.length === 1 ? v.proyectos[0] : null;
      return {
        id: v.id,
        fecha: v.fecha,
        hora: v.hora,
        tipo: v.tipo,
        rotulo: v.rotulo,
        asunto: v.asunto,
        expedientes: v.expedientes,
        silpy: proyecto ? rutas.expedienteSilpy(proyecto) : null,
        ley: numeros.has(proyecto) ? { numero: numeros.get(proyecto), url: rutas.ley(numeros.get(proyecto)) } : null,
        si: v.si,
        no: v.no,
        resultado: v.resultado,
        url: v.pdf ?? v.url,
        votos: VOTOS.map((k) => Object.entries(v.votos).filter(([, x]) => x === k).map(([id]) => lugar.get(id)).sort((a, b) => a - b)),
      };
    }),
  };
}
