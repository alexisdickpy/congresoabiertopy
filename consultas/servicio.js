// Servicio de consultas en lenguaje natural (#169): recibe una pregunta y devuelve una respuesta armada con los datos.
// El contrato está en README.md. No guarda ni registra las preguntas.
import { leer } from "../mcp/datos.js";
import { describir, responder } from "./respuestas.js";
import { extraer } from "./extraer.js";
import { interpretar, leerSalida, pedidoTexto } from "./interprete.js";

export const MODELO = "@cf/zai-org/glm-4.7-flash";
export const MAXIMO_PREGUNTA = 300;
const ESPERA_MODELO = 12000;

const MENSAJES = {
  pedido: "La pregunta tiene que ser un texto de hasta 300 caracteres.",
  aclarar: "No quedó claro de quién o de qué ley se trata. Probá con el nombre y apellido, el número de ley o el tema.",
  personas: "Hay más de un legislador con ese apellido. ¿De quién se trata?",
  desconocida: "Ese nombre no figura entre los legisladores del período 2023-2028.",
  sin_datos: "Este sitio no tiene datos para responder eso. Tiene leyes, proyectos, votaciones nominales y legisladores del período 2023-2028.",
  limite: "Hiciste muchas preguntas seguidas. Esperá un minuto y volvé a intentar.",
  cuota: "Se alcanzó el máximo de preguntas de hoy. Vuelve a estar disponible a las 21:00 de Paraguay. Mientras tanto, los datos se pueden buscar en el sitio.",
  error: "No se pudo responder en este momento. Se puede volver a intentar.",
};
const EJEMPLOS = ["¿Qué leyes hay sobre protección animal?", "¿Cómo se votó la ley 7513?", "¿Qué senadores tienen más ausencias en votaciones?"];

/** Fecha de hoy en Paraguay (UTC-3 todo el año), para "este año" o "el mes pasado". */
export const hoyEnParaguay = (ahora = Date.now()) => new Date(ahora - 3 * 3600 * 1000).toISOString().slice(0, 10);

const enlacesDeBusqueda = (sitio) => [["Buscar leyes", "/leyes/"], ["Buscar proyectos", "/proyectos/"], ["Ver legisladores", "/legisladores/"]].map(([texto, r]) => ({ texto, enlace: new URL(r, sitio).href }));

/** Toda respuesta tiene los mismos campos; los que no corresponden van vacíos. */
const cuerpo = (estado, x = {}) => ({ estado, entendido: null, mensaje: null, cifras: [], listas: [], opciones: [], enlaces: [], enlace: null, fuente: null, avisos: [], ...x });

/**
 * Guarda en memoria por unos minutos los archivos ya leídos, para no volver a procesarlos en cada consulta.
 * Son datos públicos: no hay nada de la pregunta ni de la persona.
 */
export function conMemoria(pedir, { minutos = 5, maximo = 12 } = {}) {
  const copias = new Map();
  return async (url) => {
    const copia = copias.get(url);
    if (copia?.hasta > Date.now()) return { ok: true, status: 200, text: async () => copia.texto };
    const r = await pedir(url);
    if (!r.ok) return r;
    const texto = await r.text();
    copias.delete(url);
    if (copias.size >= maximo) copias.delete(copias.keys().next().value);
    copias.set(url, { texto, hasta: Date.now() + minutos * 60000 });
    return { ok: true, status: 200, text: async () => texto };
  };
}

/** Los legisladores, listos para comparar. Se reutilizan unos minutos entre consultas. */
let guardado = { sitio: null, hasta: 0, lista: null };
async function legisladoresDe(ctx) {
  if (guardado.sitio !== ctx.sitio || guardado.hasta < Date.now()) guardado = { sitio: ctx.sitio, hasta: Date.now() + 300000, lista: (await leer(ctx, "legisladores.json")).datos };
  return guardado.lista;
}

/** Cada opción repite la pregunta con el nombre completo, así se entiende sin ambigüedad. */
function opcionesDePersonas(slugs, legisladores) {
  return slugs.slice(0, 12).map((s) => {
    const l = legisladores.find((x) => x._propio.slug === s);
    return { texto: l._propio.nombre, persona: s, detalle: `${/SENADORES/.test(l.camaraParlamentario) ? "Senadores" : "Diputados"} · ${l._propio.partidoActual}` };
  });
}

/**
 * Responde una pregunta. `ctx`: { sitio, pedir(url), modelo(entrada), vocabulario (vocabularioListo), hoy }.
 * `persona`: identificador elegido entre las opciones de una respuesta anterior; reemplaza al nombre ambiguo.
 */
export async function consultar(ctx, pregunta, persona) {
  const legisladores = await legisladoresDe(ctx);
  const elegida = persona && legisladores.find((l) => l._propio.slug === persona);
  const salida = await ctx.modelo(pedidoTexto(pregunta, extraer(pregunta, legisladores, ctx.hoy)));
  const elegido = leerSalida(salida);
  if (!elegido) throw new Error("salida del modelo sin la forma pedida");
  const consulta = interpretar(pregunta, elegido, legisladores, ctx.hoy, { conModelo: true, vocabulario: ctx.vocabulario, persona: elegida?._propio.slug });

  if (consulta.tipo === "sin_datos") return cuerpo("sin_datos", { mensaje: MENSAJES.sin_datos, enlaces: enlacesDeBusqueda(ctx.sitio) });
  if (consulta.tipo === "aclarar") {
    const mensaje = consulta.personas ? MENSAJES.personas : consulta.desconocida ? MENSAJES.desconocida : MENSAJES.aclarar;
    const opciones = consulta.personas ? opcionesDePersonas(consulta.personas, legisladores) : consulta.desconocida ? [] : EJEMPLOS.map((texto) => ({ texto, pregunta: texto }));
    return cuerpo("aclarar", { mensaje, opciones, enlaces: enlacesDeBusqueda(ctx.sitio) });
  }

  const [descripcion, r] = await Promise.all([describir(ctx, consulta, pregunta), responder(ctx, consulta, pregunta)]);
  const entendido = { texto: descripcion, tipo: consulta.tipo, datos: consulta.datos };
  const fuente = r.meta ? { cita: r.meta.cita, actualizado: r.meta.actualizado, licencia: r.meta.licencia?.nombre } : null;
  if (r.elegir) return cuerpo("aclarar", { entendido, mensaje: r.elegir, opciones: r.opciones, fuente });
  const { resumen, cifras = [], listas = [], enlace = null, avisos = [] } = r;
  const estado = cifras.length || listas.length ? "respuesta" : "sin_resultados";
  return cuerpo(estado, { entendido, mensaje: resumen, cifras, listas, enlace, fuente, avisos: [...new Set(avisos)] });
}

/** La cuota gratuita del día se agotó (error 3036 de Workers AI). */
const esCuota = (e) => /\b3036\b|daily free allocation/i.test(`${e?.code ?? ""} ${e?.message ?? e}`);

/** Clave para contar las consultas de un visitante: en IPv6, la red (/64), porque una conexión tiene muchas direcciones. */
export function claveDeVisitante(ip) {
  if (!ip) return "sin-direccion";
  if (!ip.includes(":")) return ip;
  const [a, b = ""] = ip.split("::");
  const [izq, der] = [a.split(":").filter(Boolean), b.split(":").filter(Boolean)];
  return [...izq, ...Array(Math.max(0, 8 - izq.length - der.length)).fill("0"), ...der].slice(0, 4).join(":");
}

/** Atiende un pedido HTTP. `env`: { SITIO, ORIGENES, AI, LIMITE }. */
export async function atender(pedido, env, { pedir, vocabulario: palabras, hoy = hoyEnParaguay() }) {
  const origen = pedido.headers.get("Origin");
  const permitidos = (env.ORIGENES ?? "").split(" ").filter(Boolean);
  const cabeceras = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", Vary: "Origin", ...(permitidos.includes(origen) ? { "Access-Control-Allow-Origin": origen } : {}) };
  const responderCon = (status, c, mas = {}) => new Response(JSON.stringify(c), { status, headers: { ...cabeceras, ...mas } });
  const falla = (status, estado, mensaje, mas) => responderCon(status, cuerpo(estado, { mensaje, enlaces: enlacesDeBusqueda(env.SITIO) }), mas);

  if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cabeceras, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
  if (pedido.method !== "POST") return falla(405, "error", "Esta dirección solo recibe preguntas con POST.", { Allow: "POST, OPTIONS" });
  // Solo desde las páginas autorizadas: la cuota es poca y compartida.
  if (!permitidos.includes(origen)) return falla(403, "error", "Las preguntas no se pueden hacer desde esta página.");

  let pregunta;
  let persona;
  try {
    const crudo = await pedido.text();
    if (crudo.length > 4000) throw new Error("largo");
    ({ pregunta, persona } = JSON.parse(crudo));
    pregunta = String(typeof pregunta === "string" ? pregunta : "").replace(/\s+/g, " ").trim();
    if (!pregunta || pregunta.length > MAXIMO_PREGUNTA || (persona !== undefined && !/^[a-z0-9-]{1,100}$/.test(persona))) throw new Error("forma");
  } catch {
    return falla(400, "error", MENSAJES.pedido);
  }

  const { success } = await env.LIMITE.limit({ key: claveDeVisitante(pedido.headers.get("CF-Connecting-IP")) });
  if (!success) return falla(429, "limite", MENSAJES.limite, { "Retry-After": "60" });

  let reloj;
  const modelo = (entrada) => {
    const espera = new Promise((_, no) => {
      reloj = setTimeout(() => no(new Error("el modelo tardó demasiado")), ESPERA_MODELO);
    });
    return Promise.race([env.AI.run(MODELO, entrada), espera]).finally(() => clearTimeout(reloj));
  };
  try {
    return responderCon(200, await consultar({ sitio: env.SITIO, pedir, modelo, vocabulario: palabras, hoy }, pregunta, persona));
  } catch (e) {
    return esCuota(e) ? falla(503, "cuota", MENSAJES.cuota) : falla(502, "error", MENSAJES.error);
  }
}
