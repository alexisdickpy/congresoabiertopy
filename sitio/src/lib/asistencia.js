// Asistencia a las sesiones de cada cámara (#200, #223). Sin HTML. Lee datos/propios/asistencia-diputados.json, hecho con las
// planillas de la Cámara, y asistencia-senado.json, con las actas del Senado. Los arma cada semana
// .github/workflows/laboratorio-diputados.yml. Las cámaras nunca se suman ni se comparan. En Diputados, las sesiones que comenzaron y las que no, por falta de quórum,
// van siempre por separado. No es lo mismo que las ausencias en votaciones nominales.
import { existeEnDatos, fuente, leerJson, periodos, personas as personasDeDatos } from "./datos.js";
import { clasePartido, siglaDe } from "./partidos.js";
import * as rutas from "./rutas.js";
import { sesionesDiputados } from "./sesiones.js";
import { legible, normalizar } from "./texto.js";

const PERIODO = periodos().find((p) => p.vigente).id;
export const BANCAS = { diputados: 80, senadores: 45 };
/** La mitad más uno del total (Constitución, artículo 185). */
export const quorumDe = (camara) => Math.floor(BANCAS[camara] / 2) + 1;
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

/** Motivo que guarda el lector de planillas o de actas → clave de contenido/asistencia.json. */
export function motivoDe(motivo) {
  if (/^sin acta/.test(motivo)) return "sinActa";
  if (/^el acta es de otra/.test(motivo)) return "deOtra";
  if (/^el acta/.test(motivo)) return "noSeLee";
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

/** Sesiones y excluidas de Diputados, con lo que dicen los datos oficiales de cada sesión. */
function deDiputados() {
  const datos = leerJson("propios/asistencia-diputados.json");
  const oficiales = new Map(sesionesDiputados(PERIODO).sesiones.map((s) => [s.id, s]));
  const grupoDe = (id) => (oficiales.get(id).estado === "inicio" ? "sinQuorum" : "comenzaron");
  // Una planilla recién leída puede ser de una sesión que esta copia de los datos oficiales todavía no trae.
  const conocidas = (lista) => lista.filter((x) => oficiales.has(x.sesion));
  const sesiones = conocidas(datos.sesiones).map((s) => ({ ...s, id: s.sesion, grupo: grupoDe(s.sesion), levantada: oficiales.get(s.sesion).estado === "levantada" ? { hora: oficiales.get(s.sesion).fin } : null, tipo: oficiales.get(s.sesion).tipo, inicio: oficiales.get(s.sesion).inicio ?? "" }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
  return { leido: datos.leido, sesiones, excluidas: conocidas(datos.excluidas).map((x) => ({ ...x, motivo: motivoDe(x.motivo), pagina: oficiales.get(x.sesion).url })) };
}

/** Lo mismo del Senado. `levantada` es la hora y el texto del acta si se levantó por falta de quórum (#201). A quien el acta pone en las dos listas no se lo cuenta. */
function deSenadores() {
  const datos = leerJson("propios/asistencia-senado.json");
  const sesiones = datos.sesiones.map((s) => ({ id: s.sesion, fecha: s.fecha, tipo: s.tipo, grupo: "comenzaron", url: s.acta, presentes: s.presentes, ausentes: [...s.conAviso, ...s.otrosAusentes], contradichos: s.contradichos, numero: s.numero, levantada: s.sinQuorum ?? null }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero);
  const suma = (f) => datos.sesiones.reduce((n, s) => n + f(s), 0);
  const conVotos = { ausencias: suma((s) => s.conAviso.length + s.otrosAusentes.length), votaron: suma((s) => s.votaron.length) };
  return { leido: datos.leido, conVotos, sesiones, noComenzaron: datos.noComenzaron ?? [], excluidas: datos.excluidas.map((x) => ({ ...x, motivo: motivoDe(x.motivo), pagina: x.url })) };
}

const guardado = {};

/** `camara`: "diputados" o "senadores". */
export function asistencia(camara = "diputados") {
  if (guardado[camara]) return guardado[camara];
  const { leido, sesiones, excluidas, conVotos, noComenzaron } = camara === "senadores" ? deSenadores() : deDiputados();
  const personas = fichas(new Set(sesiones.flatMap((s) => [...s.presentes, ...s.ausentes])))
    .map((p) => ({ ...p, marcas: sesiones.map((s) => (s.presentes.includes(p.id) ? "P" : s.ausentes.includes(p.id) ? "A" : "-")).join("") }))
    .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
  const grupos = GRUPOS.filter((id) => sesiones.some((s) => s.grupo === id)).map((id) => {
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
  guardado[camara] = {
    leido, sesiones, grupos, personas, excluidas, conVotos, noComenzaron,
    bancas: BANCAS[camara],
    quorum: quorumDe(camara),
    desde: sesiones[0].fecha,
    hasta: sesiones.at(-1).fecha,
    paraNavegador: () => ({
      sesiones: sesiones.map((s) => ({ fecha: s.fecha, tipo: s.tipo, grupo: s.grupo, url: s.url })),
      personas: Object.fromEntries(personas.map((p) => [p.id, { nombre: p.nombre, sigla: p.sigla, clase: p.clase, url: p.url, foto: p.foto, marcas: p.marcas }])),
    }),
  };
  return guardado[camara];
}

/** Qué pasó con el quórum, igual en las dos cámaras: no comenzó, comenzó y se levantó después, o ninguna de las dos. */
export const ESTADOS = ["normal", "levantada", "sinQuorum"];
export const estadoDe = (s) => (s.grupo === "sinQuorum" ? "sinQuorum" : s.levantada ? "levantada" : "normal");
export const contarEstados = (sesiones) => Object.fromEntries(ESTADOS.map((e) => [e, sesiones.filter((s) => estadoDe(s) === e).length]));

/** Un gráfico por año, del último al primero. `promedio` es el de presentes en las que comenzaron: [{ anio, sesiones: [{ …sesión, rotulo }], promedio, total, estados }].
 * `sinLista` son las que no comenzaron y no tienen lista de presentes: van en su fecha con `sinLista: true`, antes de la sesión de ese día, y no se cuentan. */
export function graficosDe(sesiones, sinLista = []) {
  const anioDe = (s) => s.fecha.slice(0, 4);
  const mes = (s) => new Intl.DateTimeFormat("es", { month: "short", timeZone: "UTC" }).format(new Date(s.fecha));
  const trimestre = (s) => Math.floor((Number(s.fecha.slice(5, 7)) - 1) / 3);
  const rotular = (lista, parte, rotulo) => lista.map((s, i) => ({ ...s, rotulo: i === 0 || parte(lista[i - 1]) !== parte(s) ? rotulo(s) : null }));
  return [...new Set(sesiones.map(anioDe))].reverse().map((anio) => {
    const suyas = sesiones.filter((s) => anioDe(s) === anio);
    const comenzaron = suyas.filter((s) => s.grupo === "comenzaron");
    const marcas = sinLista.filter((s) => anioDe(s) === anio).map((s) => ({ ...s, sinLista: true }));
    const todas = [...marcas, ...suyas].sort((a, b) => a.fecha.localeCompare(b.fecha));
    return { anio, sesiones: rotular(todas, trimestre, mes), total: suyas.length, comenzaron: comenzaron.length, promedio: comenzaron.reduce((n, s) => n + s.presentes.length, 0) / comenzaron.length, estados: contarEstados(suyas) };
  });
}

/** Las cifras de alguien para su ficha: [{ id, presentes, total }], o vacío si no figura en ninguna planilla o acta de esa cámara. */
export function asistenciaDe(idLegislador, camara = "diputados") {
  return asistencia(camara).grupos.flatMap((g) => {
    const f = [...g.porAusencias, ...g.bajoMinimo].find((x) => x.id === idLegislador);
    return f ? [{ id: g.id, presentes: f.presentes, total: f.total }] : [];
  });
}
