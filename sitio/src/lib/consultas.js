// Consultas en lenguaje natural (#169): lo que la página necesita del contrato del servicio. Se usa en el navegador.
export const MAXIMO_PREGUNTA = 300;
const ESPERA = 25000;

/** Además del sitio: los expedientes y votaciones del Congreso, y el bot del proyecto. */
const PERMITIDOS = ["https://silpy.congreso.gov.py/", "https://diario-sesiones.diputados.gov.py/", "https://t.me/CongresoAbiertoPyBot"];

/** Una dirección de la respuesta, solo si es del sitio o de una fuente conocida; cualquier otra no se enlaza. */
export function enlaceSeguro(url, sitio = "https://congresoabiertopy.com") {
  try {
    const u = new URL(url);
    return u.origin === sitio || PERMITIDOS.some((p) => u.href.startsWith(p)) ? u.href : null;
  } catch {
    return null;
  }
}

/** Fecha de actualización en Paraguay (UTC-3 todo el año): dd/mm/aaaa. */
export function fechaDeActualizacion(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10).split("-").reverse().join("/");
}

/**
 * Pregunta al servicio. Devuelve la respuesta del contrato, también la de límite, cuota o error, o null si el servicio no
 * contesta o contesta otra cosa. `anterior` es la pregunta anterior de la charla, para entender "¿y en Diputados?". La pregunta va en el cuerpo del pedido, nunca en la dirección.
 */
export const preguntar = (url, { pregunta, persona, anterior }, opciones) => pedirAlServicio(url, { pregunta, ...(persona && { persona }), ...(anterior && { anterior }) }, opciones);

/** Envía una pregunta mal respondida para mejorar el chat (#214): solo cuando la persona lo elige. Devuelve si se guardó. */
export async function enviarPregunta(url, pregunta, { pregunta: completa, entendido, estado }, opciones) {
  const d = await pedirAlServicio(url, { enviar: true, pregunta, completa, entendido: entendido?.texto, tipo: entendido?.tipo, estado }, opciones);
  return d?.estado === "guardada";
}

async function pedirAlServicio(url, cuerpo, { pedir = fetch, espera = ESPERA } = {}) {
  try {
    const r = await pedir(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(espera),
    });
    const d = await r.json();
    return typeof d?.estado === "string" ? d : null;
  } catch {
    return null;
  }
}
