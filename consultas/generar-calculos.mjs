// Arma calculos.json: lo que el chat (#169) sabe además de la API pública. Son los mismos cálculos de las páginas del
// sitio (sitio/src/lib/) y una guía corta del propio sitio. Va dentro del Worker para no gastar procesamiento en leerlo.
//   node consultas/generar-calculos.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const aqui = fileURLToPath(new URL(".", import.meta.url));
process.chdir(fileURLToPath(new URL("../sitio/", import.meta.url)));
const lib = (n) => import(`../sitio/src/lib/${n}.js`);
const [rutas, portada, bancadas, coin, resumen, porLeg, porPartido, vj, vg, pal, asi, sal, est, apo, par, listados, tem, fic, exp, dat] = await Promise.all(
  "rutas portada bancadas coincidencia resumenTemas proyectosPorLegislador proyectosPorPartido viajes viajesGraficos palabras asistencia salarios estadisticas apoyo parecidos legisladores temas ficha expedientes datos".split(" ").map(lib),
);
const P = "2023-2028";
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const pct = (a, b) => `${((100 * a) / b).toFixed(1).replace(".", ",").replace(",0", "")} %`;
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
const CLAVE = { "CAMARA DE SENADORES": "senadores", "CAMARA DE DIPUTADOS": "diputados" };
const fila = (titulo, cifras, valor, x = {}) => ({ titulo, cifras, valor, ...x });
const orden = (l, f) => [...l].sort((a, b) => f(b) - f(a) || a.nombre?.localeCompare(b.nombre, "es"));

const asuntos = {};
/** `que`: lo que lee el modelo para elegir. `frase`: la respuesta del programa. `datos`: las cifras. `listas`: lo que se dibuja. */
const asunto = (id, a) => (asuntos[id] = { listas: [], avisos: [], seguir: [], ...a });
const NO_SUMAR = "Cada cámara se cuenta por separado.";

// Composición
const comp = portada.composicion(P);
const nombres = (l) => l.map((x) => x.nombre).join(", ");
const partidosTodos = new Map(comp.flatMap((c) => c.partidos.map((p) => [p.id, p])));
const politicos = [...partidosTodos.values()].filter((p) => !/^(independiente|sin-)/.test(p.id));
asunto("cuantos_legisladores", {
  frase: `Hay ${comp[0].total} senadores y ${comp[1].total} diputados en ejercicio.`,
  que: "cuántos legisladores, senadores o diputados hay",
  datos: comp.map((c) => `${c.nombre} en ejercicio: ${c.total}. Bancas de esa cámara según la Constitución: ${c.bancas}.`),
  listas: [{ titulo: "En ejercicio", elementos: comp.map((c) => fila(c.nombre, `${c.total} de ${c.bancas} bancas`, c.total)) }],
  enlace: rutas.legisladores(), avisos: ["No incluye a los senadores vitalicios, que no ocupan una banca."], seguir: ["¿Cuántos partidos hay?", "¿Qué diputados son de Itapúa?"],
});
asunto("cuantos_partidos", {
  frase: `Hay ${politicos.length} partidos y movimientos políticos con legisladores en ejercicio${politicos.length < partidosTodos.size ? ", además de los independientes" : ""}. En las dos cámaras, el que tiene más es ${comp[0].partidos[0].nombre}, con ${comp[0].partidos[0].cantidad} senadores y ${comp[1].partidos[0].cantidad} diputados.`,
  que: "cuántos partidos políticos hay en el Congreso y cuántas bancas tiene cada uno",
  datos: [`Partidos y movimientos con legisladores en ejercicio en el Congreso: ${politicos.length}${politicos.length < partidosTodos.size ? ", sin contar a los independientes" : ""}.`, ...comp.map((c) => `En ${c.nombre}: ${c.partidos.map((p) => `${p.nombre} ${p.cantidad}`).join("; ")}.`)],
  listas: comp.map((c) => ({ titulo: c.nombre, elementos: c.partidos.map((p) => fila(p.nombre, `${p.cantidad} de ${c.total} (${pct(p.cantidad, c.total)})`, p.cantidad, { enlace: p.url })) })),
  enlace: rutas.partidos(), avisos: ["Es el partido actual que registra el Congreso."], seguir: ["¿Qué partidos votan más parecido?", "¿Cuántas bancadas hay?"],
});
const banc = bancadas.composicionPorBancada(P);
asunto("cuantas_bancadas", {
  frase: `Hay ${banc[0].bancadas} bancadas en la Cámara de Senadores y ${banc[1].bancadas} en la de Diputados.`,
  que: "cuántas bancadas hay",
  datos: banc.map((c) => `Bancadas en ${c.nombre}: ${c.bancadas}; de ellas, ${c.deUnaPersona} tienen un solo integrante.`),
  listas: [{ titulo: "Bancadas registradas", elementos: banc.map((c) => fila(c.nombre, `${c.bancadas}; ${c.deUnaPersona} de una sola persona (${pct(c.deUnaPersona, c.bancadas)})`, c.bancadas)) }],
  enlace: `${rutas.partidos()}#${rutas.anclaBancadas}`, avisos: ["Una bancada es un grupo de legisladores que trabaja junto en su cámara: un mismo partido puede tener varias."], seguir: ["¿Cuántos partidos hay?"],
});

// Leyes, proyectos y votaciones
const e = est.estadisticas(P);
const temasR = resumen.resumenPorTema(P, { conPendiente: false });
asunto("cuantas_leyes", {
  frase: `Se sancionaron ${num(e.leyes)} leyes desde el 01/07/2023.`,
  que: "cuántas leyes se sancionaron, por año o por iniciativa",
  datos: [`Leyes sancionadas desde el 01/07/2023: ${num(e.leyes)}.`, `Por año: ${e.leyesPorAnio.map((a) => `${a.texto}, ${a.cantidad}`).join("; ")}.`, `Por iniciativa: ${e.iniciativas.map((a) => `${a.texto.toLowerCase()}, ${a.cantidad}`).join("; ")}.`],
  listas: [{ titulo: "Leyes por año", elementos: e.leyesPorAnio.map((a) => fila(a.texto, `${a.cantidad} (${pct(a.cantidad, e.leyes)})`, a.cantidad)) }],
  enlace: rutas.leyes(), avisos: ["El año 2023 empieza en julio."], seguir: ["¿Qué tema tiene más leyes?", "¿Cuáles son las últimas leyes?"],
});
const proy = (await lib("proyectos")).proyectosDeLey(P);
const estados = Object.entries(Object.groupBy(proy, (x) => x.estado ?? "Sin dato")).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]);
asunto("cuantos_proyectos", {
  frase: `Ingresaron ${num(proy.length)} proyectos de ley en el período. De ellos, ${num(estados.find(([k]) => k === "EN TRAMITE")[1])} siguen en trámite.`,
  que: "cuántos proyectos de ley hay, cuántos están en trámite, archivados o publicados",
  datos: [`Proyectos de ley ingresados en el período: ${num(proy.length)}.`, `Por estado: ${estados.map(([k, n]) => `${k.toLowerCase()}, ${num(n)}`).join("; ")}.`],
  listas: [{ titulo: "Proyectos por estado", elementos: estados.map(([k, n]) => fila(k, `${num(n)} (${pct(n, proy.length)})`, n)) }],
  enlace: rutas.proyectos(), avisos: ["PUBLICADO es el estado oficial de los que ya son ley."], seguir: ["¿Quién presentó más proyectos?", "¿Cuáles son los últimos proyectos?"],
});
const totalVot = [0, 1].map((i) => e.votacionesPorAnio.reduce((s, a) => s + (a.porCamara[i]?.total ?? 0), 0));
asunto("cuantas_votaciones", {
  frase: `Desde julio de 2023 figuran ${num(totalVot[0])} votaciones nominales sobre proyectos de ley en Senadores y ${num(totalVot[1])} en Diputados.`,
  que: "cuántas votaciones hubo",
  datos: [...comp.map((c, i) => `Votaciones nominales sobre proyectos de ley en ${c.nombre}: ${num(totalVot[i])}.`), ...e.votacionesPorAnio.map((a) => `En ${a.anio}: ${a.porCamara.map((c, i) => `${comp[i].nombre} ${c.total}`).join(", ")}.`)],
  listas: comp.map((c, i) => ({ titulo: `${c.nombre}, por año`, elementos: e.votacionesPorAnio.map((a) => fila(a.anio, `${a.porCamara[i].total} (${pct(a.porCamara[i].total, totalVot[i])})`, a.porCamara[i].total, { enlace: a.url })) })),
  enlace: rutas.votaciones(), avisos: ["Una votación nominal es la que registra el voto de cada legislador. Muchas decisiones se toman sin ese registro.", NO_SUMAR], seguir: ["¿Cuál fue la última votación?", "¿Quiénes faltan más a votar?"],
});
const temaL = orden(temasR.filter((t) => t.leyes), (t) => t.leyes);
asunto("temas_de_leyes", {
  que: "qué tema tiene más o menos leyes, leyes por tema",
  datos: [`El tema con más leyes es ${temaL[0].nombre}, con ${temaL[0].leyes}. El tema con menos leyes es ${temaL.at(-1).nombre}, con ${temaL.at(-1).leyes}.`, `Leyes por tema, de más a menos: ${temaL.map((t) => `${t.nombre}, ${t.leyes}`).join("; ")}.`],
  listas: [{ titulo: "Leyes por tema", elementos: temaL.map((t) => fila(t.nombre, `${t.leyes} (${pct(t.leyes, e.leyes)})`, t.leyes, { enlace: t.url })) }],
  enlace: rutas.leyes(), avisos: ["Los temas son una clasificación de Congreso Abierto. Una ley puede tener más de uno."], seguir: ["¿Qué tema tiene más proyectos?", "leyes de salud"],
});
const temaP = orden(resumen.proyectosPorTema(P), (t) => t.cantidad);
asunto("temas_de_proyectos", {
  que: "qué tema tiene más o menos proyectos de ley",
  datos: [`El tema con más proyectos es ${temaP[0].nombre}, con ${temaP[0].cantidad}. El tema con menos proyectos es ${temaP.at(-1).nombre}, con ${temaP.at(-1).cantidad}.`, `Proyectos de ley por tema, de más a menos: ${temaP.map((t) => `${t.nombre}, ${t.cantidad}`).join("; ")}.`],
  listas: [{ titulo: "Proyectos por tema", elementos: temaP.map((t) => fila(t.nombre, `${t.cantidad} (${pct(t.cantidad, proy.length)})`, t.cantidad, { enlace: t.url })) }],
  enlace: rutas.proyectos(), avisos: ["Los temas son una clasificación de Congreso Abierto. Un proyecto puede tener más de uno."], seguir: ["¿Qué legislador presentó más proyectos sobre Salud?"],
});
const pl = porLeg.proyectosPorLegislador(P);
const conMenos = (c, k) => {
  const v = c.filas.filter((f) => f.vigente);
  const minimo = Math.min(...v.map((f) => f[k]));
  const son = v.filter((f) => f[k] === minimo);
  return `De los que están en ejercicio en ${c.nombre}, los que menos tienen son ${son.length > 4 ? `${son.length} legisladores` : son.map((f) => `${f.nombre} (${f.sigla})`).join("; ")}, con ${minimo}.`;
};
asunto("mas_proyectos", {
  frase: pl.map((c) => { const f = orden(c.filas, (x) => x.total)[0]; return `En ${c.nombre}, quien figura como autor de más proyectos de ley es ${f.nombre} (${f.sigla}), con ${f.total}.`; }).join(" "),
  que: "qué legislador presentó más o menos proyectos de ley en total, sin decir un tema",
  datos: pl.map((c) => `En ${c.nombre}, quienes figuran como autores de más proyectos de ley: ${orden(c.filas, (f) => f.total).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), ${f.total}, de los que ${f.ley} son ley`).join("; ")}. ${conMenos(c, "total")}`),
  listas: pl.map((c) => ({ titulo: c.nombre, elementos: orden(c.filas, (f) => f.total).slice(0, 10).map((f) => fila(f.nombre, `${plural(f.total, "proyecto", "proyectos")}; ${f.ley} son ley (${pct(f.ley, f.total)})`, f.total, { detalle: f.sigla, enlace: f.url })) })),
  enlace: rutas.proyectosPresentados(), avisos: ["Un proyecto con varios autores cuenta para cada uno. Presentar más no significa trabajar mejor.", NO_SUMAR], seguir: ["¿Quién tiene más leyes de su autoría?", "¿Qué legislador presentó más proyectos sobre Salud?"],
});
asunto("mas_leyes", {
  frase: pl.map((c) => { const f = orden(c.filas, (x) => x.ley)[0]; return `En ${c.nombre}, quien tiene más proyectos que ya son ley es ${f.nombre} (${f.sigla}): ${f.ley} de los ${f.total} que presentó.`; }).join(" "),
  que: "qué legislador es autor de más o menos leyes, o tiene más o menos proyectos aprobados, en total, sin decir un tema",
  datos: pl.map((c) => `En ${c.nombre}, quienes figuran como autores de más proyectos que ya son ley: ${orden(c.filas, (f) => f.ley).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), ${f.ley} de ${f.total}`).join("; ")}. ${conMenos(c, "ley")}`),
  listas: pl.map((c) => ({ titulo: c.nombre, elementos: orden(c.filas, (f) => f.ley).slice(0, 10).map((f) => fila(f.nombre, `${f.ley} de ${f.total} proyectos (${pct(f.ley, f.total)})`, f.ley, { detalle: f.sigla, enlace: f.url })) })),
  enlace: rutas.proyectosPresentados(), avisos: ["Se cuentan los proyectos que ya son ley, no los aprobados por una sola cámara, y solo los presentados desde julio de 2023. Una ley con varios autores cuenta para cada uno.", NO_SUMAR], seguir: ["¿Quién presentó más proyectos?"],
});

// Parecidos
const cuadros = coin.coincidencia(P).cuadros;
asunto("partidos_parecidos", {
  frase: cuadros.map((c, i) => { const l = portada.paresConPorcentaje(c); const x = l[0]; const z = l.at(-1); return `En ${comp[i].nombre}, los que más coinciden al votar son ${x.a} y ${x.b} (${x.porcentajeTexto}), y los que menos, ${z.a} y ${z.b} (${z.porcentajeTexto}).`; }).join(" "),
  fija: true,
  que: "qué partidos votan más parecido o más distinto entre sí",
  datos: cuadros.map((c, i) => {
    const l = portada.paresConPorcentaje(c);
    const t = (x) => `${x.a} y ${x.b}, ${x.porcentajeTexto} (${x.fraccion} votaciones)`;
    return `En ${comp[i].nombre}, los que más coinciden: ${l.slice(0, 3).map(t).join("; ")}. Los que menos coinciden: ${l.slice(-2).reverse().map(t).join("; ")}.`;
  }),
  listas: cuadros.map((c, i) => ({ titulo: `Los que más coinciden en ${comp[i].nombre}`, elementos: portada.paresConPorcentaje(c).slice(0, 6).map((x) => fila(`${x.a} y ${x.b}`, `${x.porcentajeTexto} (${x.fraccion})`, x.porcentaje)) })),
  enlace: rutas.coincidencia(), avisos: ["Se compara la posición de la mayoría de cada partido en las votaciones nominales que tienen en común."], seguir: ["¿Qué senadores votan parecido?", "¿En qué temas se concentra cada partido?"],
});
const pare = par.parecidos(P);
const cercanos = {};
const pares = pare.camaras.map((c) => {
  const lista = [];
  c.personas.forEach((p, a) => {
    const suyos = c.personas.flatMap((q, b) => (a !== b && c.comun[a][b] >= par.MINIMO_EMITIDOS ? [{ q, n: c.iguales[a][b], t: c.comun[a][b], b }] : [])).sort((x, y) => y.n / y.t - x.n / x.t || y.t - x.t);
    cercanos[p.slug] = suyos.slice(0, 3).map((x) => [x.q.nombre, x.q.sigla, x.n, x.t]);
    for (const x of suyos) if (x.b > a) lista.push({ a: p, b: x.q, n: x.n, t: x.t });
  });
  return lista.sort((x, y) => y.n / y.t - x.n / x.t || y.t - x.t);
});
asunto("legisladores_parecidos", {
  que: "qué senadores o diputados votan parecido entre sí",
  datos: pare.camaras.map((c, i) => `En ${comp[i].nombre} se forman ${c.grupos.length} grupos que votan parecido, de ${c.grupos.map((g) => g.length).join(", ")} personas, con ${c.votaciones} votaciones en que no todos votaron igual. Los pares que más coinciden: ${pares[i].slice(0, 3).map((x) => `${x.a.nombre} (${x.a.sigla}) y ${x.b.nombre} (${x.b.sigla}), ${pct(x.n, x.t)}`).join("; ")}.`),
  listas: pares.map((l, i) => ({ titulo: `Pares que más coinciden en ${comp[i].nombre}`, elementos: l.slice(0, 5).map((x) => fila(`${x.a.nombre} y ${x.b.nombre}`, `${x.n} de ${x.t} votaciones (${pct(x.n, x.t)})`, x.n / x.t, { detalle: `${x.a.sigla} · ${x.b.sigla}` })) })),
  enlace: rutas.parecidos(), avisos: ["Solo cuenta las votaciones en que hubo desacuerdo. Votar parecido no significa que se pongan de acuerdo."], seguir: ["¿Quién vota parecido a Raúl Latorre?", "¿Qué partidos votan más parecido?"],
});
const ap = apo.apoyo(P);
// Cuántos de cada partido están en el grupo "casi siempre a favor", de los que tienen votos suficientes.
const apoyoPorPartido = (c) => {
  const v = c.vistas.find((x) => x.gobierno === apo.CONSOLIDADO);
  return v.siglas
    .map((sigla) => ({ sigla, si: v.grupos[0].filter((n) => c.personas[n].sigla === sigla).length, total: v.grupos.flat().filter((n) => c.personas[n].sigla === sigla).length }))
    .sort((a, b) => b.si / b.total - a.si / a.total || b.total - a.total);
};
// Cada legislador con votos suficientes: qué parte de sus votos fue a favor, y en cuántos.
const apoyoPorPersona = ap.camaras.map((c) => {
  const v = c.vistas.find((x) => x.gobierno === apo.CONSOLIDADO);
  return v.grupos.flat().map((n) => ({ ...c.personas[n], si: v.cuentas[n].aFavor, total: v.cuentas[n].emitidos })).map((p) => ({ ...p, parte: p.si / p.total }));
});
const EN = ["el Senado", "Diputados"];
const DE = ["senadores", "diputados"];
/** Quiénes están en la punta de una cámara. Casi siempre son varios: se dice cuántos y se nombra a los que más votaron. */
function enLaPunta(l, i, signo) {
  const orden = [...l].sort((a, b) => signo * (b.parte - a.parte) || b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  const punta = orden.filter((p) => p.parte === orden[0].parte);
  const como = orden[0].parte === 1 ? "votaron a favor todas las veces que emitieron su voto" : orden[0].parte === 0 ? "nunca votaron a favor" : `votaron a favor el ${pct(orden[0].si, orden[0].total)} de las veces`;
  const quienes = punta.slice(0, 3).map((p) => `${p.nombre} (${p.sigla}, ${p.si} de ${p.total})`).join("; ");
  if (punta.length === 1) return `En ${EN[i]}, ${quienes.replace(/ \(/, ", que votó a favor (")}.`;
  return `En ${EN[i]}, ${punta.length} de ${l.length} ${DE[i]} ${como}${punta.length > 3 ? ", entre ellos " : ": "}${quienes}.`;
}
/** El partido con más apoyo. Con empate, se nombran todos. */
function partidoEnLaPunta(c, i, signo) {
  const l = apoyoPorPartido(c);
  const enLista = (x) => (x.length > 1 ? `${x.slice(0, -1).join(", ")} y ${x.at(-1)}` : x[0]);
  const parte = signo * Math.max(...l.map((x) => signo * (x.si / x.total)));
  const punta = l.filter((x) => x.si / x.total === parte);
  if (parte === 0) return `En ${EN[i]}, ningún legislador de ${enLista(punta.map((x) => x.sigla))} votó casi siempre a favor.`;
  return `En ${EN[i]}, ${enLista(punta.map((x) => `${x.sigla === "ANR" ? "la ANR" : x.sigla}: ${x.si} de ${x.total} ${DE[i]} (${pct(x.si, x.total)})`))} votaron casi siempre a favor.`;
}
const filasDePersonas = (signo) => apoyoPorPersona.map((l, i) => ({ titulo: `${comp[i].nombre}: quiénes votaron ${signo > 0 ? "más" : "menos"} a favor`, elementos: [...l].sort((a, b) => signo * (b.parte - a.parte) || b.total - a.total || a.nombre.localeCompare(b.nombre, "es")).slice(0, 15).map((p) => fila(p.nombre, `${p.si} de ${p.total} (${pct(p.si, p.total)})`, p.parte, { detalle: p.sigla, enlace: p.url })) }));
asunto("apoyo_ejecutivo", {
  que: "quiénes o qué partidos apoyaron o votaron con el Poder Ejecutivo o el gobierno",
  datos: ap.camaras.map((c, i) => {
    const v = c.vistas.find((x) => x.gobierno === apo.CONSOLIDADO);
    return `En ${comp[i].nombre}, con ${v.votaciones.length} votaciones sobre pedidos del Ejecutivo: ${v.grupos[0].length} votaron a favor casi siempre, ${v.grupos[1].length} a veces y ${v.grupos[2].length} casi nunca.`;
  }).concat(ap.camaras.map((c, i) => `Por partido, legisladores de ${comp[i].nombre} que votaron casi siempre a favor de lo que pidió el Ejecutivo: ${apoyoPorPartido(c).map((x) => `${x.sigla}, ${x.si} de ${x.total} (${pct(x.si, x.total)})`).join("; ")}.`)),
  listas: ap.camaras.map((c, i) => {
    const v = c.vistas.find((x) => x.gobierno === apo.CONSOLIDADO);
    const t = v.grupos.reduce((s, g) => s + g.length, 0);
    return { titulo: comp[i].nombre, elementos: ["Casi siempre a favor", "A veces a favor", "Casi nunca a favor"].map((n, k) => fila(n, `${v.grupos[k].length} (${pct(v.grupos[k].length, t)})`, v.grupos[k].length)) };
  }).concat(ap.camaras.map((c, i) => ({ titulo: `${comp[i].nombre}: votaron casi siempre a favor, por partido`, elementos: apoyoPorPartido(c).map((x) => fila(x.sigla, `${x.si} de ${x.total} (${pct(x.si, x.total)})`, x.si / x.total)) }))),
  // Según lo que se pregunte (respuestas.js): por partido o por persona, y quiénes más o quiénes menos.
  variantes: {
    partidos: { mas: `Los partidos que más apoyaron al Ejecutivo. ${ap.camaras.map((c, i) => partidoEnLaPunta(c, i, 1)).join(" ")}`, menos: `Los partidos que menos apoyaron al Ejecutivo. ${ap.camaras.map((c, i) => partidoEnLaPunta(c, i, -1)).join(" ")}` },
    personas: { mas: `Los legisladores que más lo apoyaron. ${apoyoPorPersona.map((l, i) => enLaPunta(l, i, 1)).join(" ")}`, menos: `Los legisladores que menos lo apoyaron. ${apoyoPorPersona.map((l, i) => enLaPunta(l, i, -1)).join(" ")}` },
    listas: { mas: filasDePersonas(1), menos: filasDePersonas(-1) },
  },
  enlace: rutas.apoyo(), avisos: ["Cuenta solo las votaciones en que hubo desacuerdo sobre lo que pidió el Ejecutivo. Incluye a quienes votaron en el período aunque ya no ejerzan. El partido es el actual."], seguir: ["¿Qué senadores votan parecido?"],
});
const pp = porPartido.proyectosPorPartido(P);
asunto("temas_de_partidos", {
  que: "en qué temas se concentran los proyectos de cada partido",
  datos: pp.camaras.map((c) => `En ${c.nombre}, el tema principal de los proyectos de cada partido: ${c.partidos.map((p) => `${p.sigla}, ${p.principales[0]?.nombre} (${pct(p.principales[0]?.proyectos, p.proyectos)} de ${p.proyectos})`).join("; ")}.`),
  listas: pp.camaras.map((c) => ({ titulo: c.nombre, elementos: c.partidos.map((p) => fila(p.nombre, `${p.principales[0].proyectos} de ${p.proyectos} (${pct(p.principales[0].proyectos, p.proyectos)})`, p.principales[0].parte, { detalle: p.principales[0].nombre, enlace: p.url })) })),
  enlace: `${rutas.partidos()}#${rutas.anclaProyectosPorPartido}`, avisos: ["Temas: clasificación de Congreso Abierto."], seguir: ["¿Qué partidos votan más parecido?"],
});

// Viajes, palabras, asistencia y salarios
const personas = {};
const de = (slug) => (personas[slug] ??= {});
const slugDe = (url) => decodeURIComponent(url.split("/")[2]);
const v = vj.viajes();
const gv = v.camaras.map((c) => ({ id: c.id, nombre: c.id === "senado" ? "Senadores" : "Diputados", ...vg.graficos(c) }));
for (const g of gv) for (const p of g.personas) if (!p.otraCamara) de(slugDe(p.url)).viajes = p.total;
asunto("viajes", {
  frase: gv.map((g) => `En ${g.nombre}, quien más viajó es ${g.personas[0].nombre} (${g.personas[0].sigla}), con ${g.personas[0].total} viajes.`).join(" "),
  que: "quién viajó más, viajes oficiales, a qué países viajan",
  datos: gv.map((g) => `Según la lista de ${g.id === "senado" ? "la Cámara de Senadores (desde julio de 2023)" : "la Cámara de Diputados"}, hay ${g.total} viajes realizados. Quienes más viajaron: ${g.personas.slice(0, 5).map((p) => `${p.nombre} (${p.sigla}), ${p.total}`).join("; ")}. Los países más visitados: ${g.paises.slice(0, 3).map((p) => `${p.nombre}, ${p.total}`).join("; ")}. La lista solo incluye a quienes viajaron: no dice quién viajó menos.`),
  listas: gv.map((g) => ({ titulo: `${g.nombre} con más viajes`, elementos: g.personas.slice(0, 8).map((p) => fila(p.nombre, `${p.total} de ${g.total} viajes (${pct(p.total, g.total)})`, p.total, { detalle: p.sigla, enlace: p.url })) })),
  enlace: rutas.viajesOficiales(), fuente: "Cámara de Senadores y Cámara de Diputados, listas de viajes oficiales", avisos: ["Las dos cámaras publican sus viajes de forma distinta: no se comparan ni se suman."], seguir: ["¿Cuánto gana un senador?", "¿Quién presentó más proyectos?"],
});
// Las dos cámaras, cada una por su lado: nunca se suman ni se comparan.
const gw = [["Senadores", "senadores"], ["Diputados", "diputados"]].map(([nombre, camara]) => ({ nombre, camara, ...pal.palabras(camara) }));
for (const w of gw) for (const d of w.diputados) if (d.compara && d.distintivas.length) de(slugDe(d.url)).palabras = d.distintivas.slice(0, 6).map((x) => x.texto);
asunto("palabras", {
  frase: gw.map((w) => `En las sesiones de ${w.nombre}, la palabra que más se dijo es “${w.masUsadas[0].texto}”, ${num(w.masUsadas[0].usos)} veces. Le sigue “${w.masUsadas[1].texto}”, ${num(w.masUsadas[1].usos)} veces.`).join(" "),
  que: "qué palabras se dijeron más en los debates o sesiones",
  datos: gw.map((w) => `Palabras más usadas en las sesiones de ${w.nombre}: ${w.masUsadas.slice(0, 10).map((x) => `${x.texto}, ${num(x.usos)} veces`).join("; ")}. Se contaron ${num(w.totalTodos)} palabras de ${w.sesiones.length} sesiones.`),
  listas: gw.map((w) => ({ titulo: `Palabras más usadas en ${w.nombre}`, elementos: w.masUsadas.slice(0, 10).map((x) => fila(x.texto, `${num(x.usos)} veces (${pct(x.usos, w.masUsadas[0].usos)} de la primera)`, x.usos)) })),
  enlace: rutas.debate("senadores"), fuente: "Cámara de Senadores y Cámara de Diputados, Diarios de Sesiones", avisos: ["Sin contar las palabras comunes del idioma. Cada cámara transcribe sus debates a su manera: no se comparan ni se suman."], seguir: ["¿Dónde puedo ver los videos de las sesiones?", "¿Qué diputado faltó más a las sesiones?"],
});
const asist = asi.asistencia();
const com = asist.grupos.find((g) => g.id === "comenzaron");
for (const g of asist.grupos) for (const f of [...g.porAusencias, ...(g.bajoMinimo ?? [])]) if (g.id === "comenzaron") de(slugDe(f.url)).asistencia = [f.presentes, f.total];
const ulti = (l) => l.filter((f) => f.vigente);
asunto("asistencia_diputados", {
  frase: (() => { const f = ulti(com.porAusencias)[0]; return `Entre los diputados en ejercicio, quien más faltó es ${f.nombre} (${f.sigla}): estuvo ausente en ${f.ausentes} de ${f.total} sesiones (${pct(f.ausentes, f.total)}).`; })(),
  que: "qué diputados faltan más o asisten más a las SESIONES, asistencia, presencia (no es ausencia al votar)",
  datos: [`Asistencia a las ${com.cantidad} sesiones de Diputados que comenzaron y tienen planilla publicada. Con más ausencias, en ejercicio: ${ulti(com.porAusencias).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), ausente en ${f.ausentes} de ${f.total} (${pct(f.ausentes, f.total)})`).join("; ")}.`, `Con más presencias, en ejercicio: ${ulti(com.porPresencias).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), presente en ${f.presentes} de ${f.total} (${pct(f.presentes, f.total)})`).join("; ")}.`, "Los senadores se cuentan aparte, con sus actas, y no se comparan."],
  listas: [["Con más ausencias", "porAusencias", "ausentes"], ["Con más presencias", "porPresencias", "presentes"]].map(([titulo, l, k]) => ({ titulo, elementos: ulti(com[l]).slice(0, 6).map((f) => fila(f.nombre, `${f[k]} de ${f.total} sesiones (${pct(f[k], f.total)})`, f[k] / f.total, { detalle: f.sigla, enlace: f.url })) })),
  enlace: rutas.asistencia(), fuente: "Cámara de Diputados, planillas de asistencia", avisos: ["Presente es quien se registró, aunque después se haya retirado."], seguir: ["¿Qué senadores faltan más a las sesiones?", "¿Quiénes faltan más a votar?", "¿Cuántas sesiones quedaron sin quórum?"],
});
const senado = asi.asistencia("senadores");
const asistS = senado.grupos[0];
for (const f of [...asistS.porAusencias, ...asistS.bajoMinimo]) de(slugDe(f.url)).asistencia = [f.presentes, f.total];
asunto("asistencia_senadores", {
  frase: (() => { const f = ulti(asistS.porAusencias)[0]; return `Entre los senadores en ejercicio, quien figura más veces ausente en las actas es ${f.nombre} (${f.sigla}): en ${f.ausentes} de ${f.total} sesiones (${pct(f.ausentes, f.total)}).`; })(),
  que: "qué senadores faltan más o asisten más a las SESIONES, asistencia, presencia (no es ausencia al votar)",
  datos: [`Asistencia a las ${asistS.cantidad} sesiones del Senado con un acta que se puede usar. Con más ausencias, en ejercicio: ${ulti(asistS.porAusencias).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), ausente en ${f.ausentes} de ${f.total} (${pct(f.ausentes, f.total)})`).join("; ")}.`, `Con más presencias, en ejercicio: ${ulti(asistS.porPresencias).slice(0, 5).map((f) => `${f.nombre} (${f.sigla}), presente en ${f.presentes} de ${f.total} (${pct(f.presentes, f.total)})`).join("; ")}.`, "Los diputados se cuentan aparte, con sus planillas, y no se comparan."],
  listas: [["Con más ausencias", "porAusencias", "ausentes"], ["Con más presencias", "porPresencias", "presentes"]].map(([titulo, l, k]) => ({ titulo, elementos: ulti(asistS[l]).slice(0, 6).map((f) => fila(f.nombre, `${f[k]} de ${f.total} sesiones (${pct(f[k], f.total)})`, f[k] / f.total, { detalle: f.sigla, enlace: f.url })) })),
  enlace: rutas.asistencia("senadores"), fuente: "Cámara de Senadores, actas de las sesiones", avisos: ["Presente es quien el acta nombra al empezar. El acta no dice el motivo de una ausencia."], seguir: ["¿Qué diputados faltan más a las sesiones?", "¿Quiénes faltan más a votar?"],
});
const levantadas = senado.sesiones.filter((s) => s.levantada);
asunto("quorum_senado", {
  frase: `En el Senado, ${levantadas.length} de ${senado.sesiones.length} sesiones (${pct(levantadas.length, senado.sesiones.length)}) comenzaron y se levantaron por falta de quórum, según sus actas.`,
  que: "cuántas sesiones del SENADO se levantaron o se quedaron sin quórum",
  datos: [`Sesiones del Senado levantadas por falta de quórum, según sus actas: ${levantadas.length} de ${senado.sesiones.length}.`, `Ordinarias del Senado que no llegaron a comenzar y que menciona un documento oficial: ${senado.noComenzaron.length}. El Senado no publica una lista completa.`],
  listas: [{ titulo: "Levantadas por falta de quórum, por año", elementos: asi.graficosDe(senado.sesiones).map((g) => fila(g.anio, `${g.estados.levantada} de ${g.total} sesiones (${pct(g.estados.levantada, g.total)})`, g.estados.levantada / g.total)) }],
  enlace: rutas.quorumSenado(), fuente: "Cámara de Senadores, actas de las sesiones", avisos: ["El acta no dice quiénes se retiraron. Una sesión levantada puede haber durado varias horas."], seguir: ["¿Cuántas sesiones de Diputados quedaron sin quórum?", "¿Qué senadores faltan más a las sesiones?"],
});
const { enEjercicio, noEjercen } = listados.listado(P);
const montos = { senado: [], diputados: [] };
const todos = [...enEjercicio, ...noEjercen];
for (const l of todos) {
  const s = sal.salarioDe(l.id);
  if (!s) continue;
  de(l.slug).salario = [s.mensual && sal.guaranies(s.mensual.presupuestado).replace("\u00a0", " "), s.mensual && sal.mesLargo(s.mensual.mes), sal.guaranies(s.acumulado.presupuestado).replace("\u00a0", " "), sal.mesLargo(s.acumulado.desde), sal.mesLargo(s.acumulado.hasta)];
  if (l.vigente && s.mensual?.esLaUltima) montos[s.camara]?.push(s.mensual.presupuestado);
}
const habitual = (l) => Object.entries(Object.groupBy(l, (x) => x)).sort((a, b) => b[1].length - a[1].length)[0];
asunto("salarios", {
  que: "cuánto gana o cobra un senador o un diputado, sueldo, dieta (sin nombrar a nadie)",
  datos: [["senado", "Senadores"], ["diputados", "Diputados"]].filter(([k]) => montos[k].length).map(([k, n]) => `En ${n}, el monto mensual más común en la última nómina es ${sal.guaranies(habitual(montos[k])[0]).replace("\u00a0", " ")}: lo tienen ${habitual(montos[k])[1].length} de ${montos[k].length}.`).concat("El monto de cada legislador, con lo acumulado, está en su ficha."),
  listas: [{ titulo: "Monto mensual más común", elementos: [["senado", "Senadores"], ["diputados", "Diputados"]].filter(([k]) => montos[k].length).map(([k, n]) => fila(n, `${sal.guaranies(habitual(montos[k])[0])} · ${habitual(montos[k])[1].length} de ${montos[k].length} (${pct(habitual(montos[k])[1].length, montos[k].length)})`, Number(habitual(montos[k])[0]))) }],
  enlace: rutas.legisladores(), fuente: "Nóminas publicadas por la Cámara de Senadores y la Cámara de Diputados", avisos: ["Es el monto presupuestado, antes de descuentos."], seguir: ["¿Cuánto gana Raúl Latorre?", "¿Quién viajó más?"],
});

// El propio sitio
// `fija`: se muestra tal cual, sin redacción del modelo. Lo que el sitio dice de sí mismo no puede cambiar de sentido.
const guia = (id, que, datos, enlace, x = {}) => asunto(id, { que, fija: true, frase: datos.join(" "), datos: [], enlace, ...x });
const MAS = ["¿Cómo obtiene los datos este sitio?", "¿Qué es el test de afinidad?"];
guia("que_es", "qué es este sitio, para qué sirve, qué se puede preguntar, saludos", ["¡Hola! Congreso Abierto es un observatorio independiente sobre el Congreso de Paraguay, sin vínculo con el Congreso ni con partidos.", "Reúne leyes, proyectos de ley, votaciones, legisladores, partidos, viajes, salarios y debates del período 2023-2028.", "Puedes preguntarme por una persona, un partido, una ley, un tema o una cantidad."], rutas.sobreElProyecto(), { seguir: ["¿Cuántas leyes se sancionaron?", "¿Quién viajó más?", "¿Cómo puedo colaborar?"] });
guia("origen_de_datos", "de dónde salen los datos, cómo se obtienen, cada cuánto se actualizan, si son confiables", ["Los datos vienen de la API de Datos Abiertos del Congreso Nacional, que es la fuente oficial.", "Una vez por día un programa copia los datos nuevos y vuelve a armar el sitio.", "Se muestran tal como los publica el Congreso, sin corregirlos.", "Los viajes, salarios, asistencias y debates vienen de las páginas de cada cámara.", "Lo que calcula el sitio, como los temas o los rankings, está explicado en la metodología."], rutas.metodologia(), { seguir: ["¿Qué es la API?", "¿Quién hace este sitio?"] });
guia("colaborar", "cómo colaborar, ayudar, donar, ser voluntario", ["¡Gracias por querer ayudar! Se puede avisar de un error o proponer una mejora con el formulario de contacto.", "Se puede contribuir con código o datos en GitHub, porque el proyecto es abierto.", "Se puede ser voluntario para revisar datos, clasificar leyes por tema o difundir el proyecto.", "Para donar o patrocinar, por ahora hay que escribir al correo del proyecto."], rutas.colabora(), { seguir: ["¿Quién hace este sitio?"] });
guia("quien_lo_hace", "quién hace o financia el sitio, si es oficial, si es del Congreso o de un partido", ["Congreso Abierto no es parte del Congreso Nacional ni de ningún partido político.", "Es un proyecto independiente, desarrollado por Alexis Dick con asistencia de IA.", "El código es abierto y los datos se pueden reutilizar citando la fuente."], rutas.sobreElProyecto(), { seguir: ["¿Cómo puedo colaborar?"] });
guia("telegram", "el bot de Telegram, cómo recibir avisos", ["El bot de Telegram de Congreso Abierto envía avisos al teléfono cuando hay novedades en el Congreso. Cada persona elige qué avisos recibir.", "Para usarlo hay que abrir @CongresoAbiertoPyBot en Telegram, tocar Iniciar y elegir los avisos en el menú. Para dejar de recibirlos, se escribe /baja.", "Es gratis."], rutas.botTelegram(), { seguir: MAS });
guia("test_de_afinidad", "el test de afinidad", ["El test muestra leyes votadas en el Congreso y pregunta qué habrías votado.", "Al final muestra cuánto coinciden tus respuestas con lo que votó la mayoría de cada partido.", "Las respuestas no se guardan ni se envían.", "Coincidir con un partido no es bueno ni malo: no dice a quién votar."], rutas.testAfinidad(), { seguir: ["¿Qué partidos votan más parecido?"] });
guia("api", "qué es la API o cómo descargar los datos", ["La API permite que otros programas lean los datos del sitio en forma automática. La usan programadores, periodistas e investigadores.", "Es gratis y no necesita registro.", "Quien no programa puede descargar los mismos datos en planillas, en la página de datos abiertos."], rutas.documentacionApi(), { seguir: ["¿Qué es el MCP?"] });
guia("mcp", "qué es el MCP", ["El MCP conecta un asistente de inteligencia artificial, como Claude o ChatGPT, con los datos de Congreso Abierto.", "Una vez conectado, se le pregunta al asistente y responde con estos datos.", "Es gratis y la página explica cómo conectarlo paso a paso."], rutas.documentacionMcp(), { seguir: ["¿Qué es la API?"] });
guia("contacto", "cómo contactar al sitio o avisar de un error", ["Hay un formulario de contacto en el sitio y también se puede escribir a contacto@congresoabiertopy.com.", "Si un dato está mal, conviene indicar la página donde se vio.", "El sitio no puede hacer llegar mensajes a los legisladores ni responder sobre trámites."], rutas.contacto(), { seguir: ["¿Cómo puedo colaborar?"] });
guia("privacidad", "si se guardan los datos o preguntas de los visitantes", ["El sitio no usa cookies ni guarda datos personales de sus visitantes.", "Las preguntas de este chat se envían a un servicio de Cloudflare para interpretarlas. No se guardan, salvo las que eliges enviarnos cuando una respuesta no te sirvió, para mejorar el chat."], rutas.privacidad(), { seguir: MAS });
guia("videos_y_audios", "ver videos o escuchar audios de las sesiones, leer los debates", ["En la página Debate están los videos de YouTube de las sesiones de las dos cámaras y los audios de las sesiones de Diputados.", "También se puede buscar qué dijo cada diputado en las sesiones."], rutas.debate(), { seguir: ["¿Qué palabra se mencionó más en Diputados?"] });
guia("declaraciones_juradas", "declaraciones juradas o patrimonio de los legisladores", ["Las declaraciones juradas de bienes todavía no están en el sitio. Está previsto sumarlas a la ficha de cada legislador."], rutas.legisladores(), { seguir: ["¿Cuánto gana un senador?"] });

// Autores de cada proyecto y proyectos por tema de cada legislador
const slugs = todos.map((l) => l.slug);
const posicion = new Map(todos.map((l, i) => [Number(l.id), i]));
const camaraDe = todos.map((l) => CLAVE[l.camara]);
const delPeriodo = new Map(proy.map((x) => [x.id, x]));
const autores = {};
const porTema = {};
const leyesPorTema = {};
const esLey = (x) => x.estado === "PUBLICADO";
for (const x of dat.fuente(P, "expedientes.json")) {
  if (x.tipoProyecto !== exp.PROYECTO_DE_LEY || !delPeriodo.has(x.idProyecto)) continue;
  const i = posicion.get(Number(x.idLegislador));
  if (i === undefined || (autores[x.idProyecto] ??= []).includes(i)) continue;
  autores[x.idProyecto].push(i);
  const p = delPeriodo.get(x.idProyecto);
  for (const t of p.temas.temas) for (const cuenta of esLey(p) ? [porTema, leyesPorTema] : [porTema]) ((cuenta[t.id] ??= {})[i] ??= 0), cuenta[t.id][i]++;
}
const porCamara = (cuenta = {}) => Object.fromEntries(["senadores", "diputados"].map((c) => [c, Object.entries(cuenta).filter(([i]) => camaraDe[i] === c).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([i, n]) => [Number(i), n])]));
const temasSalida = Object.fromEntries(
  tem.temas().filter((t) => !t.reserva && porTema[t.id]).map((t) => [t.id, { nombre: t.nombre, corto: t.nombreCorto, proyectos: temaP.find((x) => x.id === t.id)?.cantidad ?? 0, ...porCamara(porTema[t.id]), aprobados: { proyectos: proy.filter((x) => esLey(x) && x.temas.temas.some((y) => y.id === t.id)).length, ...porCamara(leyesPorTema[t.id]) } }]),
);

// La barra de cada fila es la parte de la mayor de su lista.
for (const a of Object.values(asuntos)) {
  for (const l of [...a.listas, ...Object.values(a.variantes?.listas ?? {}).flat()]) {
    const mayor = Math.max(...l.elementos.map((x) => x.valor));
    const esParte = l.elementos.every((x) => x.valor <= 1);
    l.total = l.elementos.length;
    l.elementos = l.elementos.map(({ valor, ...x }) => ({ ...x, barra: Math.round(100 * (esParte ? valor : valor / mayor)) }));
  }
}
const salida = { actualizado: new Date().toISOString().slice(0, 10), asuntos, personas, cercanos, slugs, nombres: todos.map((l) => l.nombre), camaras: camaraDe, autores, sonLey: proy.filter((x) => esLey(x) && autores[x.id]).map((x) => x.id), temas: temasSalida };
// Una cifra que no se pudo calcular no se escribe: se detiene acá. La prueba del sitio lo detecta en el PR.
for (const [k, a] of Object.entries(asuntos)) {
  const rota = JSON.stringify(a, (_, v) => (typeof v === "number" && !Number.isFinite(v) ? "NaN" : v)).match(/.{0,80}\b(undefined|NaN|Infinity)\b/);
  if (rota) throw new Error(`Cifra sin calcular en "${k}": ${rota[0]}`);
}
// La prueba del sitio pasa otra ruta de salida.
const destino = process.argv[2] ?? `${aqui}calculos.json`;
fs.writeFileSync(destino, JSON.stringify(salida) + "\n");
console.log(Math.round(fs.statSync(destino).size / 1024), "KB");
for (const [k, a] of Object.entries(asuntos)) console.log(`- ${k}: ${a.datos.join(" ").slice(0, 330)}`);
