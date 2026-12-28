// Servicio de consultas en lenguaje natural (#169): recibe una pregunta y devuelve una respuesta armada con los datos.
// El contrato está en README.md. No registra las preguntas: solo guarda las que la persona elige enviar (envios.js).
import { leer } from "../mcp/datos.js";
import { describir, responder } from "./respuestas.js";
import { extraer } from "./extraer.js";
import { asuntoPorPalabras, interpretar, leerSalida, pedidoTexto } from "./interprete.js";
import { guardar, registro } from "./envios.js";
import { comprobar, hechos, pedidoRedaccion, textoDe } from "./redactar.js";

export const MODELO = "@cf/zai-org/glm-4.7-flash";
export const MAXIMO_PREGUNTA = 300;
const ESPERA_MODELO = 9000;
const DE_LO_ANTERIOR = /\b(de )?(esas|esos|ellas|ellos)\b/i;
const ESPERA_REINTENTO = 4000;
const ESPERA_REDACCION = 8000;

const MENSAJES = {
  pedido: "La pregunta tiene que ser un texto de hasta 300 caracteres.",
  aclarar: "No me quedó claro de quién o de qué ley hablas. Dime el nombre y apellido, el número de ley o el tema, y lo busco.",
  personas: "Hay más de un legislador con ese nombre. ¿De quién hablas?",
  desconocida: "No encuentro ese nombre entre los legisladores del período 2023-2028. ¿Puedes revisar cómo se escribe?",
  sin_datos: "Eso no lo puedo responder con los datos de este sitio. Sí puedo contarte sobre leyes, proyectos, votaciones, legisladores, partidos, viajes y salarios del Congreso desde 2023.",
  limite: "Vamos muy rápido. Espera un minuto y vuelve a preguntarme.",
  cuota: "Por hoy se alcanzó el máximo de preguntas. Vuelvo a estar disponible a las 21:00 de Paraguay. Mientras tanto, los datos se pueden buscar en el sitio.",
  guardada: "Gracias. Guardamos tu pregunta para mejorar el chat.",
  no_guardada: "No pudimos guardar la pregunta. Gracias igual.",
  error: "Tuve un problema para responder. ¿Puedes preguntarme otra vez?",
};
const EJEMPLOS = ["¿Qué leyes hay sobre protección animal?", "¿Cómo se votó la ley 7513?", "¿Quién viajó más?"];

/** Fecha de hoy en Paraguay (UTC-3 todo el año), para "este año" o "el mes pasado". */
export const hoyEnParaguay = (ahora = Date.now()) => new Date(ahora - 3 * 3600 * 1000).toISOString().slice(0, 10);

const enlacesDeBusqueda = (sitio) => [["Buscar leyes", "/leyes/"], ["Buscar proyectos", "/proyectos/"], ["Ver legisladores", "/legisladores/"]].map(([texto, r]) => ({ texto, enlace: new URL(r, sitio).href }));

/** Toda respuesta tiene los mismos campos; los que no corresponden van vacíos. */
const cuerpo = (estado, x = {}) => ({ estado, pregunta: null, entendido: null, mensaje: null, cifras: [], listas: [], opciones: [], enlaces: [], enlace: null, fuente: null, avisos: [], seguir: [], ...x });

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

/** La cuota gratuita del día se agotó (error 3036 de Workers AI). */
const esCuota = (e) => /\b3036\b|daily free allocation/i.test(`${e?.code ?? ""} ${e?.message ?? e}`);

/** Lo que entendió el modelo. Si falla o contesta sin forma, se pregunta una vez más; si no, sirven las palabras. */
export async function entender(ctx, pregunta, legisladores, anterior) {
  const pedido = pedidoTexto(pregunta, extraer(pregunta, legisladores, ctx.hoy), anterior);
  const intento = async () => leerSalida(await ctx.modelo(pedido)) ?? Promise.reject(new Error("sin la forma pedida"));
  // Si el primero demora o falla, sale otro sin esperarlo, y vale el que llegue antes.
  let reloj;
  const primero = intento();
  const segundo = new Promise((si, no) => {
    const otro = () => (clearTimeout(reloj), intento().then(si, no));
    reloj = setTimeout(otro, ESPERA_REINTENTO);
    primero.then(() => clearTimeout(reloj), (e) => (esCuota(e) ? no(e) : otro()));
  });
  try {
    return await Promise.any([primero, segundo]);
  } catch (e) {
    const cuota = (e.errors ?? []).find(esCuota);
    if (cuota) throw cuota;
  }
  const asunto = asuntoPorPalabras(pregunta);
  if (asunto) return { tipo: "asunto", asunto };
  throw new Error("el modelo no contestó con la forma pedida");
}

/** La respuesta conversada, o la frase del programa si el modelo falla o dice algo que no está en los datos. */
async function conversar(ctx, pregunta, entendido, r, hayDatos) {
  // Sin datos no hay nada que contar, y lo que el sitio dice de sí mismo va como está.
  if (r.fija || !hayDatos) return { mensaje: r.frase ?? r.resumen, redaccion: "fija" };
  const datos = hechos(r);
  try {
    const texto = textoDe(await ctx.modelo(pedidoRedaccion(pregunta, entendido, datos), { espera: ESPERA_REDACCION }), pregunta);
    const { bien, motivo } = comprobar(texto, [...datos, entendido], pregunta);
    if (bien) return { mensaje: texto, redaccion: "modelo" };
    ctx.anotar?.({ motivo, texto });
  } catch (e) {
    ctx.anotar?.({ motivo: `falla: ${e.message}` });
  }
  return { mensaje: r.frase ?? r.resumen, redaccion: "programa" };
}

/**
 * Responde una pregunta. `ctx`: { sitio, pedir(url), modelo(entrada, { espera }), vocabulario (vocabularioListo), hoy }.
 * `persona`: identificador elegido entre las opciones de una respuesta anterior; reemplaza al nombre ambiguo.
 * `anterior`: la pregunta anterior de la charla, para entender "¿y en Diputados?".
 */
export async function consultar(ctx, original, persona, anterior) {
  const legisladores = await legisladoresDe(ctx);
  const elegida = persona && legisladores.find((l) => l._propio.slug === persona);
  const elegido = await entender(ctx, original, legisladores, anterior);
  const completa = anterior && typeof elegido.completa === "string" ? elegido.completa.trim().slice(0, MAXIMO_PREGUNTA) : "";
  // "¿Cuáles de esas son de 2026?" sigue hablando del tema anterior, aunque el modelo no lo repita.
  const sobreLoAnterior = anterior && DE_LO_ANTERIOR.test(original);
  const pregunta = sobreLoAnterior ? `${anterior} ${original.replace(DE_LO_ANTERIOR, "")}`.slice(0, MAXIMO_PREGUNTA) : completa || original;
  if (sobreLoAnterior && !elegido.texto) elegido.texto = extraer(anterior, legisladores, ctx.hoy).texto ?? "";
  const consulta = interpretar(pregunta, elegido, legisladores, ctx.hoy, { conModelo: true, vocabulario: ctx.vocabulario, persona: elegida?._propio.slug });

  if (consulta.tipo === "sin_datos") return cuerpo("sin_datos", { pregunta, mensaje: MENSAJES.sin_datos, enlaces: enlacesDeBusqueda(ctx.sitio), seguir: EJEMPLOS });
  if (consulta.tipo === "aclarar") {
    const mensaje = consulta.personas ? MENSAJES.personas : consulta.desconocida ? MENSAJES.desconocida : MENSAJES.aclarar;
    return cuerpo("aclarar", { pregunta, mensaje, opciones: consulta.personas ? opcionesDePersonas(consulta.personas, legisladores) : [], seguir: consulta.personas || consulta.desconocida ? [] : EJEMPLOS });
  }

  const [descripcion, r] = await Promise.all([describir(ctx, consulta, pregunta), responder(ctx, consulta, pregunta)]);
  const entendido = { texto: descripcion, tipo: consulta.tipo, datos: consulta.datos };
  const fuente = r.meta ? { cita: r.meta.cita, actualizado: r.meta.actualizado, licencia: r.meta.licencia?.nombre } : null;
  if (r.elegir) return cuerpo("aclarar", { pregunta, entendido, mensaje: r.elegir, opciones: r.opciones, fuente });
  const { cifras = [], listas = [], enlace = null, avisos = [], seguir = [] } = r;
  const estado = r.hechos || cifras.length || listas.length ? "respuesta" : "sin_resultados";
  const charla = await conversar(ctx, pregunta, descripcion, r, estado === "respuesta");
  return cuerpo(estado, { pregunta, entendido, ...charla, cifras, listas, enlace, fuente, avisos: [...new Set(avisos)], seguir });
}

/** Clave para contar las consultas de un visitante: en IPv6, la red (/64), porque una conexión tiene muchas direcciones. */
export function claveDeVisitante(ip) {
  if (!ip) return "sin-direccion";
  if (!ip.includes(":")) return ip;
  const [a, b = ""] = ip.split("::");
  const [izq, der] = [a.split(":").filter(Boolean), b.split(":").filter(Boolean)];
  return [...izq, ...Array(Math.max(0, 8 - izq.length - der.length)).fill("0"), ...der].slice(0, 4).join(":");
}

/** Si la página puede preguntar. "https://*.ejemplo.com" vale por cualquier subdominio: son las vistas previas del sitio. */
export const origenPermitido = (origen, lista = "") =>
  lista.split(" ").filter(Boolean).some((o) => (o.includes("://*.") ? /^https:\/\/[a-z0-9-]+\./.test(origen ?? "") && origen.replace(/^https:\/\/[a-z0-9-]+\./, "https://*.") === o : o === origen));

/** Atiende un pedido HTTP. `env`: { SITIO, ORIGENES, AI, LIMITE, PREGUNTAS }. Con `enviar: true` no responde: guarda la pregunta (#214). */
export async function atender(pedido, env, { pedir, vocabulario: palabras, hoy = hoyEnParaguay() }) {
  const origen = pedido.headers.get("Origin");
  const permitido = origenPermitido(origen, env.ORIGENES);
  const cabeceras = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", Vary: "Origin", ...(permitido ? { "Access-Control-Allow-Origin": origen } : {}) };
  const responderCon = (status, c, mas = {}) => new Response(JSON.stringify(c), { status, headers: { ...cabeceras, ...mas } });
  const falla = (status, estado, mensaje, mas) => responderCon(status, cuerpo(estado, { mensaje, enlaces: enlacesDeBusqueda(env.SITIO) }), mas);

  if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cabeceras, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
  if (pedido.method !== "POST") return falla(405, "error", "Esta dirección solo recibe preguntas con POST.", { Allow: "POST, OPTIONS" });
  // Solo desde las páginas autorizadas: la cuota es poca y compartida.
  if (!permitido) return falla(403, "error", "Las preguntas no se pueden hacer desde esta página.");

  let pregunta;
  let persona;
  let anterior;
  let envio;
  try {
    const crudo = await pedido.text();
    if (crudo.length > 4000) throw new Error("largo");
    const datos = JSON.parse(crudo);
    ({ pregunta, persona, anterior } = datos);
    if (datos.enviar === true) envio = datos;
    pregunta = String(typeof pregunta === "string" ? pregunta : "").replace(/\s+/g, " ").trim();
    if (!pregunta || pregunta.length > MAXIMO_PREGUNTA || (persona !== undefined && !/^[a-z0-9-]{1,100}$/.test(persona))) throw new Error("forma");
    if (anterior !== undefined && (typeof anterior !== "string" || anterior.length > MAXIMO_PREGUNTA)) throw new Error("forma");
  } catch {
    return falla(400, "error", MENSAJES.pedido);
  }

  const { success } = await env.LIMITE.limit({ key: claveDeVisitante(pedido.headers.get("CF-Connecting-IP")) });
  if (!success) return falla(429, "limite", MENSAJES.limite, { "Retry-After": "60" });

  if (envio) {
    try {
      const bien = await guardar(env.PREGUNTAS, registro({ ...envio, pregunta }, hoy), hoy);
      return bien ? responderCon(200, cuerpo("guardada", { mensaje: MENSAJES.guardada })) : responderCon(503, cuerpo("error", { mensaje: MENSAJES.no_guardada }));
    } catch {
      return responderCon(502, cuerpo("error", { mensaje: MENSAJES.no_guardada }));
    }
  }

  const modelo = (entrada, { espera: maximo = ESPERA_MODELO } = {}) => {
    let reloj;
    const espera = new Promise((_, no) => {
      reloj = setTimeout(() => no(new Error("el modelo tardó demasiado")), maximo);
    });
    return Promise.race([env.AI.run(MODELO, entrada), espera]).finally(() => clearTimeout(reloj));
  };
  try {
    return responderCon(200, await consultar({ sitio: env.SITIO, pedir, modelo, vocabulario: palabras, hoy }, pregunta, persona, anterior));
  } catch (e) {
    return esCuota(e) ? falla(503, "cuota", MENSAJES.cuota) : falla(502, "error", MENSAJES.error);
  }
}
