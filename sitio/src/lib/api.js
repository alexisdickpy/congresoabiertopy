// API pública de solo lectura (#205): archivos JSON que la compilación deja en /api/v1/, sin servidor.
// Aquí están el sobre común de cada archivo (cita, licencia, período y fecha) y el índice; los conjuntos de
// datos, en lib/apiConjuntos.js. Cómo agregar uno: docs/api.md. Sin HTML.
//
// Las direcciones y los campos publicados en v1 no se quitan ni cambian de significado; agregar campos o
// conjuntos no rompe a quien ya la usa. Un cambio incompatible va en /api/v2/.

import { CONJUNTOS } from "./apiConjuntos.js";
import { actualizacion, cita } from "./catalogo.js";
import { periodos } from "./datos.js";
import * as rutas from "./rutas.js";
import { textos } from "./contenido.js";
const tx = textos.api;

export const VERSION = "v1";
export const INDICE = "index.json";

/** Origen de los datos de un conjunto, con su cita y su licencia (LICENSE-DATOS.md). */
const FUENTES = {
  congreso: () => {
    const f = cita();
    return { cita: f.cita, licencia: { nombre: f.licencia, url: "https://creativecommons.org/licenses/by/4.0/deed.es" }, fuente: { nombre: f.nombre, url: f.url } };
  },
  // No indica una licencia: se dice así, sin atribuirle la de los datos abiertos.
  sesionDigital: () => ({
    cita: tx.fuentes.sesionDigitalCita,
    licencia: { nombre: tx.fuentes.sesionDigitalLicencia, url: rutas.licenciaDatos() },
    fuente: { nombre: tx.fuentes.sesionDigitalNombre, url: rutas.sesionDigital() },
  }),
};

/** Período legislativo de los listados: el vigente. */
export const periodoVigente = () => periodos().find((p) => p.vigente).id;

/** Un archivo completo: `meta` con la cita, la licencia, el período y la fecha, y `datos`. */
function sobre({ conjunto, fuente, avisos, periodos: ids, web }, datos) {
  return {
    meta: {
      api: VERSION,
      conjunto,
      periodos: ids,
      actualizado: actualizacion().iso,
      ...FUENTES[fuente](),
      publicadoPor: tx.fuentes.publicadoPor,
      avisos: avisos.map((a) => tx.avisos[a]),
      web: web ? rutas.absoluta(web) : null,
      documentacion: rutas.absoluta(rutas.documentacionApi()),
    },
    datos,
  };
}

/** Ruta de un archivo: el patrón con sus partes variables completas. */
const completar = (patron, parametros) => patron.replace(/\{(\w+)\}/g, (_, nombre) => encodeURIComponent(parametros[nombre]));

const textosDe = (id) => tx.conjuntos.find((c) => c.id === id);

let conjuntosCache;
/** Conjuntos con sus textos y, en cada archivo, sus entradas con la ruta ya completa. */
export function conjuntos() {
  if (conjuntosCache) return conjuntosCache;
  const periodo = periodoVigente();
  conjuntosCache = CONJUNTOS.map((c) => {
    const t = textosDe(c.id);
    if (!t) throw new Error(`Falta el texto del conjunto ${c.id} en contenido/api.json`);
    return {
      ...c,
      nombre: t.nombre,
      descripcion: t.descripcion,
      archivos: c.archivos.map((a, n) => {
        if (!t.archivos[n]) throw new Error(`Falta el texto de ${a.patron} en contenido/api.json`);
        return {
          patron: a.patron,
          titulo: t.archivos[n].titulo,
          descripcion: t.archivos[n].descripcion,
          entradas: a.entradas(periodo).map((e) => ({ ...e, ruta: completar(a.patron, e.parametros) })),
        };
      }),
    };
  });
  return conjuntosCache;
}

/** Índice: todas las direcciones disponibles, con cuántos archivos tiene cada una y un ejemplo. */
function datosDelIndice() {
  return {
    nombre: tx.pagina.titulo,
    base: rutas.absoluta(rutas.carpetaApi()),
    conjuntos: conjuntos().map((c) => ({
      id: c.id,
      nombre: c.nombre,
      descripcion: c.descripcion,
      fuente: FUENTES[c.fuente]().cita,
      archivos: c.archivos.map((a) => ({
        direccion: rutas.archivoApi(a.patron),
        titulo: a.titulo,
        descripcion: a.descripcion,
        cantidad: a.entradas.length,
        ejemplo: a.entradas.length ? rutas.archivoApi(a.entradas[0].ruta) : null,
      })),
    })),
    masInformacion: {
      diccionario: rutas.absoluta(rutas.archivoDatos("diccionario.json")),
      archivosCompletos: rutas.absoluta(rutas.datosAbiertos()),
      metodologia: rutas.absoluta(rutas.metodologia()),
    },
  };
}

/** Todos los archivos de la API: su ruta dentro de /api/v1/ y una función que arma su contenido. */
export function archivosDeLaApi() {
  const texto = (valor) => `${JSON.stringify(valor)}\n`;
  return [
    {
      ruta: INDICE,
      contenido: () =>
        texto(sobre({ conjunto: "indice", fuente: "congreso", avisos: ["independiente", "propio", "partidoActual", "ausente", "camaras", "sesiones"], periodos: [periodoVigente()], web: rutas.documentacionApi() }, datosDelIndice())),
    },
    ...conjuntos().flatMap((c) =>
      c.archivos.flatMap((a) =>
        a.entradas.map((e) => ({ ruta: e.ruta, contenido: () => texto(sobre({ conjunto: c.id, fuente: c.fuente, avisos: c.avisos, periodos: e.periodos, web: e.web }, e.datos())) })),
      ),
    ),
  ];
}
