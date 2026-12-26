// Arma la respuesta de cada tipo de consulta con los datos de la API pública (#169). El modelo no interviene acá:
// los textos son plantillas y las cifras salen de los archivos. Las lecturas son las del servidor MCP.
import { buscarEnIndice, ErrorDeConsulta, leer, leerTexto, metaDe, normalizar, registrosDeLista, terminos, tramoDeLista } from "../mcp/datos.js";
import { HERRAMIENTAS, OFICIAL, PAGINAS } from "../mcp/herramientas.js";
import { DEPARTAMENTOS_CON_NOMBRE } from "./extraer.js";

/** Elementos que se muestran de cada lista. */
export const MAXIMO = 10;
/** Mínimos para entrar a un ranking: los mismos que usa el sitio (rankings.js y votosDistintos.js). */
export const MINIMO_VOTACIONES = 100;
export const MINIMO_COMPARABLES = 50;

const AVISO_AUSENTE = "AUSENTE significa que no registró su voto en esa votación nominal. No indica si estuvo en la sesión.";
const AVISO_PARTIDO = "El partido es el actual, sin historial.";
const AVISO_CAMARAS = "Las cifras de Senadores y de Diputados no se suman.";
const RUTAS = { ...PAGINAS, partido: (id) => `/partidos/${id}/`, estadisticas: "/estadisticas/", sesiones: "/sesiones-sin-quorum/", ranking: "/legisladores/votaciones-nominales/", votaciones: "/votaciones/" };

const CAMARAS = { senadores: ["CAMARA DE SENADORES", "Cámara de Senadores", "Senadores"], diputados: ["CAMARA DE DIPUTADOS", "Cámara de Diputados", "Diputados"] };
const nombreDeCamara = (oficial) => Object.values(CAMARAS).find(([o]) => o === oficial)?.[1] ?? oficial;
const SENTIDOS = { SI: "a favor", NO: "en contra", "ABSTENCIÓN/BLANCO": "de abstención o en blanco", AUSENTE: "en que figura AUSENTE" };
const METRICAS = {
  ausente: { nombre: "ausencias en votaciones nominales", cantidad: "ausente", total: "votacionesEnSuLista", porcentaje: "porcentajeAusente", minimo: MINIMO_VOTACIONES },
  abstencion: { nombre: "abstenciones o votos en blanco", cantidad: "abstencionBlanco", total: "votacionesEnSuLista", porcentaje: "porcentajeAbstencionBlanco", minimo: MINIMO_VOTACIONES },
  partido: { nombre: "votos distintos a la mayoría de su partido", cantidad: "distintasPartido", total: "votacionesComparablesPartido", porcentaje: "porcentajeDistintasPartido", minimo: MINIMO_COMPARABLES },
  bancada: { nombre: "votos distintos a la mayoría de su bancada", cantidad: "distintasBancada", total: "votacionesComparablesBancada", porcentaje: "porcentajeDistintasBancada", minimo: MINIMO_COMPARABLES },
};

const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const pct = (n) => `${String(n).replace(".", ",")} %`;
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
const fecha = (iso) => iso.split("-").reverse().join("/");
/** "en 2025", "entre el 01/03/2025 y el 31/03/2025". */
function periodo({ desde, hasta }) {
  if (!desde && !hasta) return "";
  if (desde?.endsWith("-01-01") && hasta?.endsWith("-12-31")) return desde.slice(0, 4) === hasta.slice(0, 4) ? ` en ${desde.slice(0, 4)}` : ` entre ${desde.slice(0, 4)} y ${hasta.slice(0, 4)}`;
  return desde && hasta ? ` entre el ${fecha(desde)} y el ${fecha(hasta)}` : desde ? ` desde el ${fecha(desde)}` : ` hasta el ${fecha(hasta)}`;
}
const sobre = (texto) => (texto ? ` sobre “${texto}”` : "");

/** Cifras de detalle que solo cambian cómo se muestra la respuesta, no qué se consulta. */
const quiereMenos = (pregunta) => /\b(menos|menor|casi nunca|nunca|mas presentes?)\b/.test(normalizar(pregunta));
const quiereBancada = (pregunta) => /\bbancadas?\b/.test(normalizar(pregunta));

async function nombreDe(ctx, conjunto, id) {
  const { datos } = await leer(ctx, `${conjunto}.json`);
  const r = datos.find((x) => (x._propio.slug ?? x._propio.id) === id);
  return r?._propio.nombre ?? id;
}
const nombrePartido = (ctx, id) => (id ? nombreDe(ctx, "partidos", id) : undefined);

/** Qué se entendió, en palabras. Va en toda respuesta con datos, para que un error de interpretación se note. */
export async function describir(ctx, { tipo, datos: d }, pregunta) {
  const cam = d.camara && CAMARAS[d.camara];
  const [quien, partido] = await Promise.all([d.persona && nombreDe(ctx, "legisladores", d.persona), nombrePartido(ctx, d.partido)]);
  switch (tipo) {
    case "votos_de_legislador":
      return `Votos${d.sentido ? ` ${SENTIDOS[d.sentido]}` : ""} de ${quien}${d.ley ? ` en la ley ${d.ley}` : sobre(d.texto)}${periodo(d)}`;
    case "ficha_de_legislador":
      return `Ficha de ${quien}`;
    case "lista_de_legisladores": {
      const lugar = DEPARTAMENTOS_CON_NOMBRE[d.departamento];
      return `${cam?.[2] ?? "Legisladores"}${partido ? ` de ${partido}` : ""}${lugar ? ` por ${lugar}` : ""} en ejercicio`;
    }
    case "ficha_de_ley":
      return `Ley ${d.ley}`;
    case "buscar_leyes":
      return `${d.texto || d.desde || d.hasta ? "Leyes sancionadas" : "Últimas leyes sancionadas"}${sobre(d.texto)}${periodo(d)}`;
    case "buscar_proyectos":
      return d.expediente ? `Expediente ${d.expediente}` : `${d.texto || d.desde || d.hasta ? "Proyectos de ley" : "Últimos proyectos de ley"}${sobre(d.texto)}${d.desde || d.hasta ? `, presentados${periodo(d)}` : ""}`;
    case "resultado_de_votacion":
      return `${d.ley ? `Votaciones nominales de la ley ${d.ley}` : d.texto ? `Votaciones nominales${sobre(d.texto)}` : "Últimas votaciones nominales"}${cam ? ` en la ${cam[1]}` : ""}${partido ? `: votos de ${partido}` : ""}`;
    case "ficha_de_partido":
      return `Ficha de ${partido}`;
    case "ranking_de_legisladores":
      return `Legisladores con ${quiereMenos(pregunta) ? "menos" : "más"} ${METRICAS[d.metrica === "distinto" ? (quiereBancada(pregunta) ? "bancada" : "partido") : d.metrica].nombre}${cam ? ` en la ${cam[1]}` : ", por cámara"}`;
    case "estadisticas":
      return "Cifras generales del Congreso desde el 01/07/2023";
    case "sesiones_sin_quorum":
      return "Sesiones de la Cámara de Diputados sin quórum";
  }
  return undefined;
}

/** Título de un registro: el resumido por el proyecto a partir del oficial. */
const titulo = (r) => r._propio.tituloCorto;
const vacio = (resumen, enlace) => ({ resumen, listas: [], enlace });
const lista = (tituloLista, total, elementos) => ({ titulo: tituloLista, total, elementos });

/** Registros de un listado que caen en un período, sin interpretar los demás. `clave`: fecha AAAA-MM-DD de _propio. */
function enPeriodo(crudo, clave, d, ids, direccion) {
  const dentro = (f) => f && (!d.desde || f >= d.desde) && (!d.hasta || f <= d.hasta);
  if (ids) {
    const registros = registrosDeLista(crudo, ids.slice(0, 400).map(direccion));
    const buenos = d.desde || d.hasta ? registros.filter((r) => dentro(r._propio[clave])) : registros;
    return { total: d.desde || d.hasta ? buenos.length : ids.length, registros: buenos.slice(0, MAXIMO) };
  }
  if (!d.desde && !d.hasta) {
    const { total, elementos } = tramoDeLista(crudo, 0, MAXIMO);
    return { total, registros: elementos };
  }
  // Primero se cuentan las fechas en el texto; después se leen solo los registros que se muestran.
  const direcciones = [];
  const regla = new RegExp(`"${clave}":"(\\d{4}-\\d\\d-\\d\\d)"`, "g");
  let total = 0;
  for (let m; (m = regla.exec(crudo)); ) {
    if (!dentro(m[1]) || ++total > MAXIMO) continue;
    const i = crudo.indexOf('"api":"', m.index) + 7;
    direcciones.push(crudo.slice(i, crudo.indexOf('"', i)));
  }
  return { total, registros: registrosDeLista(crudo, direcciones) };
}

async function buscarLeyesOProyectos(ctx, conjunto, d) {
  const palabras = d.texto ? terminos(d.texto) : [];
  const [crudo, indice] = await Promise.all([leerTexto(ctx, `${conjunto}.json`), palabras.length ? leerTexto(ctx, `busqueda/${conjunto}.json`) : null]);
  // Con una coincidencia parcial se mostraría algo que no se pidió.
  const { ids, parcial } = indice ? buscarEnIndice(indice, palabras) : { ids: null };
  const clave = conjunto === "leyes" ? "fechaSancion" : "fechaIngreso";
  return { meta: metaDe(crudo), ...enPeriodo(crudo, clave, d, parcial ? [] : ids, (id) => `/api/v1/${conjunto}/${id}.json`) };
}
const elementoLey = (ctx) => (r) => ({ titulo: `Ley ${num(r._propio.numeroLey)}`, detalle: titulo(r), fecha: r.fechaSancion, enlace: ctx.web(RUTAS.ley(r._propio.numeroLey)) });
const elementoProyecto = (ctx) => (r) => ({ titulo: r.expedienteCamara, detalle: titulo(r), fecha: r.fechaIngresoExpediente, estado: r.estadoProyecto, enlace: r._propio.ley ? ctx.web(RUTAS.ley(r._propio.ley)) : OFICIAL.proyecto(r.idProyecto) });

const totales = (v) => `SI: ${v.totalSI} · NO: ${v.totalNO} · Abstención o blanco: ${v.totalAbstencion} · No vota: ${v.totalNoVota} · Ausente: ${v.totalAusente}`;
const elementoVotacion = (ctx, tipo) => (v) => ({
  titulo: `${nombreDeCamara(v.camaraTramite)}: ${v.resultadoTramite ?? "sin resultado publicado"}`,
  detalle: `${titulo(v)} (${v.descripcionEtapa})`,
  cifras: totales(v),
  fecha: v.fechaTramite,
  enlace: (v.proyecto?.tipoProyecto ?? tipo) === "PROYECTO DE LEY" ? ctx.web(RUTAS.votacion(v.idVotacion)) : OFICIAL.votacion(v.idVotacion),
});

const RESPUESTAS = {
  async votos_de_legislador(ctx, d) {
    const votos = HERRAMIENTAS.find((h) => h.name === "votos_de_legislador");
    const r = JSON.parse(await votos.ejecutar(ctx, { legislador: d.persona, sentido: d.sentido, texto: d.ley ?? d.texto, fechaDesde: d.desde, fechaHasta: d.hasta, desde: 0, limite: MAXIMO }));
    const { total, cantidadPorSentido } = r._propio;
    const enlace = ctx.web(RUTAS.legislador(d.persona));
    const meta = { cita: r.fuente.cita, actualizado: r.fuente.actualizado, licencia: { nombre: r.fuente.licencia } };
    if (!total) return { meta, ...vacio("No figura ninguna votación nominal con esos datos.", enlace), avisos: [AVISO_AUSENTE] };
    const partes = Object.entries(cantidadPorSentido).map(([s, n]) => `${s}: ${num(n)}`);
    return {
      meta,
      resumen: `${plural(total, "votación nominal", "votaciones nominales")}. ${partes.join(" · ")}.`,
      listas: [lista("De la más reciente a la más antigua", total, r.votos.map((v) => ({ titulo: v.sentidoVotacion ?? "Sin dato", detalle: v._propio.tituloCorto, fecha: v.fechaTramite, enlace: v.enlace })))],
      enlace,
      avisos: [AVISO_AUSENTE, ...(d.texto ? ["El título de cada votación está recortado, así que la búsqueda por tema puede no encontrar todas."] : [])],
    };
  },

  async ficha_de_legislador(ctx, d) {
    const { meta, datos } = await leer(ctx, `legisladores/${d.persona}.json`);
    const p = datos.periodos[0];
    const v = p._propio.votacionesNominales;
    const comisiones = [...new Map(p.comisiones.map((c) => [c.nombreComision, c])).values()];
    const actual = p.comisiones.map((c) => c._propio.periodoParlamentario).sort().at(-1);
    const deAhora = [...new Map(p.comisiones.filter((c) => c._propio.periodoParlamentario === actual).map((c) => [c.nombreComision, c])).values()];
    const leyes = p._propio.leyesDeSuAutoria ?? [];
    const cifras = [
      { etiqueta: "Partido", valor: p._propio.partidoActual ?? p.partidoPolitico },
      { etiqueta: "Bancada", valor: p.bancada },
      { etiqueta: "Departamento", valor: p.departamento },
      { etiqueta: "Expedientes presentados", valor: p._propio.expedientesPresentados && num(p._propio.expedientesPresentados.total) },
      { etiqueta: "Leyes de su autoría", valor: num(leyes.length) },
      { etiqueta: "Ausencias en votaciones nominales", valor: v?.votacionesEnSuLista ? `${num(v.ausente)} de ${num(v.votacionesEnSuLista)} (${pct(v.porcentajeAusente)})` : null },
    ].filter((c) => c.valor);
    return {
      meta,
      resumen: `${p._propio.nombre}: ${nombreDeCamara(p.camaraParlamentario)}, ${p._propio.vigente ? "en ejercicio" : "ya no figura en ejercicio"}.`,
      cifras,
      listas: comisiones.length ? [lista(`Comisiones ${actual}`, deAhora.length, deAhora.slice(0, 30).map((c) => ({ titulo: c.nombreComision, enlace: c.appURL })))] : [],
      enlace: ctx.web(RUTAS.legislador(d.persona)),
      avisos: [AVISO_PARTIDO, AVISO_AUSENTE],
    };
  },

  async lista_de_legisladores(ctx, d) {
    const { meta, datos } = await leer(ctx, "legisladores.json");
    const son = datos.filter((l) => l._propio.vigente && (!d.camara || l.camaraParlamentario === CAMARAS[d.camara][0]) && (!d.partido || l._propio.partidoUnificado.startsWith(d.partido)) && (!d.departamento || l.departamento === d.departamento));
    const listas = Object.values(CAMARAS).flatMap(([oficial, , nombre]) => {
      const de = son.filter((l) => l.camaraParlamentario === oficial);
      return de.length ? [lista(nombre, de.length, de.map((l) => ({ titulo: l._propio.nombre, detalle: l._propio.partidoActual, enlace: ctx.web(RUTAS.legislador(l._propio.slug)) })))] : [];
    });
    if (!listas.length) return { meta, ...vacio("No figura ningún legislador en ejercicio con esos datos.", ctx.web(RUTAS.legisladores)) };
    return { meta, resumen: `${listas.map((l) => `${l.titulo}: ${num(l.total)}`).join(" · ")}.`, listas, enlace: ctx.web(RUTAS.legisladores), avisos: [AVISO_PARTIDO, ...(d.camara === "diputados" ? [] : ["La lista de Senadores incluye a los senadores vitalicios."])] };
  },

  async ficha_de_ley(ctx, d) {
    const { meta, datos } = await leer(ctx, `leyes/${d.ley}.json`);
    const r = datos.registros[0];
    const autores = r.autores ?? [];
    return {
      meta,
      resumen: r.proyecto.acapite,
      cifras: [
        { etiqueta: "Fecha de sanción", valor: r.fechaSancion },
        { etiqueta: "Fecha de promulgación", valor: r.fechaPromulgacion },
        { etiqueta: "Iniciativa", valor: r.proyecto.iniciativa },
        { etiqueta: "Origen", valor: nombreDeCamara(r.proyecto.origenProyecto) },
        { etiqueta: "Expediente", valor: r.proyecto.expedienteCamara },
        { etiqueta: "Votaciones nominales", valor: num(r.votaciones?.length ?? 0) },
      ].filter((c) => c.valor),
      listas: autores.length ? [lista("Autores", autores.length, autores.slice(0, 30).map((a) => ({ titulo: `${a.nombres} ${a.apellidos}`, detalle: a.partidoPolitico, enlace: a._propio?.slug ? ctx.web(RUTAS.legislador(a._propio.slug)) : null })))] : [],
      enlace: ctx.web(RUTAS.ley(d.ley)),
      avisos: datos.registros.length > 1 ? ["Esta ley tiene más de un registro oficial. Se muestra el primero; los demás están en su página."] : [],
    };
  },

  async buscar_leyes(ctx, d) {
    const { meta, total, registros } = await buscarLeyesOProyectos(ctx, "leyes", d);
    const enlace = ctx.web(RUTAS.leyes);
    if (!total) return { meta, ...vacio("No figura ninguna ley con esas palabras en el título, entre las sancionadas desde el 01/07/2023.", enlace) };
    return { meta, resumen: `${plural(total, "ley", "leyes")}.`, listas: [lista("De la más reciente a la más antigua", total, registros.map(elementoLey(ctx)))], enlace, avisos: d.texto ? ["Se busca en los títulos, no en el texto completo de las leyes."] : [] };
  },

  async buscar_proyectos(ctx, d) {
    const { meta, total, registros } = await buscarLeyesOProyectos(ctx, "proyectos", d.expediente ? { texto: d.expediente } : d);
    const enlace = ctx.web(RUTAS.proyectos);
    if (!total) return { meta, ...vacio(d.expediente ? "No figura ese expediente entre los proyectos de ley del período." : "No figura ningún proyecto de ley con esas palabras en el título.", enlace) };
    return { meta, resumen: `${plural(total, "proyecto de ley", "proyectos de ley")}.`, listas: [lista("Del más reciente al más antiguo", total, registros.map(elementoProyecto(ctx)))], enlace, avisos: d.texto ? ["Se busca en los títulos, no en el texto completo de los proyectos."] : [] };
  },

  async resultado_de_votacion(ctx, d) {
    const deCamara = (v) => !d.camara || v.camaraTramite === CAMARAS[d.camara][0];
    let { ley } = d;
    let votaciones;
    let meta;
    let enlace;
    if (!ley && d.texto) {
      const { meta: m, total, registros } = await buscarLeyesOProyectos(ctx, "leyes", { texto: d.texto });
      if (total === 1) ley = registros[0]._propio.numeroLey;
      else if (total) {
        const muestra = registros.map((r) => ({ texto: `Ley ${num(r._propio.numeroLey)}: ${titulo(r)}`, pregunta: `¿Cómo se votó la ley ${r._propio.numeroLey}?` }));
        return { meta: m, elegir: `Hay ${num(total)} leyes con esas palabras en el título. ¿De cuál querés ver la votación?`, opciones: muestra };
      } else {
        const p = await buscarLeyesOProyectos(ctx, "proyectos", { texto: d.texto });
        const conVotos = p.registros.filter((r) => r._propio.votacionesNominales);
        if (!conVotos.length) return { meta: p.meta, ...vacio("No figura ninguna votación nominal de una ley o un proyecto con esas palabras en el título.", ctx.web(RUTAS.votaciones)) };
        const { meta: mp, datos } = await leer(ctx, `proyectos/${conVotos[0].idProyecto}.json`);
        [votaciones, meta, enlace] = [datos.votaciones ?? datos.registros?.[0]?.votaciones ?? [], mp, OFICIAL.proyecto(conVotos[0].idProyecto)];
      }
    }
    if (ley) {
      const { meta: m, datos } = await leer(ctx, `leyes/${ley}.json`);
      [votaciones, meta, enlace] = [datos.registros.flatMap((r) => r.votaciones ?? []), m, ctx.web(RUTAS.ley(ley))];
    }
    if (!votaciones) {
      const crudo = await leerTexto(ctx, "votaciones.json");
      [votaciones, meta, enlace] = [tramoDeLista(crudo, 0, d.camara ? 80 : MAXIMO).elementos, metaDe(crudo), ctx.web(RUTAS.votaciones)];
    }
    const son = votaciones.filter(deCamara);
    if (!son.length) return { meta, ...vacio("No figura ninguna votación nominal publicada. Muchas decisiones se toman sin registrar el voto de cada legislador.", enlace), avisos: [] };
    const elementos = son.slice(0, MAXIMO).map(elementoVotacion(ctx, "PROYECTO DE LEY"));
    if (d.partido) {
      const nombre = await nombrePartido(ctx, d.partido);
      await Promise.all(
        elementos.slice(0, 5).map(async (e, i) => {
          const { datos } = await leer(ctx, `votaciones/${son[i].idVotacion}.json`);
          const p = datos._propio.posicionPorPartido?.find((x) => normalizar(nombre).includes(normalizar(x.partidoPolitico)) || normalizar(x.partidoPolitico).includes(normalizar(nombre)));
          e.partido = !p ? `${nombre}: sin legisladores en esta votación` : p.posicion ? `${p.sigla}: ${p.votosEnEsaPosicion} de ${p.votosEmitidos} votos emitidos fueron ${p.posicion}` : `${p.sigla}: ${p.situacion}`;
        }),
      );
    }
    const conocido = Boolean(ley || d.texto);
    return {
      meta,
      resumen: conocido ? `${plural(son.length, "votación nominal", "votaciones nominales")}.` : "Las más recientes.",
      listas: [lista(conocido ? "Votaciones" : "De la más reciente a la más antigua", conocido ? son.length : elementos.length, elementos)],
      enlace,
      avisos: ["Una misma ley puede tener varias votaciones: en general, por artículos y en cada cámara.", AVISO_AUSENTE, ...(d.partido ? [AVISO_PARTIDO] : [])],
    };
  },

  async ficha_de_partido(ctx, d) {
    const { meta, datos } = await leer(ctx, `partidos/${d.partido}.json`);
    const p = datos._propio;
    return {
      meta,
      resumen: `${p.nombre}${p.sigla ? ` (${p.sigla})` : ""}.`,
      cifras: p.porCamara.map((c) => ({ etiqueta: `${nombreDeCamara(c.camara)}, en ejercicio`, valor: num(c.legisladoresEnEjercicio) })),
      listas: Object.values(CAMARAS).flatMap(([oficial, , nombre]) => {
        const de = p.legisladores.filter((l) => l.vigente && l.camara === oficial);
        return de.length ? [lista(nombre, de.length, de.map((l) => ({ titulo: l.nombre, enlace: ctx.web(RUTAS.legislador(l.slug)) })))] : [];
      }),
      enlace: ctx.web(RUTAS.partido(d.partido)),
      avisos: [AVISO_PARTIDO, "En la página del partido están sus votos por tema."],
    };
  },

  async ranking_de_legisladores(ctx, d, pregunta) {
    const { meta, datos } = await leer(ctx, "votaciones-nominales-por-legislador.json");
    const m = METRICAS[d.metrica === "distinto" ? (quiereBancada(pregunta) ? "bancada" : "partido") : d.metrica];
    const signo = quiereMenos(pregunta) ? 1 : -1;
    const listas = Object.entries(CAMARAS).filter(([k]) => !d.camara || k === d.camara).map(([, [oficial, , nombre]]) => {
      const son = datos.map((x) => x._propio).filter((x) => x.camara === oficial && x.vigente && x[m.total] >= m.minimo && x[m.porcentaje] !== null);
      son.sort((a, b) => signo * (a[m.porcentaje] - b[m.porcentaje]) || b[m.total] - a[m.total]);
      return lista(nombre, son.length, son.slice(0, MAXIMO).map((x) => ({ titulo: x.nombre, detalle: x.partido, cifras: `${num(x[m.cantidad])} de ${num(x[m.total])} votaciones (${pct(x[m.porcentaje])})`, enlace: ctx.web(RUTAS.legislador(x.slug)) })));
    });
    return { meta, resumen: "Ordenado por porcentaje de sus votaciones nominales.", listas, enlace: ctx.web(RUTAS.ranking), avisos: [`Incluye a quienes están en ejercicio y tienen al menos ${m.minimo} votaciones para calcularlo.`, ...(d.metrica === "ausente" ? [AVISO_AUSENTE] : []), ...(d.camara ? [] : [AVISO_CAMARAS])] };
  },

  async estadisticas(ctx) {
    const { meta, datos } = await leer(ctx, "estadisticas.json");
    const e = datos._propio;
    const porCamara = (l, f) => l.map((c) => ({ titulo: nombreDeCamara(c.camara), cifras: f(c) }));
    const filas = (l, clave) => l.map((x) => ({ titulo: x[clave] ?? "Sin dato", cifras: num(x.cantidad) }));
    return {
      meta,
      resumen: `${num(e.leyesSancionadas.total)} leyes sancionadas y ${num(e.proyectosDeLey.total)} proyectos de ley.`,
      cifras: [{ etiqueta: "Leyes sancionadas", valor: num(e.leyesSancionadas.total) }, { etiqueta: "Proyectos de ley", valor: num(e.proyectosDeLey.total) }],
      listas: [
        lista("Leyes por año", e.leyesSancionadas.porAnio.length, filas(e.leyesSancionadas.porAnio, "anio")),
        lista("Leyes por iniciativa", e.leyesSancionadas.porIniciativa.length, filas(e.leyesSancionadas.porIniciativa, "texto")),
        lista("Proyectos por estado", e.proyectosDeLey.porEstado.length, filas(e.proyectosDeLey.porEstado, "estadoProyecto")),
        lista("Proyectos presentados por legisladores", 2, porCamara(e.proyectosDeLey.presentadosPorLegisladores, (c) => `${num(c.total)}; son ley ${num(c.ley)}`)),
        lista("Votaciones nominales sobre proyectos de ley", e.votacionesNominalesSobreProyectosDeLey.length, e.votacionesNominalesSobreProyectosDeLey.map((a) => ({ titulo: a.anio, cifras: a.porCamara.map((c) => `${nombreDeCamara(c.camara)}: ${num(c.cantidad)}`).join(" · ") }))),
        ...e.composicion.map((c) => lista(`Bancas en la ${nombreDeCamara(c.camara)}`, c.partidos.length, c.partidos.map((p) => ({ titulo: p.nombre, cifras: num(p.cantidad) })))),
      ],
      enlace: ctx.web(RUTAS.estadisticas),
      avisos: [AVISO_CAMARAS],
    };
  },

  async sesiones_sin_quorum(ctx) {
    const { meta, datos } = await leer(ctx, "sesiones-diputados.json");
    const sin = datos.sesiones.filter((s) => /qu[oó]rum/i.test(s._propio.estado)).sort((a, b) => b._propio.fecha.localeCompare(a._propio.fecha));
    return {
      meta,
      resumen: `${num(sin.length)} de ${num(datos.sesiones.length)} sesiones, entre el ${datos._propio.desde} y el ${datos._propio.hasta}.`,
      cifras: datos._propio.porTipo.flatMap((t) => [
        { etiqueta: `${t.tipo}: sin quórum al inicio`, valor: `${num(t.sinQuorumAlInicio)} de ${num(t.total)}` },
        { etiqueta: `${t.tipo}: levantadas por falta de quórum`, valor: `${num(t.levantadasPorFaltaDeQuorum)} de ${num(t.total)}` },
      ]),
      listas: [lista("De la más reciente a la más antigua", sin.length, sin.slice(0, MAXIMO).map((s) => ({ titulo: s.titulo, detalle: s._propio.estado, fecha: fecha(s._propio.fecha), enlace: s.url })))],
      enlace: ctx.web(RUTAS.sesiones),
      avisos: ["Solo hay datos de la Cámara de Diputados, desde el 22/01/2025."],
    };
  },
};

/** Respuesta con datos para una consulta ya interpretada. */
export async function responder(ctx, consulta, pregunta) {
  const completo = { ...ctx, web: (ruta) => new URL(ruta, ctx.sitio).href };
  try {
    return await RESPUESTAS[consulta.tipo](completo, consulta.datos, pregunta);
  } catch (e) {
    // Un número de ley que no existe: no es una falla.
    if (e instanceof ErrorDeConsulta && consulta.datos.ley && /^No existe/.test(e.message)) {
      return { ...vacio(`La ley ${consulta.datos.ley} no figura entre las sancionadas desde el 01/07/2023, que son las que tiene este sitio.`, completo.web(RUTAS.leyes)) };
    }
    throw e;
  }
}
