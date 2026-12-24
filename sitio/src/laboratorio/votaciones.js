// Votaciones de Diputados tomadas de las planillas de Sesión Digital (#195). Sin HTML. Lee
// laboratorio/datos/votaciones-diputados.json, que genera laboratorio/votaciones.py.
//
// Criterios:
// - "Nueva": la que no está en los datos abiertos del Congreso (enApi vacío).
// - La planilla nombra a quienes votaron. Los demás no se cuentan ni se llaman ausentes.
// - Partido: el que registra la API, como en el resto de las votaciones del sitio.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { existeEnDatos, fuente, personas } from "../lib/datos.js";
import { nombreCorto } from "../lib/parecidos.js";
import { clasePartido, siglaDe } from "../lib/partidos.js";
import * as rutas from "../lib/rutas.js";
import { legible } from "../lib/texto.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "votaciones-diputados.json");
const PERIODO = "2023-2028";
export const TIPOS = ["proyecto", "mocion", "quorum"];

/** Nombre corto, con el apellido completo si empieza con partícula ("Da Rosa"). */
function corto(nombre, apellidos) {
  const n = nombreCorto(nombre, apellidos);
  if (!/\s(da|de|del|la)$/i.test(n)) return n;
  const partes = legible(apellidos).split(" ");
  const fin = partes.findIndex((x) => !/^(da|de|del|la)$/i.test(x));
  return [n.split(" ").slice(0, -1).join(" "), ...partes.slice(0, fin + 1)].join(" ");
}

let guardado;

export function votacionesLaboratorio() {
  if (guardado) return guardado;
  const d = JSON.parse(readFileSync(RUTA, "utf-8"));
  const nuevas = d.votaciones.filter((v) => !v.enApi);
  const abiertas = fuente(PERIODO, "votaciones.json").filter((v) => v.tramitacion?.camaraTramite === "CAMARA DE DIPUTADOS");
  const fechaDe = (v) => v.tramitacion._propio.fechaTramite;

  // Meses desde la primera sesión con planillas: las que ya estaban y las que se suman.
  const meses = new Map();
  const mes = (fecha) => {
    const id = fecha.slice(0, 7);
    if (!meses.has(id)) meses.set(id, { id, abiertas: 0, nuevas: 0 });
    return meses.get(id);
  };
  const desde = d.votaciones[0].fecha;
  for (const v of abiertas) if (fechaDe(v) >= desde) mes(fechaDe(v)).abiertas++;
  for (const v of nuevas) mes(v.fecha).nuevas++;

  guardado = {
    datos: d,
    desde,
    hasta: d.votaciones.at(-1).fecha,
    nuevas: nuevas.length,
    porTipo: Object.fromEntries(TIPOS.map((t) => [t, nuevas.filter((v) => v.tipo === t).length])),
    coinciden: d.votaciones.length - nuevas.length,
    ultimaAbierta: abiertas.map(fechaDe).sort().at(-1),
    posteriores: nuevas.filter((v) => v.fecha > abiertas.map(fechaDe).sort().at(-1)).length,
    meses: [...meses.values()].sort((a, b) => a.id.localeCompare(b.id)),
    paraNavegador: () => paraNavegador(d),
  };
  return guardado;
}

/** Lo que el navegador necesita de cada diputado de `presentes` (Set de identificadores, como texto). */
export function fichas(presentes) {
  const slugs = new Map(personas().flatMap((p) => p.legisladores.map((l) => [String(l.idLegislador), p.slug])));
  return fuente(PERIODO, "legisladores.json")
    .filter((l) => presentes.has(String(l.idLegislador)))
    .map((l) => {
      const id = String(l.idLegislador);
      const nombre = legible(`${l.nombres} ${l.apellidos}`);
      return {
        id,
        nombre,
        corto: corto(nombre, l.apellidos),
        sigla: siglaDe(l.partidoPolitico),
        clase: clasePartido(l.partidoPolitico),
        url: rutas.legislador(slugs.get(id)),
        foto: existeEnDatos(`fotos/${PERIODO}/${id}.jpg`) ? rutas.fotoChica(PERIODO, id) : null,
      };
    });
}

/** Votaciones para el navegador, de la más reciente a la más antigua. Los votos van como posiciones en `diputados`. */
function paraNavegador(d) {
  const diputados = fichas(new Set(d.votaciones.flatMap((v) => Object.keys(v.votos))));
  // Por partido, del más numeroso al menos, para que cada bloque de votos agrupe los colores.
  const tamano = new Map();
  for (const x of diputados) tamano.set(x.sigla, (tamano.get(x.sigla) ?? 0) + 1);
  diputados.sort((a, b) => tamano.get(b.sigla) - tamano.get(a.sigla) || a.sigla.localeCompare(b.sigla, "es") || a.nombre.localeCompare(b.nombre, "es"));
  const lugar = new Map(diputados.map((x, i) => [x.id, i]));
  return {
    diputados,
    votaciones: [...d.votaciones].reverse().map((v) => ({
      id: v.id,
      fecha: v.fecha,
      hora: v.hora,
      tipo: v.tipo,
      nueva: !v.enApi,
      rotulo: v.rotulo,
      asunto: v.asunto,
      expedientes: v.expedientes,
      proyecto: v.proyectos[0] ?? null,
      si: v.si,
      no: v.no,
      resultado: v.resultado,
      url: v.pdf ?? v.url,
      votos: ["SI", "BLANCO", "NO"].map((k) =>
        Object.entries(v.votos).filter(([, x]) => x === k).map(([id]) => lugar.get(id)).sort((a, b) => a - b),
      ),
    })),
  };
}
