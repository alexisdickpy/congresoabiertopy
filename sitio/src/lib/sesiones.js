// Sesiones de la Cámara de Diputados y su control de quórum (#185). Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Fuente: Sesión Digital, de la Cámara de Diputados (importador/diputados.py), no la API de datos abiertos.
// - Cada sesión está en uno solo de tres estados: sin quórum en el control del inicio; comenzó y se levantó
//   después por falta de quórum; ninguna de las dos. Los textos oficiales se muestran tal cual.
// - Ordinarias y extraordinarias se cuentan aparte. De cada ordinaria sin quórum al inicio se dice si ese mismo
//   día hubo una extraordinaria que sí comenzó.
// - No hay datos del Senado: la página lo explica y no compara las cámaras.

import { fuente } from "./datos.js";

/** Estados, en el orden de la leyenda, con el valor que guarda el importador. */
export const ESTADOS = [
  { clave: "inicio", valor: "sin quórum al inicio" },
  { clave: "levantada", valor: "levantada por falta de quórum" },
  { clave: "ninguna", valor: "ninguna de las dos" },
];
const claveDe = new Map(ESTADOS.map((e) => [e.valor, e.clave]));
export const TIPOS = ["ORDINARIA", "EXTRAORDINARIA"];

/** Fecha ISO como dd/mm/aaaa. */
export const fechaCorta = (iso) => iso.split("-").reverse().join("/");

const contar = (sesiones) => ({
  total: sesiones.length,
  ...Object.fromEntries(ESTADOS.map(({ clave }) => [clave, sesiones.filter((s) => s.estado === clave).length])),
});

const porPeriodo = new Map();

/** { desde, hasta, sesiones (de la más antigua a la más nueva), tipos, ordinariasSinInicio, conExtraordinaria } */
export function sesionesDiputados(periodo) {
  if (porPeriodo.has(periodo)) return porPeriodo.get(periodo);
  const sesiones = fuente(periodo, "sesiones-diputados.json")
    .map((s) => {
      const estado = claveDe.get(s._propio.estado);
      if (!estado) throw new Error(`Estado de sesión desconocido: ${s._propio.estado}`);
      return {
        id: s.idSesion, url: s.url, tipo: s._propio.tipo, iso: s._propio.fecha, fecha: fechaCorta(s._propio.fecha),
        anio: s._propio.fecha.slice(0, 4), inicio: s.horaInicio, estado,
        // "00:00" es la hora que la fuente deja cuando no la cargó.
        fin: s.horaFin === "00:00" ? null : s.horaFin,
        texto: s.cierre ?? s.controlInicial,
      };
    })
    .sort((a, b) => a.iso.localeCompare(b.iso) || (a.inicio ?? "").localeCompare(b.inicio ?? "") || a.id.localeCompare(b.id));
  for (const s of sesiones) {
    const otra = sesiones.find((x) => x.iso === s.iso && x.tipo === "EXTRAORDINARIA" && x.estado !== "inicio");
    s.extraordinaria = s.tipo === "ORDINARIA" && s.estado === "inicio" ? (otra?.url ?? null) : null;
  }
  const sinInicio = sesiones.filter((s) => s.tipo === "ORDINARIA" && s.estado === "inicio");
  const r = {
    desde: sesiones[0].fecha,
    hasta: sesiones.at(-1).fecha,
    sesiones,
    tipos: TIPOS.map((tipo) => {
      const suyas = sesiones.filter((s) => s.tipo === tipo);
      const anios = [...new Set(suyas.map((s) => s.anio))].map((anio) => {
        const delAnio = suyas.filter((s) => s.anio === anio);
        return { anio, sesiones: delAnio, ...contar(delAnio) };
      });
      return { tipo, anios, ...contar(suyas) };
    }),
    ordinariasSinInicio: sinInicio.length,
    conExtraordinaria: sinInicio.filter((s) => s.extraordinaria).length,
  };
  porPeriodo.set(periodo, r);
  return r;
}
