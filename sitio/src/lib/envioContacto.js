// Envío de los formularios que llegan por correo al proyecto (#140, #172): el de Contacto y el cuadro del
// final de la portada. Corre en el navegador: manda los campos al Worker de contacto/ sin salir de la
// página y muestra el resultado. Los avisos (`ti`) son los de contenido/interaccion.json, sección contacto.
import { AVISOS_DE_ERROR, CAMPOS } from "./formulario.js";

const PAUSA = 250;
const pausa = () => new Promise((listo) => setTimeout(listo, PAUSA));

/**
 * Conecta un formulario con [data-aviso] y [data-alternativa] dentro. `espera` son los milisegundos que
 * se aguarda la verificación contra robots antes de pedir que se intente de nuevo; `alEnviar` se llama
 * después de un envío correcto, con los campos ya vacíos. Devuelve la función que muestra un aviso.
 */
export function conectarEnvio(formulario, ti, { espera = 0, alEnviar = () => {} } = {}) {
  const valor = (nombre) => formulario.elements.namedItem(nombre)?.value ?? "";
  const boton = formulario.querySelector("button[type=submit]");
  const aviso = formulario.querySelector("[data-aviso]");
  const alternativa = formulario.querySelector("[data-alternativa]");
  const turnstile = formulario.querySelector(".cf-turnstile") ?? undefined;

  const mostrar = (texto, tipo, conAlternativa = false) => {
    aviso.textContent = texto;
    aviso.dataset.tipo = tipo;
    alternativa.hidden = !conAlternativa;
  };

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (boton.disabled) return;
    if (!valor(CAMPOS.mensaje).trim()) {
      mostrar(ti.mensajeVacio, "error");
      formulario.elements.namedItem(CAMPOS.mensaje).focus();
      return;
    }
    if (!formulario.elements.namedItem(CAMPOS.correo).checkValidity()) {
      mostrar(ti.errorCorreo, "error");
      formulario.elements.namedItem(CAMPOS.correo).focus();
      return;
    }
    boton.disabled = true;
    if (espera) mostrar(ti.enviando, "");
    for (let t = 0; t < espera && !valor(CAMPOS.turnstile); t += PAUSA) await pausa();
    if (!valor(CAMPOS.turnstile)) {
      boton.disabled = false;
      // Sin el script de Turnstile (bloqueado o sin conexión) no hay verificación que esperar.
      if (espera && !window.turnstile) mostrar(ti.errorGeneral, "error", true);
      else mostrar(ti.faltaVerificacion, "error");
      return;
    }
    mostrar(ti.enviando, "");
    let resultado = {};
    try {
      const respuesta = await fetch(formulario.action, {
        method: "POST",
        headers: { accept: "application/json" },
        body: new URLSearchParams(new FormData(formulario)),
      });
      resultado = await respuesta.json();
    } catch {
      resultado = { ok: false };
    }
    boton.disabled = false;
    // Cada prueba de Turnstile sirve para un solo envío.
    window.turnstile?.reset(turnstile);
    if (resultado.ok) {
      formulario.reset();
      alEnviar();
      mostrar(ti.enviado, "ok");
      return;
    }
    const clave = AVISOS_DE_ERROR[resultado.error];
    mostrar(clave ? ti[clave] : ti.errorGeneral, "error", !clave || clave === AVISOS_DE_ERROR.verificacion);
  });

  return mostrar;
}
