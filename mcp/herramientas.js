// Herramientas del servidor MCP: qué se puede consultar y cómo se arma cada respuesta.
// Un conjunto nuevo de la API ya se puede leer con ver_conjuntos y leer_datos, sin tocar este archivo.
import { buscarEnIndice, comparador, ErrorDeConsulta, leer, leerTexto, metaDe, normalizar, registrosDeLista, terminos, tramoDeLista } from "./datos.js";

/** Tope de caracteres por respuesta, para no llenar la conversación. */
export const MAXIMO_RESPUESTA = 60000;
const AUSENTE = 'AUSENTE significa que el legislador no registró su voto en esa votación nominal. No indica si estuvo en la sesión.';

/** Direcciones de las páginas: deben coincidir con sitio/src/lib/rutas.js (lo comprueba sitio/pruebas/unidad/mcp.test.js). */
export const PAGINAS = {
  legislador: (slug) => `/legisladores/${slug}/`,
  ley: (numero) => `/leyes/${numero}/`,
  votacion: (id) => `/votacion/${id}/`,
  legisladores: "/legisladores/",
  leyes: "/leyes/",
  proyectos: "/proyectos/",
  datos: "/datos/",
};
/** Fichas oficiales del Congreso (campo appURL), para lo que no tiene página propia en el sitio. */
export const OFICIAL = {
  proyecto: (id) => `https://silpy.congreso.gov.py/expediente/${id}`,
  votacion: (id) => `https://silpy.congreso.gov.py/votacion/${id}`,
};

const texto = (descripcion) => ({ type: "string", minLength: 1, maxLength: 200, description: descripcion });
const entero = (descripcion, minimum, maximum, porDefecto) => ({ type: "integer", minimum, maximum, default: porDefecto, description: descripcion });
const objeto = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });

/** La cita, la fecha y los avisos que acompañan a toda respuesta. */
function respuesta(ctx, meta, web, resultado, avisos = []) {
  return {
    ...resultado,
    enlace: web ? new URL(web, ctx.sitio).href : (meta.web ?? new URL(PAGINAS.datos, ctx.sitio).href),
    fuente: {
      cita: meta.cita,
      actualizado: meta.actualizado,
      licencia: meta.licencia?.nombre,
      publicadoPor: meta.publicadoPor,
    },
    avisos: [...new Set([...(meta.avisos ?? []), ...avisos])],
  };
}

/** Muestra solo un tramo de las listas que pasan de `limite`, en cualquier nivel, y dice cuáles son. */
export function recortarListas(valor, desde, limite) {
  const listas = [];
  const recorrer = (v, camino) => {
    if (Array.isArray(v)) {
      const larga = v.length > limite;
      if (larga) listas.push({ campo: camino, total: v.length, desde });
      return (larga ? v.slice(desde, desde + limite) : v).map((x) => recorrer(x, camino));
    }
    if (!v || typeof v !== "object") return v;
    const copia = {};
    for (const k in v) copia[k] = v[k] && typeof v[k] === "object" ? recorrer(v[k], camino ? `${camino}.${k}` : k) : v[k];
    return copia;
  };
  const datos = recorrer(valor, "");
  return listas.length ? { datos, listasRecortadas: listas } : { datos };
}

/** Respuesta ya en texto: si pasa del tope, se acortan las listas hasta que entre. */
function ajustar(armar, limite) {
  for (let n = limite; ; n = Math.floor(n / 2)) {
    const t = JSON.stringify(armar(n));
    if (n <= 1 || t.length <= MAXIMO_RESPUESTA) return t;
  }
}

const web = (ctx, ruta) => new URL(ruta, ctx.sitio).href;

const BUSQUEDAS = {
  legisladores: { direccion: (id) => `/api/v1/legisladores/${id}.json`, pagina: (r) => PAGINAS.legislador(r._propio.slug) },
  leyes: { direccion: (id) => `/api/v1/leyes/${id}.json`, pagina: (r) => PAGINAS.ley(r._propio.numeroLey) },
  // Un proyecto que ya es ley se ve en la página de la ley; los demás, en la ficha oficial.
  proyectos: { direccion: (id) => `/api/v1/proyectos/${id}.json`, pagina: (r) => (r._propio.ley ? PAGINAS.ley(r._propio.ley) : OFICIAL.proyecto(r.idProyecto)) },
};

/** "leyes" o "últimos proyectos" no buscan nada en particular: piden el listado. */
const PIDE_EL_LISTADO = /^(?:(?:las?|los?|el|de|ley|leyes|proyectos?|ultim[oa]s?|recientes?|mas)(?: |$))+$/;

const buscar = (conjunto) => async (ctx, { texto: consulta, desde, limite }) => {
  const { direccion, pagina } = BUSQUEDAS[conjunto];
  const conEnlace = (registros) => registros.map((r) => ({ ...r, enlace: web(ctx, pagina(r)) }));
  if (consulta === undefined || (conjunto !== "legisladores" && PIDE_EL_LISTADO.test(normalizar(consulta)))) {
    const lista = await leerTexto(ctx, `${conjunto}.json`);
    const { total, elementos } = tramoDeLista(lista, desde, limite);
    return respuesta(ctx, metaDe(lista), PAGINAS[conjunto], { total, desde, resultados: conEnlace(elementos) });
  }
  const palabras = terminos(consulta);
  if (!palabras.length) throw new ErrorDeConsulta("La búsqueda necesita al menos una palabra o un número.");
  const [indice, lista] = await Promise.all([leerTexto(ctx, `busqueda/${conjunto}.json`), leerTexto(ctx, `${conjunto}.json`)]);
  const { ids, parcial } = buscarEnIndice(indice, palabras);
  const resultados = conEnlace(registrosDeLista(lista, ids.slice(desde, desde + limite).map(direccion)));
  return respuesta(
    ctx,
    metaDe(lista),
    PAGINAS[conjunto],
    { total: ids.length, desde, resultados },
    parcial ? ["Ningún registro tiene todas las palabras buscadas. Estos son los que tienen más, y pueden no corresponder a lo pedido."] : [],
  );
};

const buscador = (conjunto, titulo, descripcion, ejemplo) => ({
  name: `buscar_${conjunto}`,
  title: titulo,
  description: descripcion,
  inputSchema: objeto(
    { texto: texto(ejemplo), desde: entero("Cuántos resultados saltar, para ver los siguientes.", 0, 100000, 0), limite: entero("Cuántos resultados mostrar.", 1, 25, 10) },
  ),
  ejecutar: buscar(conjunto),
});

const FICHAS = { legislador: "legisladores", ley: "leyes", proyecto: "proyectos", partido: "partidos" };

/** Identificador para armar una dirección: solo letras sin acento, números y guiones. */
function identificador(valor) {
  const id = String(valor).trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(id)) throw new ErrorDeConsulta("El identificador solo lleva letras sin acento, números y guiones. Conviene obtenerlo con una búsqueda.");
  return id;
}

/** "27/10/2026" → "2026-10-27", para comparar fechas. */
const iso = (fecha) => String(fecha ?? "").split("/").reverse().join("-");

/** Votos de una persona, con los filtros pedidos. */
async function votosDeLegislador(ctx, { legislador, sentido, texto: consulta, fechaDesde, fechaHasta, desde, limite }) {
  const { meta, datos } = await leer(ctx, `legisladores/${identificador(legislador)}/votos.json`);
  const palabras = consulta ? terminos(consulta) : [];
  let votos = datos.periodos.flatMap((p) => p.votos).filter((v) => {
    if (sentido && v.sentidoVotacion !== sentido) return false;
    if (fechaDesde && iso(v.fechaTramite) < fechaDesde) return false;
    return !(fechaHasta && iso(v.fechaTramite) > fechaHasta);
  });
  if (palabras.length) {
    const coincide = comparador(palabras);
    votos = votos.filter((v) => coincide(`${v._propio.tituloCorto} ${v.expedienteCamara} ${v._propio.leyes.join(" ")}`));
  }
  const porSentido = {};
  for (const v of votos) porSentido[v.sentidoVotacion ?? "SIN DATO"] = (porSentido[v.sentidoVotacion ?? "SIN DATO"] ?? 0) + 1;
  return ajustar(
    (n) =>
      respuesta(ctx, meta, null, {
        legislador,
        _propio: { total: votos.length, cantidadPorSentido: porSentido },
        desde,
        votos: votos.slice(desde, desde + n).map((v) => ({ ...v, enlace: v._propio.esProyectoDeLey ? web(ctx, PAGINAS.votacion(v.idVotacion)) : OFICIAL.votacion(v.idVotacion) })),
      }, [AUSENTE, "El título de cada votación está recortado, así que la búsqueda por texto puede no encontrar todas."]),
    limite,
  );
}

const FECHA = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };

export const HERRAMIENTAS = [
  buscador("legisladores", "Buscar legisladores", "Busca senadores y diputados del Congreso Nacional de Paraguay, período 2023-2028, por nombre, partido, bancada, cámara o departamento. Devuelve el identificador (_propio.slug) que piden ver_ficha y votos_de_legislador. Sin texto, devuelve el listado completo por tramos.", "Por ejemplo: un apellido, PLRA o Itapúa. Es opcional."),
  buscador("leyes", "Buscar leyes", "Busca leyes sancionadas en Paraguay desde el 1 de julio de 2023, por número o palabras del título, de la más reciente a la más antigua. Para ver las últimas leyes, no enviar texto.", "Por ejemplo: 7158 o emergencia nacional. Sin texto, devuelve las últimas."),
  buscador("proyectos", "Buscar proyectos de ley", "Busca proyectos de ley de Paraguay del período 2023-2028, por número de expediente o palabras del título. Incluye los que ya son ley, los que están en trámite y los archivados, del más reciente al más antiguo según su fecha de ingreso. Para ver los últimos proyectos, no enviar texto.", "Por ejemplo: S-2604363 o impuesto al tabaco. Sin texto, devuelve los últimos."),
  {
    name: "ver_ficha",
    title: "Ver una ficha",
    description: "Ficha completa de un legislador (datos oficiales, comisiones, cifras de votos y proyectos), una ley o un proyecto (autores, trámite y sus votaciones nominales) o un partido (legisladores y votos por tema).",
    inputSchema: objeto(
      {
        tipo: { type: "string", enum: Object.keys(FICHAS), description: "Qué ver." },
        id: texto("Legislador: _propio.slug. Ley: su número. Proyecto: idProyecto. Partido: _propio.partidoUnificado."),
        desde: entero("Cuántos elementos saltar en las listas largas.", 0, 100000, 0),
        limite: entero("Cuántos elementos mostrar de cada lista larga.", 1, 50, 30),
      },
      ["tipo", "id"],
    ),
    async ejecutar(ctx, { tipo, id, desde, limite }) {
      const limpio = tipo === "ley" ? String(id).replace(/\./g, "") : id;
      const { meta, datos } = await leer(ctx, `${FICHAS[tipo]}/${identificador(limpio)}.json`);
      return ajustar((n) => respuesta(ctx, meta, meta.web ?? datos.appURL, recortarListas(datos, desde, n), [AUSENTE]), limite);
    },
  },
  {
    name: "ver_votacion",
    title: "Ver una votación",
    description: "Una votación nominal con sus totales oficiales y el voto de cada legislador. El idVotacion figura en la ficha de la ley o del proyecto y en los votos de cada legislador.",
    inputSchema: objeto({ idVotacion: { type: "integer", minimum: 1, description: "Identificador de la votación." } }, ["idVotacion"]),
    async ejecutar(ctx, { idVotacion }) {
      const { meta, datos } = await leer(ctx, `votaciones/${idVotacion}.json`);
      return ajustar((n) => respuesta(ctx, meta, meta.web ?? datos.appURL, recortarListas(datos, 0, n), [AUSENTE]), 200);
    },
  },
  {
    name: "votos_de_legislador",
    title: "Votos de un legislador",
    description: "Cómo votó un legislador en las votaciones nominales, de la más reciente a la más antigua. Se puede filtrar por sentido, palabras del título, número de ley y fechas.",
    inputSchema: objeto(
      {
        legislador: texto("Identificador _propio.slug, que devuelve buscar_legisladores."),
        sentido: { type: "string", enum: ["SI", "NO", "ABSTENCIÓN/BLANCO", "NO VOTA", "AUSENTE"], description: "AUSENTE es no haber registrado el voto en esa votación; no indica si estuvo en la sesión." },
        texto: texto("Palabras del título, número de expediente o número de ley."),
        fechaDesde: { ...FECHA, description: "Desde esta fecha, como 2026-01-31." },
        fechaHasta: { ...FECHA, description: "Hasta esta fecha, como 2026-12-31." },
        desde: entero("Cuántos votos saltar, para ver los siguientes.", 0, 100000, 0),
        limite: entero("Cuántos votos mostrar.", 1, 100, 25),
      },
      ["legislador"],
    ),
    ejecutar: votosDeLegislador,
  },
  {
    name: "estadisticas",
    title: "Estadísticas principales",
    description: "Cifras principales del período: leyes, proyectos, votaciones nominales y composición de cada cámara. Las cifras de Senadores y de Diputados no deben sumarse.",
    inputSchema: objeto({}),
    async ejecutar(ctx) {
      const { meta, datos } = await leer(ctx, "estadisticas.json");
      return respuesta(ctx, meta, null, { datos });
    },
  },
  {
    name: "ver_conjuntos",
    title: "Ver los conjuntos de datos",
    description: "Todos los conjuntos de datos disponibles y sus direcciones, para leerlos con leer_datos. Incluye los que no tienen una herramienta propia, como las sesiones de Diputados sin quórum, los temas o la lista de votaciones.",
    inputSchema: objeto({}),
    async ejecutar(ctx) {
      const { meta, datos } = await leer(ctx, "index.json");
      return respuesta(ctx, meta, null, { conjuntos: datos.conjuntos });
    },
  },
  {
    name: "leer_datos",
    title: "Leer un conjunto de datos",
    description: "Lee cualquier dirección que devuelve ver_conjuntos. Por ejemplo, votaciones.json trae las votaciones nominales, de la más reciente a la más antigua.",
    inputSchema: objeto(
      {
        direccion: texto("Por ejemplo: /api/v1/votaciones.json"),
        desde: entero("Cuántos elementos saltar en las listas largas.", 0, 100000, 0),
        limite: entero("Cuántos elementos mostrar de cada lista larga.", 1, 100, 20),
      },
      ["direccion"],
    ),
    async ejecutar(ctx, { direccion, desde, limite }) {
      const ruta = direccion.trim().replace(/^\/?(api\/v1\/)?/, "");
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*\.json$/.test(ruta)) throw new ErrorDeConsulta("Dirección no válida. Las disponibles están en ver_conjuntos.");
      if (ruta.startsWith("busqueda/")) throw new ErrorDeConsulta("Para buscar están buscar_legisladores, buscar_leyes y buscar_proyectos.");
      const crudo = await leerTexto(ctx, ruta);
      const tramo = tramoDeLista(crudo, desde, limite);
      if (!tramo) {
        const { meta, datos } = JSON.parse(crudo);
        return ajustar((n) => respuesta(ctx, meta, meta.web ?? datos.appURL, recortarListas(datos, desde, n)), limite);
      }
      return ajustar((n) => respuesta(ctx, metaDe(crudo), null, { total: tramo.total, desde, datos: tramo.elementos.slice(0, n) }), limite);
    },
  },
];

/** Comprueba los argumentos contra el esquema de la herramienta y completa los valores por defecto. */
export function validar(esquema, argumentos) {
  const mal = (m) => {
    throw new ErrorDeConsulta(m);
  };
  const dados = argumentos ?? {};
  if (typeof dados !== "object" || Array.isArray(dados)) mal("Los argumentos deben ser un objeto.");
  for (const k of Object.keys(dados)) if (!Object.hasOwn(esquema.properties, k)) mal(`No existe el argumento "${k}". Los disponibles son: ${Object.keys(esquema.properties).join(", ") || "ninguno"}.`);
  const listos = {};
  for (const [k, e] of Object.entries(esquema.properties)) {
    let v = dados[k] ?? undefined;
    if (v === undefined) {
      if (esquema.required.includes(k)) mal(`Falta el argumento "${k}".`);
      if (e.default !== undefined) listos[k] = e.default;
      continue;
    }
    if (e.type === "integer") {
      if (typeof v === "string" && /^\d+$/.test(v)) v = Number(v);
      if (!Number.isSafeInteger(v) || v < e.minimum || v > (e.maximum ?? Infinity)) mal(`"${k}" debe ser un número entero${e.maximum === undefined ? "" : ` entre ${e.minimum} y ${e.maximum}`}.`);
    } else {
      if (typeof v === "number") v = String(v);
      if (typeof v !== "string" || v.length < (e.minLength ?? 0) || v.length > (e.maxLength ?? 200)) mal(`"${k}" debe ser un texto de hasta ${e.maxLength ?? 200} caracteres.`);
      if (e.enum && !e.enum.includes(v)) mal(`"${k}" debe ser uno de estos valores: ${e.enum.join(", ")}.`);
      if (e.pattern && !new RegExp(e.pattern).test(v)) mal(`"${k}" debe tener la forma AAAA-MM-DD.`);
    }
    listos[k] = v;
  }
  return listos;
}
