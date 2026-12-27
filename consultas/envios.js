// Preguntas que una persona elige enviar porque la respuesta no era la que buscaba (#214). Sin esa acción no se guarda nada.
// Se guarda la pregunta, lo que se entendió y el día. Nada de la persona: ni dirección IP, ni identificador, ni hora.
import { TIPOS } from "./tipos.js";

/** Un año. Cloudflare borra cada pregunta al cumplirse ese plazo. */
export const GUARDAR_SEGUNDOS = 365 * 24 * 3600;
/** Lugares por día: el plan gratuito da 1.000 escrituras diarias para toda la cuenta, que usa también el bot. */
export const POR_DIA = 200;
const INTENTOS = 4;
const ESTADOS = ["respuesta", "sin_resultados", "aclarar", "sin_datos"];

const esPeriodo = (s) => /^\d{4}[ -]\d{4}$|^\d{1,2}[.-]\d{1,2}[.-]\d{4}$/.test(s);
/** Tapa correos, teléfonos y números de cédula que alguien haya escrito. Conserva leyes, expedientes, fechas y períodos. */
export const sinDatosPersonales = (texto) =>
  texto
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[correo]")
    .replace(/(?<![A-Za-z]-|\d)\+?\d(?:[ .-]?\d){6,}/g, (s) => (esPeriodo(s) ? s : "[número]"));

const limpio = (x, maximo) => (typeof x === "string" ? sinDatosPersonales(x.replace(/\s+/g, " ").trim()).slice(0, maximo) : "");

/** Lo único que se guarda, sea lo que sea que llegue en el pedido. */
export function registro({ pregunta, completa, entendido, tipo, estado }, hoy) {
  const r = { dia: hoy, pregunta: limpio(pregunta, 300) };
  const c = limpio(completa, 300);
  if (c && c !== r.pregunta) r.completa = c;
  r.entendido = limpio(entendido, 300) || null;
  r.tipo = typeof tipo === "string" && (Object.hasOwn(TIPOS, tipo) || tipo === "asunto") ? tipo : null;
  r.estado = ESTADOS.includes(estado) ? estado : null;
  return r;
}

/** Guarda en un lugar libre del día. Devuelve si pudo; con el día lleno, no guarda. */
export async function guardar(almacen, datos, hoy, azar = Math.random) {
  for (let i = 0; i < INTENTOS; i++) {
    const clave = `${hoy}-${String(Math.floor(azar() * POR_DIA)).padStart(3, "0")}`;
    if ((await almacen.get(clave)) !== null) continue;
    await almacen.put(clave, JSON.stringify(datos), { expirationTtl: GUARDAR_SEGUNDOS });
    return true;
  }
  return false;
}
