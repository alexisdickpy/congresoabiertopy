// Remuneraciones mensuales de los legisladores (#52). Sin HTML. Lee laboratorio/datos/salarios.json, que genera
// laboratorio/salarios.py con las nóminas de cada cámara. Las cámaras van siempre por separado.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizar } from "../lib/texto.js";
import { fichas } from "./votaciones.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "salarios.json");
/** Objeto del gasto de la nómina y nombre del concepto en los textos. Los dos primeros son los de todos los meses. */
export const CONCEPTOS = { 112: "dieta", 113: "representacion", 133: "responsabilidad", 199: "otros", 114: "aguinaldo", 232: "viaticos" };
const FIJOS = [112, 113];

/** "G. 37.900.000" */
export const guaranies = (n) => `G. ${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;

/** Los meses de `desde` a `hasta`, los dos incluidos. */
export function mesesEntre(desde, hasta) {
  const salida = [];
  let [a, m] = desde.split("-").map(Number);
  for (let mes = desde; mes <= hasta; mes = `${a}-${String(m).padStart(2, "0")}`) {
    salida.push(mes);
    [a, m] = m === 12 ? [a + 1, 1] : [a, m + 1];
  }
  return salida;
}

/** { id: { dieta, representacion, presupuestado, devengado } } de un mes: solo lo fijo y sin pagos de otros meses. null: no figura. */
export function fijoDe(filas) {
  const salida = new Map();
  for (const [id, objeto, presupuestado, devengado, otroMes] of filas) {
    if (!FIJOS.includes(objeto) || otroMes) continue;
    if (!salida.has(id)) salida.set(id, { dieta: null, representacion: null, presupuestado: 0, devengado: 0 });
    const x = salida.get(id);
    x[CONCEPTOS[objeto]] += presupuestado;
    x.presupuestado += presupuestado;
    x.devengado += devengado;
  }
  return salida;
}

/** El monto que más se repite en un mes, y cuántos lo tienen. */
export function generalDe(filas) {
  const veces = new Map();
  for (const x of fijoDe(filas).values()) {
    const clave = JSON.stringify(x);
    veces.set(clave, (veces.get(clave) ?? 0) + 1);
  }
  const [clave, cantidad] = [...veces].sort((a, b) => b[1] - a[1])[0];
  return { ...JSON.parse(clave), cantidad };
}

/** Porcentaje en que el devengado es menor, por períodos seguidos: [{ desde, hasta, porcentaje }]. */
export function descuentos(serie) {
  const salida = [];
  for (const m of serie) {
    if (!m.general) continue;
    const porcentaje = Math.round((1 - m.general.devengado / m.general.presupuestado) * 1000) / 10;
    const ultimo = salida.at(-1);
    if (ultimo?.porcentaje === porcentaje) ultimo.hasta = m.mes;
    else salida.push({ desde: m.mes, hasta: m.mes, porcentaje });
  }
  return salida;
}

/** Los meses en que cambió el monto general: [{ mes, presupuestado }]. El primero es el inicial. */
export function cambios(serie) {
  const con = serie.filter((m) => m.general);
  return con.filter((m, i) => i === 0 || m.general.presupuestado !== con[i - 1].general.presupuestado).map((m) => ({ mes: m.mes, presupuestado: m.general.presupuestado }));
}

function camara(id, datos) {
  const porMes = new Map(datos.nominas.map((n) => [n.mes, n]));
  const ultima = datos.nominas.at(-1);
  const serie = mesesEntre(datos.nominas[0].mes, ultima.mes).map((mes) => {
    const n = porMes.get(mes);
    return { mes, general: n ? generalDe(n.filas) : null, incompleta: n?.incompleta ? new Set(n.filas.map((f) => f[0])).size : 0 };
  });
  const personas = fichas(new Set(datos.nominas.flatMap((n) => n.filas.map((f) => String(f[0])))))
    .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre), "es"));
  const fijo = fijoDe(ultima.filas);
  const general = serie.at(-1).general;
  // Quien dejó la banca ese mes puede figurar con la dieta sin devengar: no cobra, y va con los que son distintos.
  const actuales = personas.filter((p) => fijo.has(Number(p.id))).map((p) => ({ ...p, ...fijo.get(Number(p.id)) }));
  const comoTodos = (p) => ["dieta", "representacion", "devengado"].every((k) => p[k] === general[k]);
  return {
    id,
    fuente: datos.fuente,
    leido: datos.leido,
    desde: datos.nominas[0].mes,
    ultima: { mes: ultima.mes, nomina: ultima.nomina },
    general,
    distintos: actuales.filter((p) => !comoTodos(p)).sort((a, b) => b.presupuestado - a.presupuestado),
    iguales: actuales.filter(comoTodos),
    serie,
    sinNomina: serie.filter((m) => !m.general).map((m) => m.mes),
    incompletas: serie.filter((m) => m.incompleta).map((m) => ({ mes: m.mes, cantidad: m.incompleta })),
    descuentos: descuentos(serie),
    cambios: cambios(serie),
    personas,
  };
}

let guardado;

/** { camaras: [senado, diputados], paraNavegador() }. Una cámara sin datos no está. */
export function salarios() {
  if (guardado) return guardado;
  const datos = JSON.parse(readFileSync(RUTA, "utf-8"));
  const camaras = ["senado", "diputados"].filter((id) => datos[id]).map((id) => camara(id, datos[id]));
  /** Las nóminas por persona. Cada fila: [mes, objeto, presupuestado, devengado, otro mes]; el mes es su posición en `meses`. */
  const paraNavegador = () =>
    Object.fromEntries(camaras.map((c) => {
      const meses = c.serie.map((m) => m.mes);
      const nominas = Object.fromEntries(datos[c.id].nominas.map((n) => [n.mes, n.nomina]));
      const personas = Object.fromEntries(c.personas.map((p) => [p.id, { nombre: p.nombre, sigla: p.sigla, url: p.url, foto: p.foto, filas: [] }]));
      for (const n of datos[c.id].nominas) for (const [id, ...fila] of n.filas) personas[id].filas.push([meses.indexOf(n.mes), ...fila]);
      return [c.id, { meses, nominas, incompletas: c.incompletas.map((m) => m.mes), personas }];
    }));
  guardado = { camaras, paraNavegador };
  return guardado;
}
