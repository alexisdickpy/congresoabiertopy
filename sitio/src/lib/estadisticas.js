// Estadísticas generales del período (#80). Sin HTML. Todo sale de la copia de los datos abiertos, con
// recuentos propios: no usa datos patrimoniales ni de uso del sitio, ni suma senadores y diputados.

import { partidoActual } from "./afiliaciones.js";
import { decisionesSinNominal } from "./decisiones.js";
import { valor } from "./ficha.js";
import { fuente } from "./datos.js";
import { listado } from "./legisladores.js";
import { clasePartido, partidoUnificado, siglaDe } from "./partidos.js";
import { composicion } from "./portada.js";
import { proyectosPorLegislador } from "./proyectosPorLegislador.js";
import { votacionesDelPeriodo } from "./votaciones.js";
import { textos } from "./contenido.js";
const tx = textos.estadisticas.textos;
const txc = textos.general.comunes;

/** Legisladores en la lista de más leyes de su autoría. */
export const CANTIDAD_AUTORES = 10;
/** Resultados oficiales distintos que se nombran; el resto va como "otros". */
const CANTIDAD_RESULTADOS = 8;

const deMayorAMenor = (a, b) => b.cantidad - a.cantidad || a.texto.localeCompare(b.texto, "es");

/** Cuántas veces aparece cada texto, de más a menos. */
function contar(textos) {
  const cuenta = new Map();
  for (const t of textos) cuenta.set(t, (cuenta.get(t) ?? 0) + 1);
  return [...cuenta.entries()].map(([texto, cantidad]) => ({ texto, cantidad })).sort(deMayorAMenor);
}

/** Iniciativa de cada ley, según todos sus registros: las distintas van juntas, para que cada ley cuente una sola vez (#191). */
function iniciativas(registros) {
  const porLey = new Map(registros.map((l) => [l.numeroLey, new Set()]));
  for (const l of registros) {
    const iniciativa = valor(l.proyecto?.iniciativa);
    if (iniciativa) porLey.get(l.numeroLey).add(iniciativa);
  }
  return contar([...porLey.values()].map((s) => [...s].sort().join(" y ") || txc.sinDato));
}

/** Estadísticas de un período. */
export function estadisticas(periodo) {
  // Una ley por número: el Congreso publica a veces más de un registro con el mismo número.
  const registros = fuente(periodo, "leyes.json");
  const leyes = [...new Map(registros.map((l) => [l.numeroLey, l])).values()];
  const autores = fuente(periodo, "autores.json");
  const { votaciones, anios } = votacionesDelPeriodo(periodo);
  const { enEjercicio } = listado(periodo);

  // Una ley puede reunir varios proyectos, uno por registro: cuentan los autores de todos (#191).
  const leyDeProyecto = new Map(registros.filter((l) => l.proyecto).map((l) => [l.proyecto.idProyecto, l.numeroLey]));
  const autoresDeLeyes = autores.filter((a) => leyDeProyecto.has(a.idProyecto) && a.legislador);

  // Cada ley cuenta una sola vez por partido, aunque tenga varios autores o proyectos de ese partido.
  const porPartido = new Map();
  for (const a of autoresDeLeyes) {
    const texto = valor(partidoActual(a.legislador));
    if (!texto) continue;
    const id = partidoUnificado(texto).id;
    if (!porPartido.has(id)) porPartido.set(id, { sigla: siglaDe(texto), clase: clasePartido(texto), leyes: new Set() });
    porPartido.get(id).leyes.add(leyDeProyecto.get(a.idProyecto));
  }

  // Autores con más proyectos convertidos en ley, con las mismas cifras que la tabla de Legisladores (#184).
  const autoresConLeyes = proyectosPorLegislador(periodo).flatMap((c) => c.filas).filter((f) => f.ley > 0);

  const resultados = contar(votaciones.map((v) => v.resultado ?? txc.sinDato));

  return {
    leyes: leyes.length,
    votaciones: votaciones.length,
    decisiones: decisionesSinNominal(periodo),
    leyesPorAnio: contar(leyes.map((l) => (l._propio?.fechaSancion ?? "").slice(0, 4) || txc.sinDato)).sort((a, b) => a.texto.localeCompare(b.texto)),
    iniciativas: iniciativas(registros),
    leyesPorPartido: [...porPartido.values()].map((p) => ({ texto: p.sigla, clase: p.clase, cantidad: p.leyes.size })).sort(deMayorAMenor),
    autores: autoresConLeyes
      .map((f) => ({ slug: f.slug, texto: f.nombre, url: f.url, clase: f.clase, cantidad: f.ley, cifras: { total: f.total, ley: f.ley, tramite: f.tramite, archivados: f.archivados, otros: f.otros } }))
      .sort(deMayorAMenor)
      .slice(0, CANTIDAD_AUTORES),
    votacionesPorAnio: [...anios].reverse(),
    resultados: [
      ...resultados.slice(0, CANTIDAD_RESULTADOS),
      ...(resultados.length > CANTIDAD_RESULTADOS ? [{ texto: tx.otrosResultados, cantidad: resultados.slice(CANTIDAD_RESULTADOS).reduce((a, r) => a + r.cantidad, 0) }] : []),
    ],
    camaras: composicion(periodo).map((c) => ({
      ...c,
      tipos: contar(enEjercicio.filter((f) => f.camara === c.camara && f.tipo !== "VITALICIO").map((f) => f.tipo ?? txc.sinDato)),
      vitalicios: enEjercicio.filter((f) => f.camara === c.camara && f.tipo === "VITALICIO").length,
    })),
  };
}
