// Arma la respuesta de cada tipo de consulta con los datos de la API pública y de calculos.json (#169). El modelo no
// interviene acá: los textos son plantillas y las cifras salen de los archivos. redactar.js los cuenta como una charla. Las lecturas son las del servidor MCP.
import { buscarEnIndice, ErrorDeConsulta, leer, leerTexto, metaDe, normalizar, registrosDeLista, terminos, tramoDeLista } from "../mcp/datos.js";
import { HERRAMIENTAS, OFICIAL, PAGINAS } from "../mcp/herramientas.js";
import { DEPARTAMENTOS_CON_NOMBRE, participacion } from "./extraer.js";
import calculos from "./calculos.json" with { type: "json" };
const SON_LEY = new Set(calculos.sonLey);

/** Elementos que se muestran de cada lista. */
export const MAXIMO = 10;
/** Mínimos para entrar a un ranking: los mismos que usa el sitio (rankings.js y votosDistintos.js). */
export const MINIMO_VOTACIONES = 100;
export const MINIMO_COMPARABLES = 50;

const AVISO_AUSENTE = "AUSENTE significa que no registró su voto en esa votación nominal. No indica si estuvo en la sesión.";
const AVISO_PARTIDO = "El partido de cada legislador es el que tiene hoy, sin historial.";
const AVISO_GENERO = "Los registros no distinguen entre mujeres y hombres: la lista incluye a todas las personas.";
const deMujeres = (pregunta) => /\b(senadoras|senadora|diputadas|diputada|legisladoras|legisladora)\b/.test(normalizar(pregunta)) && !/\b(o|y) (senador|diputad|legislador)/.test(normalizar(pregunta));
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
const parte = (a, b) => pct(Math.round((1000 * a) / b) / 10);
/** Barra de 0 a 100: la parte del mayor de la lista. */
const conBarras = (elementos, valor) => {
  const mayor = Math.max(1, ...elementos.map(valor));
  return elementos.map((x) => ({ ...x, barra: Math.round((100 * valor(x)) / mayor) }));
};
/** Siglas que en los títulos oficiales suelen ir con el nombre completo. */
const SIGLAS = { ips: "instituto prevision social", ande: "administracion nacional electricidad", mec: "ministerio educacion", mopc: "ministerio obras publicas", iva: "impuesto valor agregado", essap: "empresa servicios sanitarios", inan: "instituto alimentacion nutricion" };
const PEDIDOS_DE_FICHA = [[/\b(sueldo|salario|dieta|gana|cobra|percibe)\b/, /salari/], [/\bviaj/, /viaje/], [/\b(sesiones|asist\w*)\b/, /sesion/], [/\b(parecid|similar|coincid)/, /coincid|parecid/], [/\bpartido\b/, /^partido$/], [/\bleyes\b/, /leyes/]];
const MAXIMO_RELACIONADOS = 60;
const AVISO_APROXIMADO = "Se busca en los títulos oficiales, no en el texto completo: puede faltar o sobrar alguno.";
const deLaCamara = (i) => calculos.camaras[i];
const nombresDeAutores = (id) => {
  const l = (calculos.autores[id] ?? []).map((i) => calculos.nombres[i]);
  return l.length ? `Presentado por ${l.slice(0, 3).join(", ")}${l.length > 3 ? ` y ${l.length - 3} más` : ""}` : null;
};
/** Tema de la clasificación del sitio que coincide con lo pedido: "salud" → salud. */
export function temaDe(texto) {
  const p = terminos(String(texto ?? "").replace(/\bmedio ambiente\b/i, "ambiente"));
  if (!p.length || p.length > 3) return undefined;
  return Object.entries(calculos.temas).find(([, t]) => {
    const n = normalizar(`${t.nombre} ${t.corto}`).split(" ");
    return p.every((x) => n.some((y) => y.slice(0, 5) === x.slice(0, 5) && Math.abs(x.length - y.length) <= 3));
  })?.[0];
}

/**
 * Identificadores de los títulos con todas las palabras, por su comienzo y sin el plural. Mira solo donde está la más
 * larga, sin interpretar el archivo: una búsqueda aproximada son varias seguidas y el plan gratuito da poco tiempo.
 */
export function idsCon(indice, palabras) {
  const raices = palabras.map((p) => (p.length > 5 ? p.replace(/(es|s)$/, "") : p)).sort((a, b) => b.length - a.length);
  const ids = [];
  if (!raices.length) return ids;
  for (let i = indice.indexOf(raices[0]); i >= 0; ) {
    const desde = indice.lastIndexOf('"palabras":"', i);
    const hasta = indice.indexOf('"', i);
    const titulo = desde >= 0 ? ` ${indice.slice(desde + 12, hasta)}` : "";
    if (raices.every((r) => titulo.includes(` ${r}`))) ids.push(parseInt(indice.slice(indice.lastIndexOf('"id":', desde) + 5), 10));
    // Una vez visto un título, se sigue en el próximo.
    i = titulo.includes(` ${raices[0]}`) ? indice.indexOf(raices[0], hasta) : indice.indexOf(raices[0], i + 1);
  }
  return [...new Set(ids)];
}

/**
 * Busca por título: { exactos, relacionados }, dos listas de identificadores. Los exactos tienen todas las palabras
 * (o las de la sigla); los relacionados, las de alguna expresión parecida que propuso el modelo.
 */
async function buscarPorTitulo(ctx, conjunto, texto, relacionadas = []) {
  const indice = await leerTexto(ctx, `busqueda/${conjunto}.json`);
  const con = (t) => idsCon(indice, terminos(t));
  const exactos = [...new Set([...con(texto), ...(SIGLAS[normalizar(texto)] ? con(SIGLAS[normalizar(texto)]) : [])])];
  const cuenta = new Map();
  for (const t of relacionadas) {
    const ids = con(t);
    // Una expresión que está en muchos títulos ("presupuesto") no dice nada sobre lo que se preguntó.
    if (ids.length <= MAXIMO_RELACIONADOS) for (const id of ids) if (!exactos.includes(id)) cuenta.set(id, (cuenta.get(id) ?? 0) + 1);
  }
  // Si nada se parece y el tema tiene tres palabras o más, sirven los títulos a los que les falta una ("gasto público").
  const p = terminos(texto);
  if (!exactos.length && !cuenta.size && p.length > 2) {
    for (const falta of p) {
      const ids = idsCon(indice, p.filter((x) => x !== falta));
      if (ids.length <= MAXIMO_RELACIONADOS) for (const id of ids) cuenta.set(id, 1);
    }
  }
  return { exactos, relacionados: [...cuenta].sort((a, b) => b[1] - a[1]).map(([id]) => id) };
}
const fecha = (iso) => iso.split("-").reverse().join("/");
/** "en 2025", "entre el 01/03/2025 y el 31/03/2025". */
function periodo({ desde, hasta }) {
  if (!desde && !hasta) return "";
  if (desde?.endsWith("-01-01") && hasta?.endsWith("-12-31")) return desde.slice(0, 4) === hasta.slice(0, 4) ? ` en ${desde.slice(0, 4)}` : ` entre ${desde.slice(0, 4)} y ${hasta.slice(0, 4)}`;
  return desde && hasta ? ` entre el ${fecha(desde)} y el ${fecha(hasta)}` : desde ? ` desde el ${fecha(desde)}` : ` hasta el ${fecha(hasta)}`;
}
const sobre = (texto) => (texto ? ` sobre “${texto}”` : "");

/** Cifras de detalle que solo cambian cómo se muestra la respuesta, no qué se consulta. */
/** Si pide a los que tienen menos ausencias, abstenciones o votos distintos. "Quién va menos a votar" pide lo contrario: más ausencias. */
export function quiereMenos(pregunta) {
  const va = participacion(pregunta);
  return va ? va === "mas" : /\b(menos|menor|casi nunca|nunca|mas presentes?)\b/.test(normalizar(pregunta));
}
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
    case "proyectos_de_legislador":
      return `Proyectos de ley${d.aprobados ? " que ya son ley" : ""} de ${quien}${sobre(d.texto)}`;
    case "autores_por_tema":
      return `Quiénes presentaron proyectos${d.aprobados ? " que ya son ley" : " de ley"}${sobre(d.texto)}${cam ? ` en la ${cam[1]}` : ""}`;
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
    case "asunto":
      return `Pregunta sobre ${calculos.asuntos[d.asunto].que}`;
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

/** Lo más parecido cuando ningún título tiene las palabras pedidas. */
async function relacionadosDe(ctx, conjunto, d, relacionadas, elemento) {
  const { exactos, relacionados } = await buscarPorTitulo(ctx, conjunto, d.texto, relacionadas);
  const ids = [...exactos, ...relacionados];
  if (!ids.length) return null;
  const clave = conjunto === "leyes" ? "fechaSancion" : "fechaIngreso";
  const { total, registros } = enPeriodo(await leerTexto(ctx, `${conjunto}.json`), clave, d, ids, (id) => `/api/v1/${conjunto}/${id}.json`);
  if (!total) return null;
  const que = conjunto === "leyes" ? plural(total, "ley", "leyes") : plural(total, "proyecto de ley", "proyectos de ley");
  return { fija: !exactos.length, resumen: exactos.length ? `${que} sobre “${d.texto}”.` : `Ningún título dice “${d.texto}”, pero encontré ${que} que ${total === 1 ? "podría" : "podrían"} tener relación. Es una búsqueda aproximada.`, listas: [lista(exactos.length ? "Resultados" : "Podrían estar relacionados", total, registros.map(elemento))], avisos: [AVISO_APROXIMADO] };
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
const elementoProyecto = (ctx) => (r) => ({ titulo: r.expedienteCamara, detalle: titulo(r), fecha: r.fechaIngresoExpediente, estado: r.estadoProyecto, autores: nombresDeAutores(r.idProyecto), enlace: r._propio.ley ? ctx.web(RUTAS.ley(r._propio.ley)) : OFICIAL.proyecto(r.idProyecto) });

const totales = (v) => `SI: ${v.totalSI} · NO: ${v.totalNO} · Abstención o blanco: ${v.totalAbstencion} · No vota: ${v.totalNoVota} · Ausente: ${v.totalAusente}`;
const elementoVotacion = (ctx, tipo) => (v) => ({
  titulo: `${nombreDeCamara(v.camaraTramite)}: ${v.resultadoTramite ?? "sin resultado publicado"}`,
  detalle: `${titulo(v)} (${v.descripcionEtapa})`,
  cifras: totales(v),
  fecha: v.fechaTramite,
  enlace: (v.proyecto?.tipoProyecto ?? tipo) === "PROYECTO DE LEY" ? ctx.web(RUTAS.votacion(v.idVotacion)) : OFICIAL.votacion(v.idVotacion),
});

/** Salario, viajes, asistencia y parecidos de una persona: los mismos cálculos que su ficha en el sitio. */
function deCalculos(slug, p) {
  const c = calculos.personas[slug] ?? {};
  const cerca = calculos.cercanos[slug] ?? [];
  const deDiputados = /DIPUTADOS/.test(p.camaraParlamentario);
  return [
    { etiqueta: "Salario mensual presupuestado", valor: c.salario?.[0] && `${c.salario[0]} (${c.salario[1]})` },
    { etiqueta: "Salario acumulado", valor: c.salario && `${c.salario[2]} (de ${c.salario[3]} a ${c.salario[4]})` },
    { etiqueta: "Viajes oficiales publicados por su cámara", valor: num(c.viajes ?? 0) },
    { etiqueta: deDiputados ? "Presente en sesiones que comenzaron" : "Presente en sesiones, según las actas", valor: c.asistencia ? `${c.asistencia[0]} de ${c.asistencia[1]} (${parte(...c.asistencia)})` : null },
    { etiqueta: "Quienes votan más parecido", valor: cerca.length ? cerca.map(([n, s, a, b]) => `${n} (${s}), ${parte(a, b)}`).join("; ") : null },
    { etiqueta: "Palabras que usa más que el resto en las sesiones", valor: c.palabras?.join(", ") },
  ];
}

/** Si el asunto tiene variantes, contesta por partido, por legislador o por los dos, según lo que se preguntó. El texto es del programa. */
function segunLaPregunta(a, pregunta) {
  if (!a.variantes) return a;
  const n = normalizar(pregunta);
  const lado = quiereMenos(pregunta) ? "menos" : "mas";
  const partidos = /\b(partidos?|bancadas?|movimientos?)\b/.test(n);
  const personas = /\b(legislador|senador|diputad|parlamentari|congresista)/.test(n) || (!partidos && /\bquien(es)?\b/.test(n));
  if (!partidos && !personas) return a;
  const { [lado]: listas } = a.variantes.listas;
  const porPartido = a.listas.slice(2);
  return {
    ...a,
    fija: true,
    frase: [partidos && a.variantes.partidos[lado], personas && (partidos ? a.variantes.personas[lado] : a.variantes.personas[lado].replace(" lo apoyaron", " apoyaron al Ejecutivo"))].filter(Boolean).join(" "),
    listas: partidos ? [...porPartido, ...(personas ? listas : []), ...a.listas.slice(0, 2)] : [...listas, ...a.listas.slice(0, 2), ...porPartido],
  };
}

const RESPUESTAS = {
  async asunto(ctx, { asunto }, pregunta) {
    const a = segunLaPregunta(calculos.asuntos[asunto], pregunta);
    const { meta } = await leer(ctx, "estadisticas.json");
    const url = (e) => (e ? ctx.web(e) : null);
    return {
      meta: a.fuente ? { ...meta, cita: `Origen de los datos: ${a.fuente}`, actualizado: calculos.actualizado } : meta,
      hechos: a.frase ? [a.frase, ...a.datos] : a.datos,
      fija: a.fija,
      frase: a.frase ?? a.datos.slice(0, a.listas.length ? 1 : 3).join(" "),
      listas: a.listas.map((l) => ({ ...l, elementos: l.elementos.map((x) => ({ ...x, enlace: url(x.enlace) })) })),
      enlace: url(a.enlace),
      avisos: a.avisos,
      seguir: a.seguir,
    };
  },

  async proyectos_de_legislador(ctx, d, _, relacionadas) {
    const { meta, datos } = await leer(ctx, `legisladores/${d.persona}/proyectos.json`);
    const nombre = await nombreDe(ctx, "legisladores", d.persona);
    const todos = datos.periodos[0]?.proyectos ?? [];
    const enlace = ctx.web(`${RUTAS.legislador(d.persona)}expedientes/`);
    const elemento = (x) => ({ titulo: x.expedienteCamara, detalle: x._propio.tituloCorto, fecha: x.fechaIngresoExpediente, estado: x.estadoProyecto, enlace: OFICIAL.proyecto(x.idProyecto) });
    const total = `Figura como autor de ${plural(todos.length, "proyecto de ley", "proyectos de ley")} en total.`;
    const seguir = [`¿Quién es ${nombre}?`, ...(d.texto ? [`¿Quiénes presentaron proyectos sobre ${d.texto}?`, `¿Qué proyectos presentó ${nombre}?`] : [])];
    if (!d.texto) {
      if (!todos.length) return { meta, ...vacio(`${nombre} no figura como autor de ningún proyecto de ley del período.`, enlace), seguir };
      const son = todos.filter((x) => x.estadoProyecto === "PUBLICADO").length;
      return { meta, seguir, resumen: `${nombre} figura como autor de ${plural(todos.length, "proyecto de ley", "proyectos de ley")}. Ya son ley: ${son} (${parte(son, todos.length)}).`, listas: [d.aprobados && son ? lista("Los que ya son ley, del más reciente al más antiguo", son, todos.filter((x) => x.estadoProyecto === "PUBLICADO").slice(0, MAXIMO).map(elemento)) : lista("Del más reciente al más antiguo", todos.length, todos.slice(0, MAXIMO).map(elemento))], enlace };
    }
    const { exactos, relacionados } = await buscarPorTitulo(ctx, "proyectos", d.texto, relacionadas);
    const tema = temaDe(d.texto);
    const suyos = todos.filter((x) => exactos.includes(x.idProyecto));
    const cerca = todos.filter((x) => relacionados.includes(x.idProyecto) && !suyos.includes(x));
    const listas = [...(suyos.length ? [lista(`Sobre “${d.texto}”`, suyos.length, suyos.slice(0, MAXIMO).map(elemento))] : []), ...(cerca.length ? [lista("Relacionados (aproximado)", cerca.length, cerca.slice(0, 5).map(elemento))] : [])];
    const resumen = suyos.length
      ? `Sí: ${nombre} figura como autor de ${plural(suyos.length, "proyecto de ley", "proyectos de ley")} sobre “${d.texto}”. ${total}`
      : `No: ${nombre} no figura como autor de ningún proyecto de ley con “${d.texto}” en el título.${cerca.length ? ` Hay ${cerca.length} que podrían estar relacionados; es una búsqueda aproximada.` : ""} ${total}`;
    return { meta, resumen, listas, enlace, avisos: [AVISO_APROXIMADO], seguir: tema ? [...seguir, `¿Quién presentó más proyectos sobre ${calculos.temas[tema].corto}?`] : seguir };
  },

  async autores_por_tema(ctx, d, _, relacionadas) {
    const id = temaDe(d.texto);
    const enlace = ctx.web(RUTAS.proyectos);
    const camaras = Object.entries(CAMARAS).filter(([k]) => !d.camara || k === d.camara);
    const persona = ([i, n], total) => ({ titulo: calculos.nombres[i], cifras: `${plural(n, "proyecto", "proyectos")} (${total === 1 ? "el único" : `${parte(n, total)} de los ${total}`})`, n, enlace: ctx.web(RUTAS.legislador(calculos.slugs[i])) });
    const armar = (l) => conBarras(l, (x) => x.n).map(({ n, ...x }) => x);
    const cuales = d.aprobados ? "que ya son ley " : "";
    if (id) {
      const t = { ...calculos.temas[id], ...(d.aprobados ? calculos.temas[id].aprobados : {}) };
      const { meta } = await leer(ctx, "estadisticas.json");
      const listas = camaras.map(([k, [, , nombre]]) => lista(`${nombre} con más proyectos ${cuales}sobre ${t.nombre}`, t[k].length, armar(t[k].map((x) => persona(x, t.proyectos)))));
      return {
        meta,
        resumen: `Hay ${num(t.proyectos)} proyectos ${cuales || "de ley "}sobre ${t.nombre}. ${listas.filter((l) => l.total).map((l) => `En ${l.titulo.split(" ")[0]}, ${l.elementos[0].titulo} es quien figura como autor de más: ${l.elementos[0].cifras}.`).join(" ")}`,
        listas,
        enlace: ctx.web(`${RUTAS.proyectos}?tema=${id}`),
        avisos: ["Los temas son una clasificación de Congreso Abierto. Un proyecto con varios autores cuenta para cada uno."],
        seguir: [`proyectos sobre ${t.corto}`, "¿Quién presentó más proyectos?"],
      };
    }
    let { exactos, relacionados } = await buscarPorTitulo(ctx, "proyectos", d.texto, relacionadas);
    if (d.aprobados) [exactos, relacionados] = [exactos, relacionados].map((l) => l.filter((p) => SON_LEY.has(p)));
    const aproximado = exactos.length < 3;
    const ids = aproximado ? [...exactos, ...relacionados] : exactos;
    const crudo = await leerTexto(ctx, "proyectos.json");
    const meta = metaDe(crudo);
    if (!ids.length) return { meta, ...vacio(`No encontré ningún proyecto ${d.aprobados ? "que ya sea ley " : "de ley "}con “${d.texto}” ni palabras parecidas en el título.`, enlace) };
    const cuenta = {};
    for (const p of ids) for (const i of calculos.autores[p] ?? []) cuenta[i] = (cuenta[i] ?? 0) + 1;
    const orden = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
    const listas = camaras.flatMap(([k, [, , nombre]]) => {
      const l = orden.filter(([i]) => deLaCamara(i) === k);
      return l.length ? [lista(`${nombre} que los presentaron`, l.length, armar(l.slice(0, 8).map((x) => persona(x, ids.length))))] : [];
    });
    const registros = registrosDeLista(crudo, ids.slice(0, MAXIMO).map((p) => `/api/v1/proyectos/${p}.json`));
    listas.push(lista(aproximado ? "Proyectos que podrían estar relacionados" : "Proyectos", ids.length, registros.map(elementoProyecto(ctx))));
    return {
      meta,
      fija: aproximado,
      resumen: `${aproximado ? "Resultado aproximado: encontré" : "Encontré"} ${plural(ids.length, "proyecto", "proyectos")} ${d.aprobados ? (ids.length === 1 ? "que ya es ley" : "que ya son ley") : "de ley"} ${aproximado ? `${d.aprobados ? "y " : ""}` : ""}${aproximado ? `que ${ids.length === 1 ? "podría" : "podrían"} tratar de “${d.texto}”` : `sobre “${d.texto}”`}. ${listas.slice(0, -1).map((l) => `En ${l.titulo.split(" ")[0]}, quien figura en más es ${l.elementos[0].titulo}, con ${l.elementos[0].cifras}.`).join(" ")}`,
      listas,
      enlace,
      avisos: [AVISO_APROXIMADO],
      seguir: [`proyectos sobre ${d.texto}`, "¿Quién presentó más proyectos?"],
    };
  },

  async votos_de_legislador(ctx, d) {
    const votos = HERRAMIENTAS.find((h) => h.name === "votos_de_legislador");
    const r = JSON.parse(await votos.ejecutar(ctx, { legislador: d.persona, sentido: d.sentido, texto: d.ley ?? d.texto, fechaDesde: d.desde, fechaHasta: d.hasta, desde: 0, limite: MAXIMO }));
    const { total, cantidadPorSentido } = r._propio;
    const enlace = ctx.web(RUTAS.legislador(d.persona));
    const meta = { cita: r.fuente.cita, actualizado: r.fuente.actualizado, licencia: { nombre: r.fuente.licencia } };
    if (!total) return { meta, ...vacio("No figura ninguna votación nominal con esos datos.", enlace), avisos: [AVISO_AUSENTE] };
    const partes = Object.entries(cantidadPorSentido).map(([s, n]) => `${s}: ${num(n)}`);
    // Sin redacción del modelo: un "SI" mal contado dice lo contrario de lo que votó una persona.
    const nombre = calculos.nombres[calculos.slugs.indexOf(d.persona)] ?? "";
    const frase = total <= 3
      ? `${nombre ? `${nombre}: ` : ""}${r.votos.map((v) => `el ${v.fechaTramite} figura ${v.sentidoVotacion ?? "sin dato"}`).join("; ")}.`
      : `${nombre ? `${nombre} figura` : "Figura"} en ${num(total)} votaciones nominales: ${Object.entries(cantidadPorSentido).map(([s, n]) => `${s} en ${num(n)} (${parte(n, total)})`).join(", ")}.`;
    return {
      meta,
      fija: true,
      frase,
      resumen: `${plural(total, "votación nominal", "votaciones nominales")}. ${partes.join(" · ")}.`,
      listas: [lista("De la más reciente a la más antigua", total, r.votos.map((v) => ({ titulo: v.sentidoVotacion ?? "Sin dato", detalle: v._propio.tituloCorto, fecha: v.fechaTramite, enlace: v.enlace })))],
      enlace,
      avisos: [AVISO_AUSENTE, ...(d.texto ? ["El título de cada votación está recortado, así que la búsqueda por tema puede no encontrar todas."] : [])],
    };
  },

  async ficha_de_legislador(ctx, d, pregunta) {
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
      ...deCalculos(d.persona, p),
    ].filter((c) => c.valor);
    // Si el modelo no redacta, la frase igual dice el dato que se preguntó.
    const n = normalizar(pregunta);
    const pedido = PEDIDOS_DE_FICHA.filter(([palabras]) => palabras.test(n)).flatMap(([, etiqueta]) => cifras.filter((c) => etiqueta.test(normalizar(c.etiqueta))));
    return {
      meta,
      frase: pedido.length ? `${p._propio.nombre}. ${pedido.map((c) => `${c.etiqueta}: ${c.valor}.`).join(" ")}` : undefined,
      seguir: [`¿Qué proyectos presentó ${p._propio.nombre}?`, `¿Cómo votó ${p._propio.nombre}?`],
      resumen: `${p._propio.nombre}: ${nombreDeCamara(p.camaraParlamentario)}, ${p._propio.vigente ? "en ejercicio" : "ya no figura en ejercicio"}.`,
      cifras,
      listas: comisiones.length ? [lista(`Comisiones ${actual}`, deAhora.length, deAhora.slice(0, 30).map((c) => ({ titulo: c.nombreComision, enlace: c.appURL })))] : [],
      enlace: ctx.web(RUTAS.legislador(d.persona)),
      avisos: [AVISO_PARTIDO, AVISO_AUSENTE],
    };
  },

  async lista_de_legisladores(ctx, d, pregunta) {
    const { meta, datos } = await leer(ctx, "legisladores.json");
    const son = datos.filter((l) => l._propio.vigente && (!d.camara || l.camaraParlamentario === CAMARAS[d.camara][0]) && (!d.partido || l._propio.partidoUnificado.startsWith(d.partido)) && (!d.departamento || l.departamento === d.departamento));
    const listas = Object.values(CAMARAS).flatMap(([oficial, , nombre]) => {
      const de = son.filter((l) => l.camaraParlamentario === oficial);
      return de.length ? [lista(nombre, de.length, de.map((l) => ({ titulo: l._propio.nombre, detalle: l._propio.partidoActual, enlace: ctx.web(RUTAS.legislador(l._propio.slug)) })))] : [];
    });
    if (!listas.length) return { meta, ...vacio("No figura ningún legislador en ejercicio con esos datos.", ctx.web(RUTAS.legisladores)) };
    const nombrar = (l) => {
      const n = l.elementos.map((x) => x.titulo);
      return l.total <= 6 ? `En ${l.titulo} ${l.total === 1 ? "figura" : "figuran"} ${n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n.at(-1)}` : n[0]}.` : `En ${l.titulo} hay ${num(l.total)}: ${n.slice(0, 3).join(", ")} y ${num(l.total - 3)} más.`;
    };
    return { meta, resumen: `${listas.map((l) => `${l.titulo}: ${num(l.total)}`).join(" · ")}.`, fija: true, frase: listas.map(nombrar).join(" "), listas, enlace: ctx.web(RUTAS.legisladores), avisos: [...(deMujeres(pregunta) ? [AVISO_GENERO] : []), AVISO_PARTIDO, ...(d.camara === "diputados" ? [] : ["La lista de Senadores incluye a los senadores vitalicios."])] };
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

  async buscar_leyes(ctx, d, _, relacionadas) {
    const { meta, total, registros } = await buscarLeyesOProyectos(ctx, "leyes", d);
    const enlace = ctx.web(RUTAS.leyes);
    if (!total && d.texto && relacionadas?.length) {
      const otros = await relacionadosDe(ctx, "leyes", d, relacionadas, elementoLey(ctx));
      if (otros) return { meta, ...otros, enlace };
    }
    if (!total) return { meta, ...vacio(d.texto ? `No figura ninguna ley${sobre(d.texto)}${periodo(d) || " desde el 01/07/2023"}, según las palabras de su título.` : `No figura ninguna ley sancionada${periodo(d)}.`, enlace) };
    return { meta, resumen: d.texto ? `Encontré ${plural(total, "ley", "leyes")}${sobre(d.texto)}${periodo(d)}.` : d.desde || d.hasta ? `${total === 1 ? "Se sancionó 1 ley" : `Se sancionaron ${num(total)} leyes`}${periodo(d)}.` : "Estas son las leyes más recientes.", listas: [lista("De la más reciente a la más antigua", total, registros.map(elementoLey(ctx)))], enlace, avisos: d.texto ? ["Se busca en los títulos, no en el texto completo de las leyes."] : [] };
  },

  async buscar_proyectos(ctx, d, _, relacionadas) {
    const { meta, total, registros } = await buscarLeyesOProyectos(ctx, "proyectos", d.expediente ? { texto: d.expediente } : d);
    const enlace = ctx.web(RUTAS.proyectos);
    if (!total && d.texto && relacionadas?.length) {
      const otros = await relacionadosDe(ctx, "proyectos", d, relacionadas, elementoProyecto(ctx));
      if (otros) return { meta, ...otros, enlace };
    }
    if (!total) return { meta, ...vacio(d.expediente ? "No figura ese expediente entre los proyectos de ley del período." : d.texto ? `No figura ningún proyecto de ley${sobre(d.texto)}${periodo(d)}, según las palabras de su título.` : `No figura ningún proyecto de ley presentado${periodo(d)}.`, enlace) };
    return { meta, resumen: d.texto || d.expediente ? `Encontré ${plural(total, "proyecto de ley", "proyectos de ley")}${sobre(d.texto)}${periodo(d)}.` : d.desde || d.hasta ? `${total === 1 ? "Ingresó 1 proyecto de ley" : `Ingresaron ${num(total)} proyectos de ley`}${periodo(d)}.` : "Estos son los proyectos más recientes.", listas: [lista("Del más reciente al más antiguo", total, registros.map(elementoProyecto(ctx)))], enlace, avisos: d.texto ? ["Se busca en los títulos, no en el texto completo de los proyectos."] : [] };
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
        return { meta: m, elegir: `Hay ${num(total)} leyes con esas palabras en el título. ¿De cuál quieres ver la votación?`, opciones: muestra };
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
      resumen: conocido ? `${plural(son.length, "votación nominal", "votaciones nominales")}.` : elementos.length ? `La votación nominal más reciente es del ${elementos[0].fecha ?? "último registro"}. ${elementos[0].titulo}.` : "No figura ninguna votación nominal.",
      listas: [lista(conocido ? "Votaciones" : "De la más reciente a la más antigua", conocido ? son.length : elementos.length, elementos)],
      enlace,
      avisos: ["Una misma ley puede tener varias votaciones: en general, por artículos y en cada cámara.", AVISO_AUSENTE, ...(d.partido ? [AVISO_PARTIDO] : [])],
    };
  },

  async ficha_de_partido(ctx, d, pregunta) {
    const { meta, datos } = await leer(ctx, `partidos/${d.partido}.json`);
    const p = datos._propio;
    const temas = calculos.asuntos.temas_de_partidos.listas.flatMap((l) => l.elementos.filter((x) => x.enlace === RUTAS.partido(d.partido)).map((x) => `En ${l.titulo}, el tema con más proyectos es ${x.detalle}: ${x.cifras}.`));
    return {
      meta,
      frase: /\btemas?\b|\bocupa/.test(normalizar(pregunta)) && temas.length ? temas.join(" ") : `${p.nombre}: ${p.porCamara.map((c) => `${num(c.legisladoresEnEjercicio)} en ${nombreDeCamara(c.camara)}`).join(" y ")}, en ejercicio.`,
      resumen: `${p.nombre}${p.sigla ? ` (${p.sigla})` : ""}.`,
      cifras: [
        ...p.porCamara.map((c) => ({ etiqueta: `${nombreDeCamara(c.camara)}, en ejercicio`, valor: num(c.legisladoresEnEjercicio) })),
        ...calculos.asuntos.temas_de_partidos.listas.flatMap((l) => l.elementos.filter((x) => x.enlace === RUTAS.partido(d.partido)).map((x) => ({ etiqueta: `Tema con más proyectos en ${l.titulo}`, valor: `${x.detalle}: ${x.cifras}` }))),
      ],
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
      return lista(nombre, son.length, son.slice(0, MAXIMO).map((x) => ({ barra: Math.round(x[m.porcentaje]), titulo: x.nombre, detalle: x.partido, cifras: `${num(x[m.cantidad])} de ${num(x[m.total])} votaciones (${pct(x[m.porcentaje])})`, enlace: ctx.web(RUTAS.legislador(x.slug)) })));
    });
    return { meta, resumen: `${listas.map((l) => (l.elementos[0] ? `En ${l.titulo}, quien tiene ${signo === 1 ? "menos" : "más"} ${m.nombre} es ${l.elementos[0].titulo}: ${l.elementos[0].cifras}.` : "")).join(" ")}`,
      seguir: ["¿Quiénes votan más distinto a su partido?", "¿Quiénes faltan más a votar?", "¿Qué diputado faltó más a las sesiones?"], listas, enlace: ctx.web(RUTAS.ranking), avisos: [...(deMujeres(pregunta) ? [AVISO_GENERO] : []), `Incluye a quienes están en ejercicio y tienen al menos ${m.minimo} votaciones para calcularlo.`, ...(d.metrica === "ausente" ? [AVISO_AUSENTE] : []), ...(d.camara ? [] : [AVISO_CAMARAS])] };
  },

  async sesiones_sin_quorum(ctx) {
    const { meta, datos } = await leer(ctx, "sesiones-diputados.json");
    const sin = datos.sesiones.filter((s) => /qu[oó]rum/i.test(s._propio.estado)).sort((a, b) => b._propio.fecha.localeCompare(a._propio.fecha));
    return {
      meta,
      resumen: `En Diputados, ${num(sin.length)} de ${num(datos.sesiones.length)} sesiones (${parte(sin.length, datos.sesiones.length)}) no comenzaron o se levantaron por falta de quórum, entre el ${datos._propio.desde} y el ${datos._propio.hasta}.`,
      cifras: datos._propio.porTipo.flatMap((t) => [
        { etiqueta: `${t.tipo}: sin quórum al inicio`, valor: `${num(t.sinQuorumAlInicio)} de ${num(t.total)}` },
        { etiqueta: `${t.tipo}: levantadas por falta de quórum`, valor: `${num(t.levantadasPorFaltaDeQuorum)} de ${num(t.total)}` },
      ]),
      listas: [lista("De la más reciente a la más antigua", sin.length, sin.slice(0, MAXIMO).map((s) => ({ titulo: s.titulo, detalle: s._propio.estado, fecha: fecha(s._propio.fecha), enlace: s.url })))],
      enlace: ctx.web(RUTAS.sesiones),
      avisos: ["Son las de la Cámara de Diputados, desde el 22/01/2025. El Senado se cuenta aparte."],
      seguir: ["¿Cuántas sesiones del Senado se levantaron por falta de quórum?"],
    };
  },
};

/** Respuesta con datos para una consulta ya interpretada. */
export async function responder(ctx, consulta, pregunta) {
  const completo = { ...ctx, web: (ruta) => new URL(ruta, ctx.sitio).href };
  try {
    return await RESPUESTAS[consulta.tipo](completo, consulta.datos, pregunta, consulta.relacionadas);
  } catch (e) {
    // Un número de ley que no existe: no es una falla.
    if (e instanceof ErrorDeConsulta && consulta.datos.ley && /^No existe/.test(e.message)) {
      return { ...vacio(`La ley ${consulta.datos.ley} no figura entre las sancionadas desde el 01/07/2023, que son las que tiene este sitio.`, completo.web(RUTAS.leyes)) };
    }
    throw e;
  }
}
