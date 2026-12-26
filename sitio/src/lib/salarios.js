// Salario de cada legislador para su ficha (#52): lo que figura en la nómina mensual que publica su cámara. Sin HTML. Lee
// datos/propios/salarios.json. Las cámaras no se suman ni se comparan.
//
// Criterios:
// - "Por mes" es la dieta más los gastos de representación de la última nómina en que figura con un monto devengado, sin
//   pagos que correspondan a otro mes.
// - "Acumulado" es la suma de esos dos conceptos en todas las nóminas publicadas del período, con los pagos de otro mes.
//   No cuenta las filas que la nómina pone sin devengar (devengado 0): son de quien ya había dejado la banca.
// - Los demás conceptos van aparte, cada uno con su suma. Los pasajes y viáticos no son remuneración.
// - No se estiman los meses sin nómina, ni aquellos en que la nómina está incompleta y no lo nombra.
import { leerJson } from "./datos.js";
import { proporcion } from "./ficha.js";

/** Objeto del gasto de la nómina y nombre del concepto en los textos. */
export const CONCEPTOS = { 112: "dieta", 113: "representacion", 133: "responsabilidad", 199: "otros", 114: "aguinaldo", 232: "viaticos" };
const FIJOS = ["dieta", "representacion"];
/** De abajo hacia arriba de cada columna del gráfico. Los viáticos van solo en el detalle. */
const EN_GRAFICO = ["dieta", "representacion", "responsabilidad", "otros", "aguinaldo"];

/** "G. 37.900.000", con un espacio que no se corta al final del renglón. */
export const guaranies = (n) => `G.\u00a0${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
/** "2026-11" → "noviembre de 2026" */
export const mesLargo = (mes) => new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("es-PY", { month: "long", year: "numeric", timeZone: "UTC" });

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

/** { presupuestado, devengado, partes: [{ concepto, presupuestado, ...proporcion }] } de la dieta y los gastos de representación. */
function sumaFija(filas) {
  const suma = (campo, xs) => xs.reduce((n, x) => n + x[campo], 0);
  const presupuestado = suma("presupuestado", filas);
  const partes = FIJOS.map((concepto) => {
    const monto = suma("presupuestado", filas.filter((f) => f.concepto === concepto));
    return { concepto, presupuestado: monto, porcentaje: proporcion(monto, presupuestado).porcentaje, porcentajeTexto: proporcion(monto, presupuestado).porcentajeTexto };
  }).filter((p) => p.presupuestado > 0);
  return { presupuestado, devengado: suma("devengado", filas), partes };
}

/**
 * Salario de un legislador según los datos de una cámara, o null si no figura:
 * { mensual: { mes, nomina, esLaUltima, ... }, acumulado: { desde, hasta, nominas, ... }, otros, meses, sinNomina, incompletas }.
 * `sinNomina` e `incompletas` son los meses que faltan entre su primera y su última nómina.
 */
export function calcular(camara, id) {
  const nominas = camara.nominas.map((n) => ({
    ...n,
    filas: n.filas.filter((f) => f[0] === id).map(([, objeto, presupuestado, devengado, otroMes]) => ({ concepto: CONCEPTOS[objeto], presupuestado, devengado, otroMes })),
  }));
  const fijas = (n) => n.filas.filter((f) => FIJOS.includes(f.concepto) && f.devengado > 0);
  const con = nominas.filter((n) => fijas(n).length);
  const delMes = con.filter((n) => fijas(n).some((f) => !f.otroMes));
  if (!delMes.length) return null;
  const ultima = delMes.at(-1);
  const conFilas = nominas.filter((n) => n.filas.length);
  const porMes = new Map(nominas.map((n) => [n.mes, n]));
  const meses = mesesEntre(conFilas[0].mes, conFilas.at(-1).mes).map((mes) => {
    const n = porMes.get(mes);
    const filas = n?.filas ?? [];
    const partes = EN_GRAFICO.flatMap((concepto) => filas.filter((f) => f.concepto === concepto && f.presupuestado > 0));
    const estado = filas.length ? "con" : !n ? "sinNomina" : n.incompleta ? "incompleta" : "sinDatos";
    return { mes, estado, nomina: n?.nomina, filas, partes, total: partes.reduce((s, f) => s + f.presupuestado, 0) };
  });
  const aparte = nominas.flatMap((n) => n.filas).filter((f) => !FIJOS.includes(f.concepto));
  return {
    mensual: { mes: ultima.mes, nomina: ultima.nomina, esLaUltima: ultima.mes === camara.nominas.at(-1).mes, ...sumaFija(fijas(ultima).filter((f) => !f.otroMes)) },
    acumulado: { desde: con[0].mes, hasta: con.at(-1).mes, nominas: con.length, ...sumaFija(con.flatMap(fijas)) },
    otros: Object.values(CONCEPTOS).flatMap((concepto) => {
      const filas = aparte.filter((f) => f.concepto === concepto);
      return filas.length ? [{ concepto, presupuestado: filas.reduce((s, f) => s + f.presupuestado, 0), veces: filas.length }] : [];
    }),
    meses,
    sinNomina: meses.filter((m) => m.estado === "sinNomina").map((m) => m.mes),
    incompletas: meses.filter((m) => m.estado === "incompleta").map((m) => m.mes),
  };
}

export const datosDeSalarios = () => leerJson("propios/salarios.json");

/** El salario de un legislador con los datos publicados: lo de `calcular`, más { camara, fuente, leido }; o null. */
export function salarioDe(idLegislador) {
  for (const [id, camara] of Object.entries(datosDeSalarios())) {
    const x = calcular(camara, idLegislador);
    if (x) return { ...x, camara: id, fuente: camara.fuente, leido: camara.leido };
  }
  return null;
}
