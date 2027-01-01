// La asistencia de un legislador, sesión por sesión (#200, #223). Corre en el navegador, con el datos.json de cada cámara.
// `resumir` no toca la página, para poder probarla.
import { fill } from "./rellenar.js";

const porcentaje = new Intl.NumberFormat("es-PY", { style: "percent", maximumFractionDigits: 1 });
const fechaCorta = (iso) => iso.split("-").reverse().join("/");

/** [{ grupo, presentes, total, sesiones: [{ …sesión, marca }] }]: primero las que comenzaron. */
export function resumir(datos, id) {
  const marcas = datos.personas[id].marcas;
  return ["comenzaron", "sinQuorum"].map((grupo) => {
    const sesiones = datos.sesiones.map((s, i) => ({ ...s, marca: marcas[i] })).filter((s) => s.grupo === grupo);
    return { grupo, sesiones, presentes: sesiones.filter((s) => s.marca === "P").length, total: sesiones.filter((s) => s.marca !== "-").length };
  });
}

function crear(etiqueta, propiedades = {}, ...hijos) {
  const { globo, ...resto } = propiedades;
  const el = Object.assign(document.createElement(etiqueta), resto);
  if (globo) el.dataset.globo = globo;
  el.append(...hijos.filter((h) => h != null));
  return el;
}

export function dibujar(datos, id, tx) {
  const p = datos.personas[id];
  const grupos = resumir(datos, id);
  const usadas = ["P", "A", "-"].filter((m) => p.marcas.includes(m));
  return crear("div", {},
    crear("p", { className: "quien" },
      p.foto ? crear("img", { src: p.foto, alt: "", width: 48, height: 48 }) : null,
      crear("span", {}, crear("strong", { textContent: p.nombre }), " ", crear("span", { className: `pip ${p.clase}` }), ` ${p.sigla} · `, crear("a", { href: p.url, textContent: tx.ficha }))),
    crear("p", { className: "chico texto-suave lectura", textContent: tx.nota }),
    crear("ul", { className: "leyenda chico" }, ...usadas.map((m) => crear("li", {}, crear("i", { className: `marca-${m}` }), tx.marcas[m]))),
    ...grupos.filter((g) => g.total > 0).flatMap((g) => [
      crear("h4", { textContent: tx.grupos[g.grupo] }),
      crear("p", { textContent: fill(tx.resumen, { presentes: g.presentes, total: g.total, porcentaje: porcentaje.format(g.presentes / g.total) }) }),
      crear("ol", { className: "cuadros" }, ...g.sesiones.map((s) => {
        const texto = `${fechaCorta(s.fecha)}, ${tx.tipos[s.tipo]}`;
        return crear("li", {}, crear("a", { href: s.url, className: `marca-${s.marca}`, globo: `${texto}\n${tx.marcas[s.marca]}` }, crear("span", { className: "solo-lectores", textContent: `${texto}: ${tx.marcas[s.marca]}` })));
      })),
    ]));
}
