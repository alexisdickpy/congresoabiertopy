// Quiénes apoyaron al Ejecutivo (#163): por cámara y por gobierno, tres grupos de legisladores según la
// parte de sus votos emitidos que fue a favor de lo que pidió el Poder Ejecutivo. Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Solo votaciones nominales sobre expedientes con iniciativa del Poder Ejecutivo, de cualquier tipo
//   (proyectos de ley, acuerdos, intervenciones), ingresados desde el inicio del primer gobierno de la lista.
//   El gobierno es el que estaba en funciones el día del ingreso.
// - Solo aquellas en que votar SI es aceptar el pedido: primer o segundo trámite y un texto oficial que diga
//   que se vota la aprobación (esDeAprobacion). Lo que no se reconoce queda fuera: vetos, tercer trámite,
//   mociones, dictámenes, postergaciones y montos sueltos del presupuesto.
// - Solo las divididas: al menos DESACUERDO de los votos emitidos fuera de la opción más votada.
// - Un mismo expediente cuenta una vez por día y cámara: la primera votación que cumple.
// - AUSENTE y NO VOTA no son votos emitidos. La abstención es voto emitido, pero no a favor.
// - Las cámaras nunca se suman y el partido no interviene en los grupos.

import { indice, valor } from "./ficha.js";
import { comparativa } from "./legisladores.js";
import { esVotoEmitido } from "./mayoria.js";
import { DESACUERDO, nombreCorto } from "./parecidos.js";
import { clasePartido, siglaDe } from "./partidos.js";
import * as rutas from "./rutas.js";
import { legible, recortar } from "./texto.js";
import { textos } from "./contenido.js";

/** Gobiernos del período, por fecha de asunción. El dato no está en la API: es propio y de conocimiento público. */
export const GOBIERNOS = [
  { clave: "pena", desde: "2023-08-15" },
  { clave: "alliana", desde: "2026-11-06" },
];
export const CONSOLIDADO = "consolidado";
/** Con esta parte de los votos emitidos a favor, o más, "casi siempre". */
export const CASI_SIEMPRE = 0.75;
/** Con esta parte o menos, "casi nunca". */
export const CASI_NUNCA = 0.25;
/** Votaciones que necesita una combinación de gobierno y cámara para mostrar grupos. */
export const MINIMO_VOTACIONES = 5;
export const MINIMO_EMITIDOS = 4;
/** Votos emitidos que necesita una persona: un tercio de las votaciones y nunca menos de MINIMO_EMITIDOS. */
export const minimoDe = (votaciones) => Math.max(MINIMO_EMITIDOS, Math.ceil(votaciones / 3));

const SENTIDOS = new Set(["SI", "NO", "ABSTENCIÓN/BLANCO", "AUSENTE", "NO VOTA"]);
const limpio = (t) => String(t ?? "").replace(/\s+/g, " ").trim();

/** Gobierno en funciones en una fecha ISO, o null si es anterior al primero de la lista. */
export const gobiernoDe = (fecha) => GOBIERNOS.findLast((g) => fecha && fecha >= g.desde)?.clave ?? null;

/**
 * Si votar SI es aceptar el expediente. Diputados lo dice como "(Si) Aprobación en general…", en la
 * observación o en la descripción; el Senado, al final de la descripción ("… el proyecto de Ley en general", "… el Acuerdo Constitucional").
 */
export function esDeAprobacion(v) {
  if (!/^(Primer|Segundo) trámite constitucional$/i.test(limpio(v.tramitacion?.descripcionEtapa))) return false;
  const observacion = limpio(v.observacion);
  if (/DIPUTADOS/i.test(v.tramitacion?.camaraTramite ?? "")) return /(^|\s)(\(s[ií]\)|s[ií]:) aprobaci[oó]n(?! de las modificaciones)/i.test(`${limpio(v.descripcion)} ${observacion}`);
  if (/\bs[ií]\s*=/i.test(observacion)) return false;
  return /votaci[oó]n electr[oó]nica (la aprobaci[oó]n del |el pedido de |el )?(proyecto de ley( en general)?( con modificaciones)?|acuerdo( constitucional)?( correspondiente)?( del poder ejecutivo)?|cap[ií]tulo \d+)\.?( \([^)]*\))?$/i.test(limpio(v.descripcion));
}

/** Si al menos DESACUERDO de los votos emitidos quedó fuera de la opción más votada. */
export function dividida(sentidos) {
  const emitidos = sentidos.filter(esVotoEmitido);
  const mayor = Math.max(0, ...[...new Set(emitidos)].map((s) => emitidos.filter((x) => x === s).length));
  return emitidos.length > 0 && emitidos.length - mayor >= DESACUERDO * emitidos.length;
}

/** Grupo según los votos a favor: 0 casi siempre, 1 a veces, 2 casi nunca. */
export const grupoDe = (aFavor, emitidos) => (aFavor / emitidos >= CASI_SIEMPRE ? 0 : aFavor / emitidos <= CASI_NUNCA ? 2 : 1);

/** Tipo de pedido, para nombrarlo en la página: ley, intervencion o acuerdo. */
const tipoDe = (p) => {
  const t = valor(p.tipoProyecto) ?? "";
  return /^PROYECTO DE LEY/i.test(t) ? "ley" : /^INTERVENCI/i.test(t) ? "intervencion" : /^ACUERDO/i.test(t) ? "acuerdo" : "otro";
};

const resultados = new Map();

/**
 * Sección "Quiénes apoyaron al Ejecutivo": por cámara, sus votaciones y personas y, por gobierno (y el
 * consolidado), qué votaciones cuentan y quiénes están en cada grupo.
 */
export function apoyo(periodo) {
  if (resultados.has(periodo)) return resultados.get(periodo);
  const i = indice(periodo);
  const titulos = new Map(textos.apoyo.titulos.map((t) => [t.proyecto, t.titulo]));
  const camaras = comparativa(periodo).camaras.map(({ camara, filas }) => {
    const vistos = new Set();
    const votaciones = [...i.votaciones.values()]
      .filter((v) => v.tramitacion?.camaraTramite === camara && v.proyecto?.iniciativa === "PODER EJECUTIVO")
      .map((v) => ({ v, votos: i.votos.get(v.idVotacion) ?? [], gobierno: gobiernoDe(v.proyecto._propio?.fechaIngresoExpediente) }))
      .filter(({ v, votos, gobierno }) => gobierno && esDeAprobacion(v) && votos.every((x) => SENTIDOS.has(x.sentidoVotacion)) && dividida(votos.map((x) => x.sentidoVotacion)))
      .map((x) => ({ ...x, fechaIso: x.v.tramitacion._propio?.fechaTramite ?? "" }))
      .sort((a, b) => a.fechaIso.localeCompare(b.fechaIso) || a.v.idVotacion - b.v.idVotacion)
      .filter(({ v, fechaIso }) => {
        const clave = `${v.proyecto.idProyecto}|${fechaIso}`;
        return !vistos.has(clave) && vistos.add(clave);
      });
    const votosDe = new Map(filas.map((f) => [f.id, []]));
    votaciones.forEach(({ votos }, n) => {
      for (const x of votos) {
        const suyos = votosDe.get(Number(x.idLegislador));
        if (suyos) suyos[n] = x.sentidoVotacion;
      }
    });
    const personas = filas.map((f) => ({
      id: f.id,
      slug: f.slug,
      url: f.url,
      nombre: f.nombre,
      corto: nombreCorto(f.nombre, f.apellidos),
      vigente: f.vigente,
      sigla: siglaDe(f.mayoriaPartido.grupo),
      clase: clasePartido(f.mayoriaPartido.grupo),
      foto: f.foto,
      fotoChica: f.foto && rutas.fotoChica(periodo, f.id),
      votos: Array.from(votaciones, (_, n) => votosDe.get(f.id)[n] ?? null),
    }));
    const vistas = [CONSOLIDADO, ...GOBIERNOS.map((g) => g.clave)].map((gobierno) => {
      const cuales = votaciones.flatMap((x, n) => (gobierno === CONSOLIDADO || x.gobierno === gobierno ? [n] : []));
      const minimo = minimoDe(cuales.length);
      const cuentas = personas.map((p) => {
        const suyos = cuales.map((n) => p.votos[n]);
        return { enLista: suyos.some(Boolean), sinVoto: suyos.filter((s) => s && !esVotoEmitido(s)).length, emitidos: suyos.filter(esVotoEmitido).length, aFavor: suyos.filter((s) => s === "SI").length };
      });
      const suficiente = cuales.length >= MINIMO_VOTACIONES;
      const entran = suficiente ? personas.map((_, n) => n).filter((n) => cuentas[n].emitidos >= minimo) : [];
      const deSigla = new Map();
      for (const n of entran) deSigla.set(personas[n].sigla, (deSigla.get(personas[n].sigla) ?? 0) + 1);
      const orden = (a, b) => deSigla.get(personas[b].sigla) - deSigla.get(personas[a].sigla) || String(personas[a].sigla).localeCompare(String(personas[b].sigla), "es") || a - b;
      return {
        gobierno,
        votaciones: cuales,
        suficiente,
        minimo,
        cuentas,
        grupos: [0, 1, 2].map((g) => entran.filter((n) => grupoDe(cuentas[n].aFavor, cuentas[n].emitidos) === g).sort(orden)),
        // Figuran en alguna de estas listas, pero emitieron muy pocos votos: van aparte, con sus cifras.
        fuera: suficiente ? personas.map((_, n) => n).filter((n) => cuentas[n].enLista && cuentas[n].emitidos < minimo) : [],
        siglas: [...deSigla].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "es")).map(([sigla]) => sigla),
      };
    });
    return {
      camara,
      votaciones: votaciones.map(({ v, gobierno, fechaIso }) => ({
        id: v.idVotacion,
        gobierno,
        tipo: tipoDe(v.proyecto),
        fecha: valor(v.tramitacion.fechaTramite),
        fechaIso,
        titulo: titulos.get(v.proyecto.idProyecto) ?? recortar(legible(limpio(v.proyecto.acapite)), 120),
        url: tipoDe(v.proyecto) === "ley" ? rutas.votacion(v.idVotacion) : valor(v.proyecto.appURL) ?? rutas.votacionSilpy(v.idVotacion),
      })),
      personas,
      vistas,
    };
  });
  const resultado = { periodo, camaras };
  resultados.set(periodo, resultado);
  return resultado;
}
