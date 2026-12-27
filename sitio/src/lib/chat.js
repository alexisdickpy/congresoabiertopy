// Chat de "Pregúntale a los datos" (#169): dibuja la charla y habla con el servicio. Se usa en el navegador.
// Todo lo que llega del servicio se escribe como texto, nunca como HTML. La charla vive solo en la página abierta.
import { enlaceSeguro, enviarPregunta, fechaDeActualizacion, preguntar } from "./consultas.js";
import { sugerenciasDe } from "./burbujaChat.js";
import { contarEvento, EVENTOS_CHAT } from "./contador.js";
import { fill } from "./rellenar.js";

/** Filas a la vista de la primera lista; las demás quedan dentro de "Ver los datos". */
const A_LA_VISTA = 5;
const A_LA_VISTA_DE_DOS = 3;

/** Elemento con texto o con otros elementos; los hijos vacíos no se agregan. */
function el(etiqueta, clase, ...hijos) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...hijos.filter(Boolean));
  return e;
}

/** Respuestas sobre las que se puede opinar; un límite o una falla no dicen nada del chat. */
const OPINABLES = ["respuesta", "sin_resultados", "aclarar", "sin_datos"];

/** `raiz`: el contenedor .chat de Chat.astro. */
export function iniciarChat(raiz) {
  const tx = JSON.parse(raiz.dataset.textos);
  const enlacesDeAyuda = JSON.parse(raiz.dataset.enlaces);
  const servicio = location.hostname === "localhost" ? raiz.dataset.local : raiz.dataset.servicio;
  const [zona, charla, form, campo, boton, nueva] = [".zona", ".charla", "form", "textarea", "[type=submit]", ".nueva"].map((s) => raiz.querySelector(s));
  const simbolo = raiz.querySelector("template").content;
  // Dentro de la burbuja: sugerencias de la página donde se abrió y un botón para cerrar.
  if (new URLSearchParams(location.search).has(raiz.dataset.ventana)) {
    const lugar = new URLSearchParams(location.hash.slice(1));
    charla.querySelector(".sugerencias").replaceChildren(
      ...sugerenciasDe(JSON.parse(raiz.dataset.sugerencias), lugar.get("seccion") ?? "", lugar.get("nombre")).map((s) => {
        const b = el("button", "sugerencia", s);
        b.type = "button";
        b.dataset.pregunta = s;
        return b;
      }),
    );
    const cerrar = raiz.querySelector(".cerrar");
    const avisar = () => parent.postMessage("cerrar-chat", location.origin);
    cerrar.hidden = window === window.top;
    cerrar.addEventListener("click", avisar);
    addEventListener("keydown", (e) => e.key === "Escape" && avisar());
  }
  const enBurbuja = new URLSearchParams(location.search).has(raiz.dataset.ventana);
  const inicial = [...charla.children].map((x) => x.cloneNode(true));
  let anterior;
  let turno = 0;
  let ocupado = false;

  function vinculo(texto, url, clase) {
    const seguro = enlaceSeguro(url);
    if (!seguro) return document.createTextNode(texto);
    const a = el("a", clase, texto, el("span", "solo-lectores", ` ${tx.nuevaPestana}`));
    a.href = seguro;
    // En otra pestaña, para no perder la charla.
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  /** Desplaza la charla hasta `top`. Como la caja crece con ella, primero la deja entera a la vista. */
  function desplazar(top) {
    raiz.scrollIntoView({ block: "nearest" });
    zona.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  /** Mensaje del asistente, con el símbolo del sitio al lado. */
  const delAsistente = (...partes) => el("div", "mensaje asistente", simbolo.cloneNode(true), el("div", "globo", el("span", "solo-lectores", `${tx.asistente}: `), ...partes));

  function fila(x) {
    const barra = Number.isFinite(x.barra) && el("span", "barra", el("span", ""));
    if (barra) barra.firstChild.style.width = `${Math.max(1, Math.min(100, x.barra))}%`;
    const datos = [x.partido, x.estado, x.fecha].filter(Boolean).join(" · ");
    return el(
      "li",
      "",
      el("div", "renglon", el("span", "nombre", x.enlace ? vinculo(String(x.titulo ?? ""), x.enlace) : String(x.titulo ?? "")), x.cifras && el("span", "cifra", x.cifras)),
      barra,
      x.detalle && el("p", barra ? "suave" : "detalle", x.detalle),
      x.autores && el("p", "detalle", x.autores),
      datos && el("p", "suave", datos),
    );
  }
  const lista = (l, elementos = l.elementos) => [el("h3", "", l.titulo), el("ul", "filas", ...elementos.map(fila)), l.total > l.elementos.length && elementos === l.elementos && el("p", "suave", fill(tx.deTotal, { cantidad: String(l.elementos.length), total: String(l.total) }))];

  /** Lo que respalda la respuesta: el comienzo a la vista (las dos cámaras, si hay una lista de cada una) y todo plegado. */
  function respaldo({ cifras, listas }) {
    const partes = [];
    const dos = listas.length > 1 && listas.slice(0, 2).every((l) => l.elementos.some((x) => Number.isFinite(x.barra)));
    const vistas = listas.slice(0, dos ? 2 : 1);
    const filas = dos ? A_LA_VISTA_DE_DOS : A_LA_VISTA;
    if (vistas.length) partes.push(el("div", "datos", ...vistas.flatMap((l) => lista(l, l.elementos.slice(0, filas)))));
    const plegadas = listas.filter((l, i) => i >= vistas.length || l.elementos.length > filas);
    if (cifras.length || plegadas.length) {
      const cantidad = cifras.length + plegadas.reduce((n, l) => n + l.elementos.length, 0);
      const tabla = cifras.length > 0 && el("dl", "cifras", ...cifras.map((c) => el("div", "", el("dt", "", c.etiqueta), el("dd", "", String(c.valor)))));
      partes.push(el("details", "datos", el("summary", "", fill(tx.verDatos, { cantidad: String(cantidad) })), tabla, ...plegadas.flatMap((l) => lista(l))));
    }
    return partes;
  }

  /** "¿Era esto lo que preguntabas?" (#214). Solo se envía algo si la persona dice que no y después acepta. */
  function opinion(d, pregunta) {
    const t = tx.opinion;
    const caja = el("div", "opinion");
    // El foco sigue a lo que cambia: el botón tocado desaparece.
    const mostrar = (texto, ...botones) => {
      const p = el("p", "", texto);
      p.tabIndex = -1;
      caja.replaceChildren(p, ...botones);
      return p;
    };
    const boton = (texto, alTocar) => {
      const b = el("button", "", texto);
      b.type = "button";
      b.addEventListener("click", alTocar);
      return b;
    };
    const enviarla = async () => {
      contarEvento(EVENTOS_CHAT.enviada);
      mostrar(t.enviando).focus();
      const bien = await enviarPregunta(servicio, pregunta, d);
      mostrar(bien ? t.enviada : t.falla).focus();
    };
    const pedirla = () => {
      contarEvento(EVENTOS_CHAT.no);
      mostrar(t.aviso, boton(t.enviar, enviarla), boton(t.noEnviar, () => mostrar(t.noEnviada).focus())).focus();
      caja.scrollIntoView({ block: "nearest" });
    };
    mostrar(t.pregunta, boton(t.si, () => {
      contarEvento(EVENTOS_CHAT.si);
      mostrar(t.gracias).focus();
    }), boton(t.no, pedirla));
    return caja;
  }

  function responder(d, pregunta) {
    const { entendido, mensaje, cifras = [], listas = [], opciones = [], enlaces = [], enlace, fuente, avisos = [], seguir = [] } = d;
    const boton = (texto, detalle, alTocar) => {
      const b = el("button", "sugerencia", texto, detalle && el("span", "suave", detalle));
      b.type = "button";
      b.addEventListener("click", alTocar);
      return b;
    };
    const pie = [...avisos, entendido?.texto && entendido.tipo !== "asunto" && fill(tx.entendido, { texto: entendido.texto }), fuente?.cita && fill(tx.fuente, { cita: fuente.cita, fecha: fechaDeActualizacion(fuente.actualizado) })].filter(Boolean);
    const m = delAsistente(
      el("p", "texto", mensaje),
      ...respaldo({ cifras, listas }),
      enlace && enlaceSeguro(enlace) && el("p", "", vinculo(tx.completa, enlace, "completa")),
      enlaces.length && el("p", "enlaces", ...enlaces.map((x) => vinculo(x.texto, x.enlace))),
      pie.length && el("div", "pie", ...pie.map((a) => el("p", "", a))),
      OPINABLES.includes(d.estado) && opinion(d, pregunta),
    );
    // Con `persona` se repite la pregunta con ese legislador; con `pregunta`, se envía esa.
    const botones = [...opciones.map((o) => boton(o.texto, o.detalle, () => enviar(o.pregunta ?? pregunta, o.persona, o.texto))), ...seguir.slice(0, 3).map((s) => boton(s, null, () => sugerida(s)))];
    charla.append(m, ...(botones.length ? [el("div", "sugerencias", ...botones)] : []));
  }

  async function enviar(texto, persona, visible) {
    const pregunta = texto.trim();
    if (ocupado || !pregunta) return campo.focus();
    contarEvento(enBurbuja ? EVENTOS_CHAT.preguntaEnBurbuja : EVENTOS_CHAT.preguntaEnPagina);
    const este = turno;
    ocupado = true;
    boton.disabled = true;
    nueva.hidden = false;
    for (const s of charla.querySelectorAll(".sugerencias")) s.remove();
    charla.append(el("div", "mensaje persona", el("div", "globo", el("span", "solo-lectores", `${tx.tu}: `), visible ?? pregunta)));
    const espera = delAsistente(el("span", "solo-lectores", tx.buscando), el("span", "puntos", el("i", ""), el("i", ""), el("i", "")));
    charla.append(espera);
    campo.value = "";
    ajustar();
    desplazar(zona.scrollHeight);
    const d = await preguntar(servicio, { pregunta, persona, anterior });
    // Si mientras tanto se empezó otra charla, esta respuesta ya no va.
    if (este !== turno) return;
    espera.remove();
    responder(d ?? { estado: "error", mensaje: tx.sinServicio, enlaces: enlacesDeAyuda }, pregunta);
    if (d?.entendido) anterior = d.pregunta ?? pregunta;
    ocupado = false;
    boton.disabled = false;
    const suya = [...charla.querySelectorAll(".persona")].at(-1);
    // Se ve desde la pregunta: una respuesta larga no obliga a subir.
    desplazar(suya.offsetTop - zona.offsetTop - 12);
  }

  function sugerida(texto) {
    if (!ocupado) contarEvento(EVENTOS_CHAT.sugerencia);
    enviar(texto);
  }

  /** El campo crece con lo escrito, hasta el máximo del estilo. */
  function ajustar() {
    campo.style.height = "auto";
    campo.style.height = `${campo.scrollHeight}px`;
  }
  function reiniciar() {
    turno++;
    anterior = undefined;
    ocupado = false;
    boton.disabled = false;
    nueva.hidden = true;
    charla.replaceChildren(...inicial.map((x) => x.cloneNode(true)));
    campo.focus();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    enviar(campo.value);
  });
  campo.addEventListener("input", ajustar);
  campo.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    enviar(campo.value);
  });
  // Las sugerencias del saludo vienen escritas en la página.
  charla.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pregunta]");
    if (b) sugerida(b.dataset.pregunta);
    if (e.target.closest("a[href]")) contarEvento(EVENTOS_CHAT.enlace);
  });
  nueva.addEventListener("click", reiniciar);
  raiz.hidden = false;
  // Desde la portada se llega con una de las sugerencias elegida (#ejemplo=2); ningún otro texto se envía solo.
  const ejemplo = Number(new URLSearchParams(location.hash.slice(1)).get(raiz.dataset.ejemplo) ?? NaN);
  if (tx.sugerencias[ejemplo]) {
    history.replaceState(null, "", location.pathname + location.search);
    sugerida(tx.sugerencias[ejemplo]);
  }
}
