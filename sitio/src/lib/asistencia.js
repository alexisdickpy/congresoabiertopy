// Asistencia a las sesiones de Diputados (#200). Sin HTML. Lee datos/propios/asistencia-diputados.json, que
// arma cada semana .github/workflows/laboratorio-diputados.yml con las planillas de la Cámara. Las sesiones que comenzaron y las que no, por falta de quórum,
// van siempre por separado. No es lo mismo que las ausencias en votaciones nominales.
import { existeEnDatos, fuente, leerJson, periodos, personas as personasDeDatos } from "./datos.js";
import { clasePartido, siglaDe } from "./partidos.js";
import * as rutas from "./rutas.js";
import { sesionesDiputados } from "./sesiones.js";
import { legible, normalizar } from "./texto.js";

const PERIODO = periodos().find((p) => p.vigente).id;
export const BANCAS = 80;
/** La mitad más uno del total (Constitución, artículo 185). */
export const QUORUM = BANCAS / 2 + 1;
export const EN_LISTA = 10;
export const GRUPOS = ["comenzaron", "sinQuorum"];

/** Cuántas veces figura cada quien en las planillas: Map id → { presentes, ausentes, total }. */
export function contar(sesiones) {
  const salida = new Map();
  for (const s of sesiones)
    for (const clave of ["presentes", "ausentes"])
      for (const id of s[clave]) {
        if (!salida.has(id)) salida.set(id, { presentes: 0, ausentes: 0, total: 0 });
        salida.get(id)[clave]++;
        salida.get(id).total++;
      }
  return salida;
}

/** De más a menos según `clave` ("ausentes" o "presentes"). Con el mismo porcentaje, por nombre. */
export const ordenar = (filas, clave) =>
  [...filas].sort((a, b) => b[clave] / b.total - a[clave] / a.total || normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));

/** Motivo que guarda el lector de planillas → clave de contenido/asistencia.json. */
export function motivoDe(motivo) {
  if (/no enlaza/.test(motivo)) return "sinEnlace";
  if (/descargar/.test(motivo)) return "noAbre";
  if (/que votaron/.test(motivo)) return "votaron";
  if (/^la planilla (dice|es de)|misma planilla/.test(motivo)) return "deOtra";
  return "noCuadra";
}

/** Lo que se muestra de cada legislador de `ids` (Set). El partido es el actual que publica la API. */
export function fichas(ids) {
  const slugs = new Map(personasDeDatos().flatMap((p) => p.legisladores.map((l) => [l.idLegislador, p.slug])));
  return fuente(PERIODO, "legisladores.json").filter((l) => ids.has(l.idLegislador)).map((l) => ({
    id: l.idLegislador,
    nombre: legible(`${l.nombres} ${l.apellidos}`),
    sigla: siglaDe(l.partidoPolitico),
    clase: clasePartido(l.partidoPolitico),
    partido: legible(l.partidoPolitico),
    vigente: Boolean(l._propio?.vigente),
    camara: /DIPUTADOS/.test(l.camaraParlamentario) ? "diputados" : "senado",
    url: rutas.legislador(slugs.get(l.idLegislador)),
    foto: existeEnDatos(`fotos/${PERIODO}/${l.idLegislador}.jpg`) ? rutas.fotoChica(PERIODO, l.idLegislador) : null,
  }));
}

let guardado;

export function asistencia() {
  if (guardado) return guardado;
  const datos = leerJson("propios/asistencia-diputados.json");
  const oficiales = new Map(sesionesDiputados(PERIODO).sesiones.map((s) => [s.id, s]));
  const grupoDe = (id) => (oficiales.get(id).estado === "inicio" ? "sinQuorum" : "comenzaron");
  // Una planilla recién leída puede ser de una sesión que esta copia de los datos oficiales todavía no trae.
  const conocidas = (lista) => lista.filter((x) => oficiales.has(x.sesion));
  const sesiones = conocidas(datos.sesiones).map((s) => ({ ...s, id: s.sesion, grupo: grupoDe(s.sesion), tipo: oficiales.get(s.sesion).tipo, inicio: oficiales.get(s.sesion).inicio ?? "" }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
  const personas = fichas(new Set(sesiones.flatMap((s) => [...s.presentes, ...s.ausentes])))
    .map((p) => ({ ...p, marcas: sesiones.map((s) => (s.presentes.includes(p.id) ? "P" : s.ausentes.includes(p.id) ? "A" : "-")).join("") }))
    .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
  const grupos = GRUPOS.map((id) => {
    const suyas = sesiones.filter((s) => s.grupo === id);
    const cuenta = contar(suyas);
    const filas = personas.filter((p) => cuenta.has(p.id)).map((p) => ({ ...p, ...cuenta.get(p.id) }));
    // Quien reemplazó a otro o dejó la banca figura en pocas sesiones: un porcentaje sobre pocas no se compara.
    const minimo = Math.ceil(suyas.length / 2);
    const comparables = filas.filter((f) => f.total >= minimo);
    return {
      id, minimo,
      cantidad: suyas.length,
      promedio: Math.round(suyas.reduce((n, s) => n + s.presentes.length, 0) / suyas.length),
      porAusencias: ordenar(comparables, "ausentes"),
      porPresencias: ordenar(comparables, "presentes"),
      bajoMinimo: filas.filter((f) => f.total < minimo),
    };
  });
  guardado = {
    leido: datos.leido, sesiones, grupos, personas,
    desde: sesiones[0].fecha,
    hasta: sesiones.at(-1).fecha,
    excluidas: conocidas(datos.excluidas).map((x) => ({ ...x, motivo: motivoDe(x.motivo), pagina: oficiales.get(x.sesion).url })),
    paraNavegador: () => ({
      sesiones: sesiones.map((s) => ({ fecha: s.fecha, tipo: s.tipo, grupo: s.grupo, url: s.url })),
      personas: Object.fromEntries(personas.map((p) => [p.id, { nombre: p.nombre, sigla: p.sigla, clase: p.clase, url: p.url, foto: p.foto, marcas: p.marcas }])),
    }),
  };
  return guardado;
}

/** Las dos cifras de un diputado para su ficha: [{ id, presentes, total }], o vacío si no figura en ninguna planilla. */
export function asistenciaDe(idLegislador) {
  return asistencia().grupos.flatMap((g) => {
    const f = [...g.porAusencias, ...g.bajoMinimo].find((x) => x.id === idLegislador);
    return f ? [{ id: g.id, presentes: f.presentes, total: f.total }] : [];
  });
}
