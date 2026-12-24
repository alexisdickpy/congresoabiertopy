// Conjuntos de datos de la API pública (#205). Es la lista central: un conjunto nuevo se suma aquí y
// queda en los archivos, en el índice y en la página de documentación (docs/api.md). Sin HTML.
//
// Criterios:
// - Ningún cálculo nuevo: las cifras salen de los mismos módulos que las páginas.
// - Los campos oficiales conservan el nombre y el valor de datos/. Todo lo que agrega este proyecto va
//   dentro de `_propio`, como en datos/. Los títulos recortados de los listados también (`tituloCorto`).
// - Senadores y Diputados nunca se suman.
// - Archivos chicos: quien consulte desde un programa con poco tiempo de cálculo no debe leer varios MB.
//
// Un conjunto: { id, fuente (clave de FUENTES en api.js), avisos (claves de api.json), archivos }.
// Un archivo: { patron, entradas(periodo) }, donde cada entrada es { parametros, periodos, web, datos() }:
// - patron: ruta dentro de /api/v1/, con sus partes variables entre llaves ("leyes/{numero}.json").
// - parametros: el valor de cada parte variable. web: página del sitio con lo mismo, o null.
// - datos: función, para armar cada archivo recién al escribirlo.

import { cambioDePartido } from "./afiliaciones.js";
import { leyes } from "./catalogo.js";
import { fuente } from "./datos.js";
import { decisionesDeProyecto } from "./decisiones.js";
import { estadisticas } from "./estadisticas.js";
import { indice, posicionesDePartidos, valor } from "./ficha.js";
import { COLUMNAS_TABLA, esDeProyectoDeLey, ficha, legisladores, listado, tablaComparativa, votosDelPeriodo } from "./legisladores.js";
import { partidoUnificado, siglaDe } from "./partidos.js";
import { perfilesDePartidos } from "./perfilPartidos.js";
import { proyectosDeLey } from "./proyectos.js";
import { proyectosPorLegislador } from "./proyectosPorLegislador.js";
import * as rutas from "./rutas.js";
import { sesionesDiputados } from "./sesiones.js";
import { PENDIENTE, temas, temasDeProyectos } from "./temas.js";
import { normalizar, recortar } from "./texto.js";

/** Largo máximo de `tituloCorto` en los listados. El título oficial completo está en cada registro. */
const LARGO_TITULO = 180;
const LARGO_TITULO_VOTOS = 100;

/** Porcentaje con un decimal, como en las tablas descargables. */
const porcentaje = (p) => Math.round(p * 1000) / 10;
const cifra = ({ cantidad, total, porcentaje: p }) => ({ cantidad, total, porcentaje: total ? porcentaje(p) : null });

/** Una sola función por dato del período: varios archivos piden lo mismo. */
const porPeriodo = (calcular) => {
  const cache = new Map();
  return (periodo) => {
    if (!cache.has(periodo)) cache.set(periodo, calcular(periodo));
    return cache.get(periodo);
  };
};
const agrupar = (lista, clave) => {
  const grupos = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  }
  return grupos;
};

const uno = (periodo, web, datos) => [{ parametros: {}, periodos: [periodo], web, datos }];
const temasDe = (periodo, idProyecto) => temasDeProyectos([{ periodo, idProyecto }]).temas.map(({ id, nombre }) => ({ id, nombre }));
const idsDeTemas = (periodo, idProyecto) => temasDe(periodo, idProyecto).map((t) => t.id);
/** Dirección del registro completo, para los listados. */
const enApi = (ruta) => rutas.archivoApi(ruta);

// --- Votaciones ---

/** Números de ley de una votación. */
const numerosDeLey = (v, i) => [...new Set((v._propio?.idLeyes ?? []).map((id) => i.leyes.get(id)?._propio.numeroLey).filter(Boolean))];

function resumenDeVotacion(v, periodo) {
  const t = v.tramitacion ?? {};
  const p = v.proyecto ?? {};
  return {
    idVotacion: v.idVotacion,
    fechaTramite: valor(t.fechaTramite),
    camaraTramite: valor(t.camaraTramite),
    descripcionEtapa: valor(t.descripcionEtapa),
    resultadoTramite: valor(t.resultadoTramite),
    totalSI: v.totalSI,
    totalNO: v.totalNO,
    totalAbstencion: v.totalAbstencion,
    totalNoVota: v.totalNoVota,
    totalAusente: v.totalAusente,
    proyecto: { idProyecto: p.idProyecto, expedienteCamara: valor(p.expedienteCamara), tipoProyecto: valor(p.tipoProyecto) },
    _propio: {
      fechaTramite: t._propio?.fechaTramite ?? null,
      tituloCorto: recortar(p.acapite, LARGO_TITULO),
      leyes: numerosDeLey(v, indice(periodo)),
      ...(v._propio?.fuente && { fuente: v._propio.fuente }),
      api: enApi(`votaciones/${v.idVotacion}.json`),
    },
  };
}

/** De la más reciente a la más antigua. */
const votacionesOrdenadas = porPeriodo((periodo) =>
  [...indice(periodo).votaciones.values()].sort(
    (a, b) => (b.tramitacion?._propio?.fechaTramite ?? "").localeCompare(a.tramitacion?._propio?.fechaTramite ?? "") || b.idVotacion - a.idVotacion,
  ),
);
const votacionesPorProyecto = porPeriodo((periodo) => agrupar(votacionesOrdenadas(periodo), (v) => v.proyecto?.idProyecto));

const observaciones = (periodo, entidad, id) => (indice(periodo).notas.get(`${entidad}:${id}`) ?? []).map((n) => ({ tipo: n.tipo, detalle: n.detalle }));

function votacionCompleta(v, periodo) {
  const i = indice(periodo);
  const votos = (i.votos.get(v.idVotacion) ?? []).map((voto) => {
    const l = i.legisladores.get(Number(voto.idLegislador)) ?? {};
    return {
      idLegislador: Number(voto.idLegislador),
      nombres: valor(l.nombres),
      apellidos: valor(l.apellidos),
      partidoPolitico: valor(l.partidoPolitico),
      bancada: valor(l.bancada),
      sentidoVotacion: voto.sentidoVotacion,
      observacion: valor(voto.observacion),
      _propio: { slug: l._propio?.slug ?? null },
    };
  });
  return {
    ...v,
    votos,
    _propio: {
      ...v._propio,
      leyes: numerosDeLey(v, i),
      temas: esDeProyectoDeLey(v) ? temasDe(periodo, v.proyecto.idProyecto) : [],
      posicionPorPartido: posicionesDePartidos(votos.map((x) => ({ partido: x.partidoPolitico, sentido: x.sentidoVotacion }))).map((p) => ({
        partidoPolitico: p.partido,
        sigla: p.sigla,
        miembros: p.miembros,
        votosEmitidos: p.votantes,
        // Categoría con más votos emitidos; null si hubo empate o nadie emitió voto (`situacion`).
        posicion: p.posicion ?? null,
        votosEnEsaPosicion: p.cantidad,
        situacion: p.posicion ? "con posición" : p.posicion === null ? "empate" : "sin votos emitidos",
      })),
      observaciones: observaciones(periodo, "votacion", v.idVotacion),
    },
  };
}

// --- Leyes y proyectos ---

const autoresOficiales = (periodo, idProyecto) =>
  (indice(periodo).autores.get(idProyecto) ?? [])
    .slice()
    .sort((a, b) => (a._propio?.orden ?? 0) - (b._propio?.orden ?? 0))
    .map(({ legislador: l = {}, _propio }) => ({
      idLegislador: l.idLegislador ?? null,
      nombres: valor(l.nombres),
      apellidos: valor(l.apellidos),
      camaraParlamentario: valor(l.camaraParlamentario),
      partidoPolitico: valor(l.partidoPolitico),
      bancada: valor(l.bancada),
      periodoLegislativo: valor(l.periodoLegislativo),
      _propio: { slug: _propio?.delPeriodo ? (_propio.slug ?? null) : null },
    }));

const tramitesPorProyecto = porPeriodo((periodo) => agrupar(fuente(periodo, "tramitaciones.json"), (t) => t.idProyecto));
const tramitesDe = (periodo, idProyecto) =>
  (tramitesPorProyecto(periodo).get(idProyecto) ?? []).map(({ tramitacion: t }) => ({
    idTramitacion: t.idTramitacion,
    fechaTramite: valor(t.fechaTramite),
    camaraTramite: valor(t.camaraTramite),
    descripcionEtapa: valor(t.descripcionEtapa),
    descripcionSubEtapa: valor(t.descripcionSubEtapa),
    resultadoTramite: valor(t.resultadoTramite),
    _propio: { fechaTramite: t._propio?.fechaTramite ?? null },
  }));

/** Leyes, de la sancionada más recientemente a la más antigua. */
const leyesDelPeriodo = porPeriodo((periodo) =>
  leyes()
    .filter((l) => l.periodos.includes(periodo))
    .sort((a, b) => (b.fechaOrden ?? "").localeCompare(a.fechaOrden ?? "") || Number(b.numero) - Number(a.numero)),
);

const resumenDeLey = (l) => ({
  numeroLey: l.registros[0].numeroOficial,
  fechaSancion: valor(l.registros[0].fechaSancion),
  origenProyecto: l.registros[0].camaraOrigen,
  _propio: {
    numeroLey: l.numero,
    fechaSancion: l.fechaOrden,
    tituloCorto: recortar(l.titulos[0], LARGO_TITULO),
    temas: l.temas.temas.map((t) => t.id),
    idProyectos: l.registros.map((r) => r.idProyecto),
    api: enApi(`leyes/${l.numero}.json`),
  },
});

/** Los registros con el mismo número van juntos, como en la ficha de la ley. */
const leyCompleta = (l) => ({
  registros: l.registros.map(({ periodo, idLey, idProyecto }) => {
    const i = indice(periodo);
    const r = i.leyes.get(idLey);
    return {
      ...r,
      autores: autoresOficiales(periodo, idProyecto),
      tramitaciones: tramitesDe(periodo, idProyecto),
      votaciones: (r._propio.idVotaciones ?? []).map((id) => resumenDeVotacion(i.votaciones.get(id), periodo)),
      _propio: { ...r._propio, observaciones: observaciones(periodo, "ley", idLey) },
    };
  }),
  _propio: { numeroLey: l.numero, temas: l.temas.temas.map(({ id, nombre }) => ({ id, nombre })) },
});

/** Legisladores del período que figuran como autores de cada proyecto, según sus expedientes. */
const autoresPorExpediente = porPeriodo((periodo) => agrupar(fuente(periodo, "expedientes.json"), (e) => e.idProyecto));

function autoresDeProyecto(periodo, idProyecto) {
  const oficiales = autoresOficiales(periodo, idProyecto);
  if (oficiales.length) return { autores: oficiales, soloDelPeriodo: false };
  const { legisladores: registros } = indice(periodo);
  const autores = (autoresPorExpediente(periodo).get(idProyecto) ?? []).map((e) => {
    const l = registros.get(e.idLegislador) ?? {};
    return {
      idLegislador: e.idLegislador,
      nombres: valor(l.nombres),
      apellidos: valor(l.apellidos),
      camaraParlamentario: valor(l.camaraParlamentario),
      partidoPolitico: valor(l.partidoPolitico),
      bancada: valor(l.bancada),
      periodoLegislativo: valor(l.periodoLegislativo),
      _propio: { slug: e._propio?.slug ?? null },
    };
  });
  return { autores, soloDelPeriodo: autores.length > 0 };
}

const resumenDeProyecto = (p, periodo) => ({
  idProyecto: p.id,
  expedienteCamara: p.expediente,
  fechaIngresoExpediente: p.fechaIngreso,
  iniciativa: p.iniciativa,
  estadoProyecto: p.estado,
  _propio: {
    fechaIngreso: p.ingreso,
    tituloCorto: p.titulo,
    temas: idsDeTemas(periodo, p.id),
    votacionesNominales: p.votaciones,
    ley: p.ley?.numero ?? null,
    api: enApi(`proyectos/${p.id}.json`),
  },
});

function proyectoCompleto(p, periodo) {
  const { autores, soloDelPeriodo } = autoresDeProyecto(periodo, p.id);
  return {
    idProyecto: p.id,
    acapite: p.tituloCompleto,
    expedienteCamara: p.expediente,
    tipoProyecto: "PROYECTO DE LEY",
    fechaIngresoExpediente: p.fechaIngreso,
    iniciativa: p.iniciativa,
    origenProyecto: p.camaraOrigen,
    estadoProyecto: p.estado,
    appURL: p.url,
    autores,
    votaciones: (votacionesPorProyecto(periodo).get(p.id) ?? []).map((v) => resumenDeVotacion(v, periodo)),
    _propio: {
      fechaIngreso: p.ingreso,
      temas: temasDe(periodo, p.id),
      ley: p.ley ? { numeroLey: p.ley.numero, api: enApi(`leyes/${p.ley.numero}.json`) } : null,
      // true: la lista de autores solo tiene a quienes son legisladores de este período.
      autoresSoloDelPeriodo: soloDelPeriodo,
      decisionesSinVotacionNominal: decisionesDeProyecto(periodo, p.id).map((d) => ({
        idTramitacion: d.id,
        fechaTramite: d.fecha,
        camaraTramite: d.camara,
        descripcionEtapa: d.etapa,
        resultadoTramite: d.resultado,
      })),
    },
  };
}

// --- Legisladores ---

const legisladoresOrdenados = porPeriodo((periodo) => {
  const { enEjercicio, noEjercen } = listado(periodo);
  return [...enEjercicio, ...noEjercen];
});
const personas = porPeriodo((periodo) => new Map(legisladores().filter((p) => p.registros.some((r) => r.periodo === periodo)).map((p) => [p.slug, p])));

const resumenDeLegislador = (r) => ({
  idLegislador: r.id,
  ...oficialesDe(r),
  _propio: {
    slug: r.slug,
    nombre: r.nombre,
    vigente: r.vigente,
    partidoActual: r.partidoActual,
    partidoUnificado: r.partidoUnificado?.id ?? null,
    api: enApi(`legisladores/${r.slug}.json`),
  },
});
function oficialesDe(r) {
  const l = indice(r.periodo).legisladores.get(r.id);
  return {
    nombres: valor(l.nombres),
    apellidos: valor(l.apellidos),
    camaraParlamentario: r.camara,
    tipoParlamentario: r.tipo,
    departamento: r.departamento,
    partidoPolitico: r.partido,
    bancada: r.bancada,
  };
}

const cifrasNominales = porPeriodo((periodo) => new Map(tablaComparativa(periodo).map((f) => [f.slug, f])));
/** Columnas de la tabla comparativa que ya están en el registro del legislador. */
const YA_ESTAN = new Set(["periodo", "camara", "slug", "idLegislador", "nombre", "vigente", "bancada", "partido"]);
const CIFRAS = COLUMNAS_TABLA.filter((c) => !YA_ESTAN.has(c));

const comisionesPorLegislador = porPeriodo((periodo) => agrupar(fuente(periodo, "comisiones.json"), (c) => c.idLegislador));

const legisladorCompleto = (persona) => ({
  periodos: ficha(persona).bloques.map((b) => {
    const l = indice(b.periodo).legisladores.get(b.id);
    const cambio = cambioDePartido(l);
    const nominales = cifrasNominales(b.periodo).get(persona.slug);
    return {
      ...l,
      comisiones: (comisionesPorLegislador(b.periodo).get(b.id) ?? []).map((c) => ({
        idComision: c.idComision,
        nombreComision: c.nombreComision,
        tipoComision: c.tipoComision,
        camaraComision: c.camaraComision,
        appURL: c.appURL,
        _propio: { periodoParlamentario: c._propio?.periodoParlamentario ?? null },
      })),
      _propio: {
        ...l._propio,
        nombre: b.nombre,
        partidoActual: b.partidoActual,
        partidoUnificado: b.partidoUnificado?.id ?? null,
        cambioDePartido: cambio && { desde: cambio.desde, detalle: cambio.detalle, fuentes: cambio.fuentes },
        foto: b.foto && rutas.absoluta(b.foto),
        votacionesNominales: nominales ? Object.fromEntries(CIFRAS.map((c) => [c, nominales[c]])) : null,
        votosSobreProyectosDeLey: { total: b.votos.total, porCategoria: b.votos.totales.map((t) => ({ sentidoVotacion: t.categoria, ...cifra(t) })) },
        expedientesPresentados: {
          total: b.expedientes.total,
          porTipo: b.expedientes.porTipo.map((t) => ({ tipoProyecto: t.tipo, cantidad: t.cantidad })),
          proyectosDeLeyPorEstado: b.expedientes.proyectosDeLey.porEstado.map((e) => ({ estadoProyecto: e.estado, ...cifra(e) })),
        },
        leyesDeSuAutoria: b.autoria.map((x) => ({ numeroLey: x.numero, api: enApi(`leyes/${x.numero}.json`) })),
        archivos: { votos: enApi(`legisladores/${persona.slug}/votos.json`), proyectos: enApi(`legisladores/${persona.slug}/proyectos.json`) },
      },
    };
  }),
  _propio: { slug: persona.slug },
});

/** Todos sus votos nominales, de cualquier tipo de expediente, del más reciente al más antiguo. */
const votosDeLegislador = (persona) => ({
  periodos: persona.registros.map((r) => {
    const i = indice(r.periodo);
    return {
      periodoLegislativo: r.periodo,
      idLegislador: r.id,
      votos: [...(votosDelPeriodo(r.periodo).get(r.id) ?? [])]
        .sort((a, b) => (b.votacion.tramitacion?._propio?.fechaTramite ?? "").localeCompare(a.votacion.tramitacion?._propio?.fechaTramite ?? "") || b.votacion.idVotacion - a.votacion.idVotacion)
        .map(({ votacion: v, sentido }) => ({
          idVotacion: v.idVotacion,
          fechaTramite: valor(v.tramitacion?.fechaTramite),
          expedienteCamara: valor(v.proyecto?.expedienteCamara),
          resultadoTramite: valor(v.tramitacion?.resultadoTramite),
          sentidoVotacion: sentido,
          _propio: { tituloCorto: recortar(v.proyecto?.acapite, LARGO_TITULO_VOTOS), esProyectoDeLey: esDeProyectoDeLey(v), leyes: numerosDeLey(v, i) },
        })),
    };
  }),
  _propio: { slug: persona.slug },
});

const proyectosDeLegislador = (persona) => ({
  periodos: ficha(persona).bloques.map((b) => ({
    periodoLegislativo: b.periodo,
    idLegislador: b.id,
    proyectos: b.expedientes.proyectosDeLey.lista.map((e) => ({
      idProyecto: e.id,
      expedienteCamara: e.expediente,
      fechaIngresoExpediente: e.fecha,
      estadoProyecto: e.estado,
      descripcionEtapa: e.etapa,
      _propio: { tituloCorto: recortar(e.titulo, LARGO_TITULO), api: enApi(`proyectos/${e.id}.json`) },
    })),
  })),
  _propio: { slug: persona.slug },
});

const porPersona = (web, datos) => (periodo) =>
  [...personas(periodo).values()].map((p) => ({
    parametros: { slug: p.slug },
    periodos: p.registros.map((r) => r.periodo),
    web: web(p),
    datos: () => datos(p),
  }));

// --- Partidos ---

const legisladoresPorCamara = (p) => p.camaras.map((c) => ({ camara: c.camara, legisladoresEnEjercicio: c.legisladores }));
const textosOficiales = (p) => p.textos.map((t) => ({ camaraParlamentario: t.camara, partidoPolitico: t.texto }));

const partidoCompleto = (p, periodo) => ({
  textosOficiales: textosOficiales(p),
  _propio: {
    id: p.id,
    nombre: p.nombre,
    sigla: p.sigla,
    nombreConocido: p.nombreConocido,
    porCamara: legisladoresPorCamara(p),
    legisladores: legisladoresOrdenados(periodo)
      .filter((r) => r.partidoUnificado?.id === p.id)
      .map((r) => ({ slug: r.slug, nombre: r.nombre, camara: r.camara, vigente: r.vigente, api: enApi(`legisladores/${r.slug}.json`) })),
    votosPorTema: p.temas.map((t) => ({
      tema: t.id,
      nombre: t.nombre,
      camaras: t.camaras.map((c) => ({
        camara: c.camara,
        votaciones: c.votaciones,
        votosRegistrados: c.votos,
        porCategoria: c.categorias.map((categoria, n) => ({ sentidoVotacion: categoria, ...cifra(c.celdas[n]) })).filter((x) => x.cantidad > 0),
      })),
    })),
  },
});

// --- Estadísticas y sesiones ---

const textoYCantidad = (lista) => lista.map(({ texto, cantidad }) => ({ texto, cantidad }));

function estadisticasPrincipales(periodo) {
  const e = estadisticas(periodo);
  const cuentaPorCamara = (lista) => [...agrupar(lista, (x) => x.camara)].map(([camara, x]) => ({ camara, cantidad: x.length })).sort((a, b) => b.camara.localeCompare(a.camara, "es"));
  return {
    _propio: {
      leyesSancionadas: { total: e.leyes, porAnio: e.leyesPorAnio.map((x) => ({ anio: x.texto, cantidad: x.cantidad })), porIniciativa: textoYCantidad(e.iniciativas), porPartidoDeSusAutores: textoYCantidad(e.leyesPorPartido) },
      proyectosDeLey: {
        total: proyectosDeLey(periodo).length,
        porEstado: [...agrupar(proyectosDeLey(periodo), (p) => p.estado)].map(([estado, x]) => ({ estadoProyecto: estado, cantidad: x.length })).sort((a, b) => b.cantidad - a.cantidad),
        presentadosPorLegisladores: proyectosPorLegislador(periodo).map((c) => ({ camara: c.camara, ...c.total })),
      },
      votacionesNominalesSobreProyectosDeLey: e.votacionesPorAnio.map((a) => ({ anio: a.anio, porCamara: a.porCamara.map((c) => ({ camara: c.camara, cantidad: c.total })) })),
      decisionesSinVotacionNominal: cuentaPorCamara(e.decisiones),
      composicion: e.camaras.map((c) => ({
        camara: c.camara,
        bancas: c.bancas,
        enEjercicio: c.total,
        senadoresVitalicios: c.vitalicios,
        partidos: c.partidos.map((p) => ({ partidoUnificado: p.id, sigla: p.sigla, nombre: p.nombre, cantidad: p.cantidad })),
      })),
    },
  };
}

function sesionesCompletas(periodo) {
  const s = sesionesDiputados(periodo);
  const cuenta = ({ total, inicio, levantada, ninguna }) => ({ total, sinQuorumAlInicio: inicio, levantadasPorFaltaDeQuorum: levantada, ningunaDeLasDos: ninguna });
  return {
    sesiones: fuente(periodo, "sesiones-diputados.json"),
    _propio: { desde: s.desde, hasta: s.hasta, porTipo: s.tipos.map((t) => ({ tipo: t.tipo, ...cuenta(t), porAnio: t.anios.map((a) => ({ anio: a.anio, ...cuenta(a) })) })) },
  };
}

// --- Búsqueda ---

/**
 * Entrada del índice de búsqueda: el identificador y las palabras distintas del texto, sin acentos ni
 * signos y en minúsculas, para buscar sin transformar nada en el momento.
 */
const entradaDeBusqueda = (id, ...partes) => ({ id, palabras: [...new Set(normalizar(partes.filter(Boolean).join(" ")).split(" "))].join(" ") });

const busqueda = (entradas) => ({ _propio: { entradas } });

export const CONJUNTOS = [
  {
    id: "legisladores",
    fuente: "congreso",
    avisos: ["partidoActual", "ausente", "camaras"],
    archivos: [
      { patron: "legisladores.json", entradas: (p) => uno(p, rutas.legisladores(), () => legisladoresOrdenados(p).map(resumenDeLegislador)) },
      { patron: "legisladores/{slug}.json", entradas: porPersona((p) => p.url, legisladorCompleto) },
      { patron: "legisladores/{slug}/votos.json", entradas: porPersona((p) => p.url, votosDeLegislador) },
      { patron: "legisladores/{slug}/proyectos.json", entradas: porPersona((p) => p.url, proyectosDeLegislador) },
    ],
  },
  {
    id: "leyes",
    fuente: "congreso",
    avisos: ["partidoActual", "ausente"],
    archivos: [
      { patron: "leyes.json", entradas: (p) => uno(p, rutas.leyes(), () => leyesDelPeriodo(p).map(resumenDeLey)) },
      {
        patron: "leyes/{numero}.json",
        entradas: (p) => leyesDelPeriodo(p).map((l) => ({ parametros: { numero: l.numero }, periodos: l.periodos, web: l.url, datos: () => leyCompleta(l) })),
      },
    ],
  },
  {
    id: "proyectos",
    fuente: "congreso",
    avisos: ["partidoActual", "ausente"],
    archivos: [
      { patron: "proyectos.json", entradas: (p) => uno(p, rutas.proyectos(), () => proyectosDeLey(p).map((x) => resumenDeProyecto(x, p))) },
      {
        patron: "proyectos/{idProyecto}.json",
        entradas: (p) =>
          proyectosDeLey(p).map((x) => ({ parametros: { idProyecto: x.id }, periodos: [p], web: x.ley?.url ?? x.votacion, datos: () => proyectoCompleto(x, p) })),
      },
    ],
  },
  {
    id: "votaciones",
    fuente: "congreso",
    avisos: ["partidoActual", "ausente", "camaras"],
    archivos: [
      { patron: "votaciones.json", entradas: (p) => uno(p, rutas.votaciones(), () => votacionesOrdenadas(p).map((v) => resumenDeVotacion(v, p))) },
      {
        patron: "votaciones/{idVotacion}.json",
        entradas: (p) =>
          votacionesOrdenadas(p).map((v) => ({
            parametros: { idVotacion: v.idVotacion },
            periodos: [p],
            // Solo las votaciones sobre proyectos de ley tienen página propia.
            web: esDeProyectoDeLey(v) ? rutas.votacion(v.idVotacion) : null,
            datos: () => votacionCompleta(v, p),
          })),
      },
    ],
  },
  {
    id: "partidos",
    fuente: "congreso",
    avisos: ["partidoActual", "ausente", "camaras"],
    archivos: [
      {
        patron: "partidos.json",
        entradas: (p) =>
          uno(p, rutas.partidos(), () =>
            perfilesDePartidos(p).map((x) => ({
              textosOficiales: textosOficiales(x),
              _propio: { id: x.id, nombre: x.nombre, sigla: x.sigla, nombreConocido: x.nombreConocido, porCamara: legisladoresPorCamara(x), api: enApi(`partidos/${x.id}.json`) },
            })),
          ),
      },
      {
        patron: "partidos/{id}.json",
        entradas: (p) => perfilesDePartidos(p).map((x) => ({ parametros: { id: x.id }, periodos: [p], web: x.url, datos: () => partidoCompleto(x, p) })),
      },
    ],
  },
  {
    id: "votaciones-nominales-por-legislador",
    fuente: "congreso",
    avisos: ["ausente", "partidoActual", "camaras"],
    archivos: [
      {
        patron: "votaciones-nominales-por-legislador.json",
        entradas: (p) => uno(p, rutas.votacionesNominales(), () => tablaComparativa(p).map((f) => ({ _propio: f }))),
      },
    ],
  },
  {
    id: "estadisticas",
    fuente: "congreso",
    avisos: ["camaras", "partidoActual"],
    archivos: [{ patron: "estadisticas.json", entradas: (p) => uno(p, rutas.estadisticas(), () => estadisticasPrincipales(p)) }],
  },
  {
    id: "sesiones-diputados",
    fuente: "sesionDigital",
    avisos: ["quorum"],
    archivos: [{ patron: "sesiones-diputados.json", entradas: (p) => uno(p, rutas.sesionesSinQuorum(), () => sesionesCompletas(p)) }],
  },
  {
    id: "temas",
    fuente: "congreso",
    avisos: ["temas"],
    archivos: [
      {
        patron: "temas.json",
        entradas: (p) => uno(p, rutas.votosPorTema(), () => temas().filter((t) => t.id !== PENDIENTE).map(({ id, nombre, nombreCorto, definicion }) => ({ _propio: { id, nombre, nombreCorto, definicion } }))),
      },
    ],
  },
  {
    id: "busqueda",
    fuente: "congreso",
    avisos: [],
    archivos: [
      {
        patron: "busqueda/legisladores.json",
        entradas: (p) =>
          uno(p, null, () =>
            busqueda(legisladoresOrdenados(p).map((r) => entradaDeBusqueda(r.slug, r.nombre, r.camara, r.departamento, r.partidoActual, siglaDe(r.partidoActual), partidoUnificado(r.partidoActual)?.nombre, r.bancada))),
          ),
      },
      { patron: "busqueda/leyes.json", entradas: (p) => uno(p, null, () => busqueda(leyesDelPeriodo(p).map((l) => entradaDeBusqueda(l.numero, l.numero, ...l.titulos)))) },
      { patron: "busqueda/proyectos.json", entradas: (p) => uno(p, null, () => busqueda(proyectosDeLey(p).map((x) => entradaDeBusqueda(x.id, x.expediente, x.tituloCompleto)))) },
    ],
  },
];
