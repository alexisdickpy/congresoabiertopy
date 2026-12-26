// Respuesta de "Pregúntale a un partido" (#100). Sin acceso a archivos: la usan la página al compilar, para la respuesta
// inicial, y el navegador al cambiar de partido o de propuesta. Los datos salen de preguntaPartidoDatos.js. Las cámaras
// van siempre por separado.
import { POSICION } from "./afinidad.js";
import { fill } from "./rellenar.js";

/** Opción del menú que muestra todas las propuestas de un partido. */
export const TODAS = "todas";

const escapar = (t) => String(t).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const formatoPorcentaje = new Intl.NumberFormat("es-PY", { style: "percent", maximumFractionDigits: 1 });
const nombreCamara = (tx, votacion) => (votacion.camara === "CAMARA DE SENADORES" ? tx.camaras.senadores : tx.camaras.diputados);
const GRUPOS = ["favor", "contra", "otros", "sin", "nadie"];

/** "favor", "contra", "otros" (más abstenciones o blancos que cualquier otra opción), "sin" (sin mayoría), "nadie" (ningún voto emitido) o null (sin legisladores en esa votación). */
export function posicion(votos) {
  if (!votos) return null;
  const [letra, favor, contra, otros] = votos;
  if (favor + contra + otros === 0) return "nadie";
  if (otros > favor && otros > contra) return "otros";
  return letra === POSICION.favor ? "favor" : letra === POSICION.contra ? "contra" : "sin";
}

/** Partidos de una votación según su posición, en el orden de los datos: { favor, contra, otros, sin, nadie }. */
export function porPosicion(datos, votacion) {
  const grupos = Object.fromEntries(GRUPOS.map((g) => [g, []]));
  datos.partidos.forEach((p, k) => {
    const x = posicion(votacion.votos[k]);
    if (x) grupos[x].push(p);
  });
  return grupos;
}

function unaPropuesta(datos, tx, k, propuesta) {
  const partido = datos.partidos[k];
  const cuenta = (cantidad, votos) => {
    const total = votos.slice(1).reduce((a, b) => a + b, 0);
    return fill(tx.cuenta, { cantidad, total, porcentaje: formatoPorcentaje.format(cantidad / total) });
  };
  const camaras = propuesta.votaciones
    .map((v) => {
      if (v.sinDatos) {
        return `<section class="camara">
  <h4>${escapar(nombreCamara(tx, v))}</h4>
  <p class="veredicto sin-datos">${escapar(tx.sinDatos.titulo)}</p>
  <p>${escapar(tx.sinDatos.texto)}</p>
</section>`;
      }
      const votos = v.votos[k];
      const cual = posicion(votos);
      const partes = votos ? ["favor", "contra", "otros", "nadie"].map((clave, n) => ({ clave, cantidad: votos[n + 1] })).filter((x) => x.cantidad) : [];
      const grupos = porPosicion(datos, v);
      const respuesta = cual
        ? `<p class="veredicto es-${cual}"><strong>${escapar(tx.respuesta[cual])}</strong></p>
  <div class="barra" aria-hidden="true">${partes.map((x) => `<span class="es-${x.clave}" style="flex-grow:${x.cantidad}"></span>`).join("")}</div>
  <p class="chico">${partes.map((x) => `<span class="cuenta"><i class="es-${x.clave}"></i>${escapar(tx.votos[x.clave])} <b>${escapar(cuenta(x.cantidad, votos))}</b></span>`).join(" ")}</p>`
        : `<p class="texto-suave">${escapar(fill(tx.sinLegisladores, { partido: partido.sigla }))}</p>`;
      const otros = GRUPOS.filter((g) => grupos[g].length)
        .map((g) => `<div class="grupo"><dt><i class="es-${g}"></i>${escapar(tx.grupos[g])}</dt><dd>${grupos[g]
          .map((p) => `<button type="button" class="ficha ${escapar(p.clase)}" data-partido="${escapar(p.id)}"${p === partido ? ' aria-current="true"' : ""} title="${escapar(p.nombre)}"><span class="pip ${escapar(p.clase)}"></span> ${escapar(p.sigla)}</button>`)
          .join("")}</dd></div>`)
        .join("");
      return `<section class="camara" data-votacion="${v.id}">
  <h4>${escapar(nombreCamara(tx, v))}</h4>
  ${respuesta}
  <h5>${escapar(tx.todos)}</h5>
  <dl>${otros}</dl>
  <p class="chico"><a href="${escapar(v.url)}">${escapar(fill(tx.verVotacion, { fecha: v.fecha }))}</a></p>
</section>`;
    })
    .join("");
  return `<h3>${escapar(propuesta.titulo)}</h3>
<p class="lectura">${propuesta.explicacion ? `${escapar(propuesta.explicacion)} ` : ""}<a href="${escapar(propuesta.ley)}">${escapar(fill(tx.ley, { numero: propuesta.numeroLey }))}</a></p>
<div class="camaras">${camaras}</div>`;
}

function todasLasPropuestas(datos, tx, k) {
  const filas = datos.propuestas
    .map((p) => `<li><button type="button" data-propuesta="${escapar(p.id)}">${escapar(p.titulo)}</button><span class="marcas">${p.votaciones
      .map((v) => ({ v, cual: v.sinDatos ? "sinDatos" : posicion(v.votos[k]) }))
      .filter((x) => x.cual)
      .map((x) => `<span class="marca${x.cual === "sinDatos" ? " texto-suave" : ""}"><i class="es-${x.cual}"></i>${escapar(nombreCamara(tx, x.v))}: <b>${escapar(tx.corta[x.cual])}</b></span>`)
      .join("") || `<span class="marca texto-suave">${escapar(tx.corta.ninguno)}</span>`}</span></li>`)
    .join("");
  return `<h3>${escapar(fill(tx.todasTitulo, { partido: datos.partidos[k].nombre }))}</h3>
<p class="chico texto-suave">${escapar(tx.todasNota)}</p>
<ul class="propuestas">${filas}</ul>`;
}

/** HTML de la respuesta. Un partido o una propuesta desconocidos muestran los primeros. */
export function htmlRespuesta(datos, tx, idPartido, idPropuesta) {
  const k = Math.max(0, datos.partidos.findIndex((p) => p.id === idPartido));
  if (idPropuesta === TODAS) return todasLasPropuestas(datos, tx, k);
  return unaPropuesta(datos, tx, k, datos.propuestas.find((p) => p.id === idPropuesta) ?? datos.propuestas[0]);
}
