// Los montos de un legislador mes por mes (#52): gráfico y tabla. Corre en el navegador, con los datos de
// salarios/datos.json. `resumir` no toca la página, para poder probarla.
import { fill } from "../lib/rellenar.js";

/** De arriba hacia abajo de cada columna. Los pasajes y viáticos no son remuneración: van solo en la tabla. */
const ORDEN = [[232, "viaticos"], [199, "otros"], [133, "responsabilidad"], [114, "aguinaldo"], [113, "representacion"], [112, "dieta"]];
const CONCEPTO = new Map(ORDEN);
const VIATICOS = 232;
const monto = (n) => `G. ${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
const mesLargo = (id) => new Date(`${id}-15T12:00:00Z`).toLocaleDateString("es-PY", { month: "long", year: "numeric", timeZone: "UTC" });

/** [{ mes, estado, total, partes: [{ concepto, presupuestado, devengado, otroMes, viatico }] }] de una persona. */
export function resumir(camara, id) {
  const porMes = camara.meses.map(() => []);
  for (const [i, objeto, presupuestado, devengado, otroMes] of camara.personas[id].filas) {
    porMes[i].push({ objeto, concepto: CONCEPTO.get(objeto), presupuestado, devengado, otroMes, viatico: objeto === VIATICOS });
  }
  const lugar = ORDEN.map(([, concepto]) => concepto);
  return camara.meses.map((mes, i) => {
    const partes = porMes[i].sort((a, b) => lugar.indexOf(a.concepto) - lugar.indexOf(b.concepto));
    const estado = partes.length ? "con" : !camara.nominas[mes] ? "sinNomina" : camara.incompletas.includes(mes) ? "incompleta" : "sinDatos";
    return { mes, estado, partes, total: partes.filter((p) => !p.viatico).reduce((n, p) => n + p.presupuestado, 0) };
  });
}

function crear(etiqueta, propiedades = {}, ...hijos) {
  const { datos, estilo, ...resto } = propiedades;
  const el = Object.assign(document.createElement(etiqueta), resto);
  Object.assign(el.dataset, datos);
  if (estilo) el.style.cssText = estilo;
  el.append(...hijos.filter((h) => h != null));
  return el;
}

/** El bloque de una persona: quién es, gráfico y tabla. */
export function dibujar(camara, id, tx) {
  const persona = camara.personas[id];
  const meses = resumir(camara, id);
  const mayor = Math.max(1, ...meses.map((m) => m.total));
  const nombreDe = (p) => tx.conceptos[p.concepto] + (p.otroMes ? ` (${fill(tx.deOtroMes, { mes: mesLargo(p.otroMes) })})` : "");
  const enGrafico = (m) => m.partes.filter((p) => !p.viatico && p.presupuestado > 0);
  const usados = [...CONCEPTO.values()].reverse().filter((c) => meses.some((m) => enGrafico(m).some((p) => p.concepto === c)));
  const hayPalidos = meses.some((m) => enGrafico(m).some((p) => p.devengado === 0));

  const columnas = meses.map((m, i) => {
    const titulo = `${mesLargo(m.mes)}: ${m.estado === "con" ? monto(m.total) : tx[m.estado]}`;
    return crear("li", { className: m.estado === "sinNomina" || m.estado === "incompleta" ? "vacio" : "", datos: { globo: [titulo, ...enGrafico(m).map((p) => `${nombreDe(p)}: ${monto(p.presupuestado)}`)].join("\n") } },
      crear("span", { className: "solo-lectores", textContent: titulo }),
      m.total > 0 ? crear("span", { className: "columna", ariaHidden: "true", estilo: `height:${((m.total / mayor) * 100).toFixed(1)}%` },
        ...enGrafico(m).map((p) => crear("i", { className: `c-${p.concepto}${p.devengado === 0 ? " palido" : ""}`, estilo: `flex-grow:${p.presupuestado}` }))) : null,
      m.mes.endsWith("-01") || i === 0 ? crear("span", { className: "anio", ariaHidden: "true", textContent: m.mes.slice(0, 4) }) : null);
  });

  const filas = [...meses].reverse().flatMap((m) => [...m.partes].reverse().map((p, i) => crear("tr", {},
    crear("td", {}, i === 0 ? crear("a", { href: camara.nominas[m.mes], textContent: mesLargo(m.mes) }) : crear("span", { className: "solo-lectores", textContent: mesLargo(m.mes) })),
    crear("td", { textContent: nombreDe(p) }), crear("td", { textContent: monto(p.presupuestado) }), crear("td", { textContent: monto(p.devengado) }))));
  const cabeza = ["mes", "concepto", "presupuestado", "devengado"].map((c) => crear("th", { scope: "col", textContent: tx.columnas[c] }));

  return crear("div", {},
    crear("p", { className: "quien" },
      persona.foto ? crear("span", { className: "foto" }, crear("img", { src: persona.foto, alt: "", width: 48, height: 48 })) : null,
      crear("span", {}, crear("strong", { textContent: persona.nombre }), ` ${persona.sigla} · `, crear("a", { href: persona.url, textContent: tx.ficha }))),
    crear("p", { className: "chico texto-suave lectura", textContent: hayPalidos ? `${tx.nota} ${tx.palido}` : tx.nota }),
    crear("ul", { className: "leyenda chico" }, ...usados.map((c) => crear("li", {}, crear("i", { className: `c-${c}` }), tx.conceptos[c]))),
    crear("ol", { className: "meses" }, ...columnas),
    crear("details", {}, crear("summary", { textContent: tx.detalle }),
      crear("div", { className: "desplazable", tabIndex: 0 }, crear("table", {}, crear("thead", {}, crear("tr", {}, ...cabeza)), crear("tbody", {}, ...filas)))));
}
