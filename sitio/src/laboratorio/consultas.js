// Consultas en lenguaje natural (#169): lo que la página necesita del contrato del servicio. Se usa en el navegador.
export const MAXIMO_PREGUNTA = 300;
const ESPERA = 25000;

/** Una dirección de la respuesta, solo si es del sitio; cualquier otra no se enlaza. */
export function enlaceSeguro(url, sitio = "https://congresoabiertopy.com") {
  try {
    const u = new URL(url);
    return u.origin === sitio ? u.href : null;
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
 * contesta o contesta otra cosa. La pregunta va en el cuerpo del pedido, nunca en la dirección.
 */
export async function preguntar(url, { pregunta, persona }, { pedir = fetch, espera = ESPERA } = {}) {
  try {
    const r = await pedir(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(persona ? { pregunta, persona } : { pregunta }),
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
