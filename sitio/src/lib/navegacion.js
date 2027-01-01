// Menú principal y vistas de análisis. Único lugar donde se arman (alcance acordado en #51): el
// encabezado y la portada leen estas listas, de modo que el rediseño de la Fase 4 (#14) cambie el menú
// sin tocar las páginas. Las direcciones salen de lib/rutas.js. Cada vista de análisis nueva (#37, #44,
// #45, #54, #57) se agrega a vistasDeAnalisis, y a menuPrincipal si lleva entrada propia.

import * as rutas from "./rutas.js";
import { textos } from "./contenido.js";
const tx = textos.general.menu;
const txc = textos.general.comunes;

/**
 * Vistas de análisis, en el orden de la portada; el del menú está en menuPrincipal (#243). `menu` es el nombre corto de su entrada; `titulo` y
 * `descripcion`, los de la portada. Con `portada: false` la vista está en el menú y no en la portada; con
 * `portadaAlFinal`, su tarjeta va a lo ancho debajo de las demás. `incluye` son otras direcciones que
 * marcan su entrada del menú. Con `urlMenu`, la entrada del menú lleva a esa dirección y la de la vista
 * sigue marcándola: "Partidos" lleva al índice de partidos (#93) y la coincidencia queda dentro. Con
 * `enMenu: false`, la vista no tiene entrada propia en el menú. "Datos abiertos" está solo en el pie (#124).
 */
export const vistasDeAnalisis = () => [
  {
    clave: "votaciones",
    url: rutas.votaciones(),
    incluye: [rutas.carpetaVotaciones()],
    menu: tx.votaciones,
    titulo: tx.votacionesYPosicionDeCada,
    descripcion: tx.lasVotacionesNominalesSobreProyectos,
    portadaAlFinal: true,
  },
  {
    clave: "coincidencia",
    url: rutas.coincidencia(),
    urlMenu: rutas.partidos(),
    incluye: [rutas.carpetaVotosPorTema(), rutas.parecidos()],
    menu: tx.partidos,
    titulo: txc.coincidenciaDeVotosEntrePartidos,
    descripcion: tx.queTanSeguidoVotaronIgual,
  },
  {
    // Va en la portada debajo de la coincidencia entre partidos (#159); en el menú la marca "Partidos".
    clave: "parecidos",
    url: rutas.parecidos(),
    enMenu: false,
    titulo: textos.parecidos.pagina.titulo,
    descripcion: textos.parecidos.pagina.bajada,
  },
  {
    // Sección de la página de quiénes votan parecido (#163): sin entrada en el menú y, en la portada, solo
    // una tarjeta de enlace, sin vista previa (components/AnalisisPortada.astro).
    clave: "apoyo",
    url: rutas.apoyo(),
    enMenu: false,
    portada: false,
    titulo: textos.apoyo.pagina.titulo,
    descripcion: textos.apoyo.pagina.bajada,
  },
  {
    // Desde #124 es una sección de la página de partidos: sin entrada propia en el menú ni, desde #218, en la portada.
    clave: "temas",
    url: rutas.votosPorTema(),
    enMenu: false,
    portada: false,
    titulo: tx.votosDePartidosPorTema,
    descripcion: tx.comoVotaronLosLegisladoresDe,
  },
  {
    // En la portada, solo la lista de más "rebeldes" (#57); la de más "ausentes" está en la página.
    clave: "rankings",
    url: rutas.rankings(),
    incluye: [rutas.votacionesNominales()],
    menu: tx.rankings,
    titulo: tx.masRebeldes,
    descripcion: tx.legisladoresQueMasVecesVotaron,
  },
];

/** Entrada del menú de una vista de análisis. */
function entradaDeVista(clave) {
  const v = vistasDeAnalisis().find((x) => x.clave === clave);
  return { url: v.urlMenu ?? v.url, texto: v.menu, incluye: [...(v.incluye ?? []), ...(v.urlMenu ? [v.url] : [])] };
}

/**
 * Entradas del menú principal, en orden (#243). Con `soloEscritorio`, no se ve en pantallas angostas (#218): ahí queda en el
 * pie. Con `externo`, se abre en una pestaña nueva. Los proyectos de ley no tienen entrada: están al final de Leyes.
 */
export const menuPrincipal = () => [
  { url: rutas.leyes(), texto: tx.leyes, incluye: [rutas.proyectos()] },
  entradaDeVista("coincidencia"),
  { url: rutas.legisladores(), texto: tx.legisladores },
  entradaDeVista("rankings"),
  { url: rutas.viajesOficiales(), texto: tx.viajes },
  { url: rutas.debate(), texto: tx.debate },
  entradaDeVista("votaciones"),
  { url: rutas.estadisticas(), texto: tx.estadisticas, incluye: [rutas.sesionesSinQuorum(), rutas.asistencia(), rutas.asistencia("senadores")] },
  { url: rutas.testAfinidad(), texto: txc.testDeAfinidad },
  { url: rutas.botTelegram(), texto: tx.botDeTelegram, externo: true },
  { url: rutas.documentacionApi(), texto: tx.api, soloEscritorio: true },
  { url: rutas.documentacionMcp(), texto: tx.mcp, soloEscritorio: true },
  { url: rutas.chat(), texto: tx.chat },
  { url: rutas.contacto(), texto: tx.contacto },
  { url: rutas.buscar(), texto: tx.buscarLeyes },
];

/**
 * Entrada del menú que corresponde a una dirección: la de ruta más larga que la contiene, contando su
 * `incluye`, para que /legisladores/votaciones-nominales/ marque "Rankings" y no también "Legisladores".
 */
export function entradaActual(entradas, pathname) {
  const largo = (e) => Math.max(...[e.url, ...(e.incluye ?? [])].filter((u) => pathname.startsWith(u)).map((u) => u.length), -1);
  return entradas.filter((e) => largo(e) >= 0).sort((a, b) => largo(b) - largo(a))[0];
}
