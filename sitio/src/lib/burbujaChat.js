// Burbuja de chat (#169): abre y cierra la ventana, y elige las sugerencias según la página. Se usa en el navegador.
import { contarEvento, EVENTOS_CHAT } from "./contador.js";
import { fill } from "./rellenar.js";

/** Segundos hasta que asoma el saludo. Una sola vez por visita, y nunca si ya se usó o se quitó. */
const DEMORA_SALUDO = 5;
const YA_SALUDO = "burbuja-saludo";

/** Sección de una dirección y, en una ficha, su último tramo: /leyes/7513/ → { seccion: "ley", clave: "7513" }. */
export function lugarDe(ruta) {
  const [seccion, clave] = ruta.split("/").filter(Boolean);
  const ficha = { leyes: "ley", legisladores: "legislador", partidos: "partido" }[seccion];
  const esFicha = ficha === "ley" ? /^\d+$/.test(clave ?? "") : ficha && clave && !["mapa", "votaciones-nominales", "coincidencia"].includes(clave);
  return esFicha ? { seccion: ficha, clave } : { seccion: seccion ?? "portada" };
}

/** Preguntas para empezar en esa página. `nombre`: el de la persona o el partido, o el número de la ley. */
export function sugerenciasDe(textos, seccion, nombre) {
  const propias = Object.hasOwn(textos, seccion) ? textos[seccion] : null;
  if (!propias || (propias.some((s) => s.includes("{nombre}")) && !nombre)) return textos.general;
  return propias.map((s) => fill(s, { nombre: nombre ?? "" }));
}

const recordar = {
  ver: () => { try { return sessionStorage.getItem(YA_SALUDO); } catch { return "1"; } },
  poner: () => { try { sessionStorage.setItem(YA_SALUDO, "1"); } catch { /* Sin almacenamiento, no se saluda. */ } },
};

export function iniciarBurbuja(raiz) {
  const [boton, ventana, saludo, abrirSaludo, quitarSaludo] = [".boton", ".ventana", ".saludo", ".abrir-saludo", ".quitar-saludo"].map((s) => raiz.querySelector(s));
  const enCelular = matchMedia("(max-width: 40rem)");
  let marco;

  function mostrar(abierta) {
    saludo.hidden = true;
    recordar.poner();
    if (abierta && !marco) {
      contarEvento(EVENTOS_CHAT.burbujaAbierta);
      const { seccion, clave } = lugarDe(location.pathname);
      const nombre = seccion === "ley" ? clave : document.querySelector("main h1")?.textContent.trim().split(" · ").at(-1);
      marco = document.createElement("iframe");
      marco.title = ventana.getAttribute("aria-label");
      // Lo que sigue a # no sale del navegador.
      marco.src = `${raiz.dataset.direccion}#${new URLSearchParams({ seccion, nombre: nombre ?? "" })}`;
      ventana.append(marco);
    }
    ventana.hidden = !abierta;
    boton.setAttribute("aria-expanded", String(abierta));
    boton.setAttribute("aria-label", abierta ? boton.dataset.cerrar : boton.dataset.abrir);
    // En el celular la ventana tapa la página: que no se mueva por detrás.
    document.documentElement.style.overflow = abierta && enCelular.matches ? "hidden" : "";
    if (abierta) marco.focus();
    else boton.focus();
  }

  boton.addEventListener("click", () => mostrar(ventana.hidden));
  abrirSaludo.addEventListener("click", () => {
    contarEvento(EVENTOS_CHAT.saludoAbierto);
    mostrar(true);
  });
  quitarSaludo.addEventListener("click", () => {
    saludo.hidden = true;
    recordar.poner();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !ventana.hidden) mostrar(false);
  });
  // El chat, que es otra página, avisa cuando se lo cierra desde adentro.
  addEventListener("message", (e) => {
    if (e.origin === location.origin && e.source === marco?.contentWindow && e.data === "cerrar-chat") mostrar(false);
  });
  // El chat abierto sigue el modo claro u oscuro de la página.
  new MutationObserver(() => {
    const suya = marco?.contentDocument?.documentElement;
    if (!suya) return;
    if (document.documentElement.dataset.modo) suya.dataset.modo = document.documentElement.dataset.modo;
    else delete suya.dataset.modo;
  }).observe(document.documentElement, { attributeFilter: ["data-modo"] });

  raiz.hidden = false;
  // Mientras se ve el chat de la portada, la burbuja sobra, y en el celular taparía su botón de enviar.
  const otroChat = document.querySelector(".chat-portada");
  if (otroChat) new IntersectionObserver(([e]) => (raiz.hidden = e.isIntersecting && ventana.hidden), { rootMargin: "0px 0px -20% 0px" }).observe(otroChat);
  if (!recordar.ver()) setTimeout(() => (saludo.hidden = !ventana.hidden || Boolean(recordar.ver())), DEMORA_SALUDO * 1000);
}
