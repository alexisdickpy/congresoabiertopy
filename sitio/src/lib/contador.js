// Estadísticas de visitas sin cookies (#148), con GoatCounter. Único lugar con el código de la cuenta:
// el sitio solo carga public/contador.js si CODIGO_GOATCOUNTER tiene valor.

/** Nombre de la cuenta de GoatCounter, la parte inicial de su dirección (https://{código}.goatcounter.com). */
export const CODIGO_GOATCOUNTER = "congresoabiertopy";

/** Dirección a la que se envía cada visita, o null si no hay cuenta configurada. */
export const contador = CODIGO_GOATCOUNTER ? `https://${CODIGO_GOATCOUNTER}.goatcounter.com/count` : null;

/** Eventos del test de afinidad: clic en un enlace al test, primera respuesta y resultado. */
export const EVENTO_TEST_CLIC = "test-de-afinidad-clic";
export const EVENTO_TEST_INICIADO = "test-de-afinidad-iniciado";
export const EVENTO_TEST_TERMINADO = "test-de-afinidad-terminado";

/** Evento de cada clic en un enlace al bot de Telegram. */
export const EVENTO_BOT_CLIC = "bot-de-telegram-clic";

/**
 * Eventos del chat con IA (#245). Solo dicen que algo pasó: nunca llevan la pregunta, ni la página donde se abrió.
 * Las preguntas se cuentan aparte en la burbuja, en la portada y en la página del chat.
 */
export const EVENTOS_CHAT = {
  burbujaAbierta: "chat-burbuja-abierta",
  saludoAbierto: "chat-saludo-abierto",
  preguntaEnBurbuja: "chat-pregunta-en-burbuja",
  preguntaEnPortada: "chat-pregunta-en-portada",
  preguntaEnPagina: "chat-pregunta-en-pagina",
  sugerencia: "chat-sugerencia-elegida",
  enlace: "chat-enlace-abierto",
  si: "chat-respuesta-si",
  no: "chat-respuesta-no",
  enviada: "chat-pregunta-enviada",
};

/** Cuenta un evento, si el contador está cargado. */
export const contarEvento = (evento) => globalThis.contar?.(evento);
