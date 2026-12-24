// Cuentas de los viajes oficiales para sus gráficos (#199). Sin HTML. Cada cámara por separado.
//
// Criterios:
// - Unidad: un legislador en un viaje. Si a un viaje van cinco, cuenta cinco.
// - Quedan afuera los que la lista da por no realizados y los que no nombran a los legisladores.
// - La misma persona, con la misma fecha y el mismo país, cuenta una sola vez aunque figure repetida.
// - El motivo se clasifica por lo que dice la lista, sin interpretarlo (motivoDe).
import { fuente } from "../lib/datos.js";
import { legible, normalizar } from "../lib/texto.js";

/** Países de destino: expresión que los reconoce en el texto normalizado y coordenadas de su capital. */
const PAISES = [
  ["Taiwán", /taiwan|taipei|republica de china$|republica de china\)/, 25.0, 121.6],
  ["Alemania", /alemania/, 52.5, 13.4],
  ["Argentina", /argentina/, -34.6, -58.4],
  ["Aruba", /aruba/, 12.5, -70.0],
  ["Austria", /austria/, 48.2, 16.4],
  ["Bélgica", /belgica/, 50.8, 4.4],
  ["Bolivia", /bolivi?a/, -16.5, -68.1],
  ["Brasil", /brasil/, -15.8, -47.9],
  ["Camboya", /camboya/, 11.6, 104.9],
  ["Canadá", /canada/, 45.4, -75.7],
  ["Chile", /chile/, -33.4, -70.7],
  ["China", /china/, 39.9, 116.4],
  ["Colombia", /colombia/, 4.7, -74.1],
  ["Corea del Sur", /corea/, 37.6, 127.0],
  ["Costa Rica", /costa rica/, 9.9, -84.1],
  ["Cuba", /cuba/, 23.1, -82.4],
  ["Curazao", /curazao/, 12.1, -68.9],
  ["Ecuador", /ecuador/, -0.2, -78.5],
  ["Emiratos Árabes Unidos", /emiratos/, 24.5, 54.4],
  ["España", /espana/, 40.4, -3.7],
  ["Estados Unidos", /estados unidos|ee\.? ?uu/, 38.9, -77.0],
  ["Francia", /francia/, 48.9, 2.4],
  ["Hungría", /hungria/, 47.5, 19.0],
  ["India", /\bindia\b/, 28.6, 77.2],
  ["Islandia", /islandia/, 64.1, -21.9],
  ["Israel", /israel/, 31.8, 35.2],
  ["Italia", /italia/, 41.9, 12.5],
  ["México", /mexico/, 19.4, -99.1],
  ["Panamá", /panama/, 9.0, -79.5],
  ["Perú", /peru/, -12.0, -77.0],
  ["Qatar", /qatar/, 25.3, 51.5],
  ["Reino Unido", /reino unido/, 51.5, -0.1],
  ["República Dominicana", /dominicana/, 18.5, -69.9],
  ["Rusia", /rusia/, 55.8, 37.6],
  ["Suecia", /suecia/, 59.3, 18.1],
  ["Suiza", /suiza/, 46.9, 7.4],
  ["Tanzania", /tanzania/, -6.2, 35.7],
  ["Turquía", /turquia/, 39.9, 32.9],
  ["Uruguay", /uruguay/, -34.9, -56.2],
  ["Uzbekistán", /uzbekistan/, 41.3, 69.2],
];
const ASUNCION = [-25.3, -57.6];

/** Países que nombra un destino, casi siempre uno. "Taiwán (China)" es Taiwán. */
export function paisesDe(destino) {
  const texto = normalizar(destino);
  const hallados = PAISES.filter(([, re]) => re.test(texto)).map(([nombre]) => nombre);
  return hallados.includes("Taiwán") ? hallados.filter((p) => p !== "China") : hallados;
}

/** Orden fijo: es también el de los colores (--color-viaje-…). */
export const MOTIVOS = ["parlasur", "parlamentos", "exterior", "interior"];

/**
 * La lista del Senado llama "LXXXXIX Sesión Ordinaria", sin nombrar al organismo, a la que siguió a la LXXXVIII del
 * Parlasur y precedió a la XC: es del Parlasur.
 */
const PARLASUR = /parlasur|parlamento ?(del )?mercosur|lxxxxix sesion ordinaria/;
const PARLAMENTOS = /parlatino|parlamento latino|union interparlamentaria|\buip\b|parlamericas|eurolat|interparlamentari/;

export function motivoDe({ motivo, tipo }) {
  if (tipo === "interior") return "interior";
  const texto = normalizar(motivo);
  return PARLASUR.test(texto) ? "parlasur" : PARLAMENTOS.test(texto) ? "parlamentos" : "exterior";
}

const RADIANES = Math.PI / 180;

/** { km, rumbo } desde Asunción, por el camino más corto. Rumbo en radianes, 0 al norte y en sentido horario. */
export function desdeAsuncion(lat, lon) {
  const [a, b, d] = [ASUNCION[0] * RADIANES, lat * RADIANES, (lon - ASUNCION[1]) * RADIANES];
  const h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(d / 2) ** 2;
  return { km: 2 * 6371 * Math.asin(Math.sqrt(h)), rumbo: Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) };
}

const KM_MAXIMO = 20000;
/** Distancia al centro (0 a 1). Raíz cuadrada: da lugar a los países vecinos. */
export const radioDe = (km) => Math.sqrt(km / KM_MAXIMO);

/**
 * Ubica cada país en un círculo de radio `lado` con centro en Asunción. La distancia es la real; si dos se tapan, se
 * separan girando alrededor del centro, así que la dirección es aproximada.
 */
export function ubicar(paises, lado) {
  const mayor = Math.max(...paises.map((p) => p.total));
  const puntos = paises.map((p) => {
    const [, , lat, lon] = PAISES.find(([n]) => n === p.nombre);
    const { km, rumbo } = desdeAsuncion(lat, lon);
    return { ...p, km, giro: rumbo, d: radioDe(km) * lado, r: Math.max(0.021, 0.125 * Math.sqrt(p.total / mayor)) * lado };
  });
  const xy = (p) => [Math.sin(p.giro) * p.d, -Math.cos(p.giro) * p.d];
  for (let vuelta = 0; vuelta < 600; vuelta++) {
    let quietos = true;
    for (const [i, a] of puntos.entries()) {
      for (const b of puntos.slice(i + 1)) {
        const [[ax, ay], [bx, by]] = [xy(a), xy(b)];
        if (Math.hypot(ax - bx, ay - by) >= a.r + b.r + 2) continue;
        quietos = false;
        const sentido = Math.sin(b.giro - a.giro) >= 0 ? 1 : -1;
        const peso = a.total / (a.total + b.total);
        a.giro -= (sentido * 0.03 * (1 - peso) * lado) / a.d / 2;
        b.giro += (sentido * 0.03 * peso * lado) / b.d / 2;
      }
    }
    if (quietos) break;
  }
  return puntos.map((p) => ({ ...p, x: xy(p)[0], y: xy(p)[1] }));
}

/** Lugar del nombre de cada país elegido: el lado que tapa menos marcas y nombres. { nombre, x, y, ancla }. */
export function rotular(puntos, nombres) {
  const cajas = [];
  return puntos.filter((p) => nombres.has(p.nombre)).map((p) => {
    const ancho = p.nombre.length * 7.6;
    const opciones = [
      { x: p.x + p.r + 4, y: p.y + 4, ancla: "start", desde: p.x + p.r + 4 },
      { x: p.x - p.r - 4, y: p.y + 4, ancla: "end", desde: p.x - p.r - 4 - ancho },
      { x: p.x, y: p.y - p.r - 5, ancla: "middle", desde: p.x - ancho / 2 },
      { x: p.x, y: p.y + p.r + 14, ancla: "middle", desde: p.x - ancho / 2 },
    ].map((o) => {
      const caja = [o.desde, o.y - 11, o.desde + ancho, o.y + 3];
      const toca = (q) => Math.hypot(q.x - Math.min(Math.max(q.x, caja[0]), caja[2]), q.y - Math.min(Math.max(q.y, caja[1]), caja[3])) < q.r + 1;
      const pisa = (c) => caja[0] < c[2] && c[0] < caja[2] && caja[1] < c[3] && c[1] < caja[3];
      const fuera = caja[0] < -198 || caja[2] > 198;
      return { ...o, caja, costo: puntos.filter((q) => q !== p && toca(q)).length + 3 * cajas.filter(pisa).length + (fuera ? 9 : 0) };
    });
    const mejor = opciones.reduce((a, b) => (b.costo < a.costo ? b : a));
    cajas.push(mejor.caja);
    return { nombre: p.nombre, x: mejor.x, y: mejor.y, ancla: mejor.ancla };
  });
}

const contar = (lista) => Object.fromEntries(MOTIVOS.map((m) => [m, lista.filter((x) => x.motivo === m).length]));
const orden = (a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es");
function agrupar(lista, claves) {
  const grupos = new Map();
  for (const x of lista) for (const k of claves(x)) grupos.set(k, [...(grupos.get(k) ?? []), x]);
  return grupos;
}

/** Cuentas de una cámara de viajes().camaras. */
export function graficos({ id, viajes }) {
  const oficial = new Map(fuente("2023-2028", "legisladores.json").map((l) => [String(l.idLegislador), l]));
  const deCamara = (l) => (/DIPUTADOS/.test(l?.camaraParlamentario) ? "diputados" : "senado");
  const vistos = new Set();
  const lista = [];
  let noRealizados = 0;
  let repetidos = 0;
  for (const v of viajes) {
    const paises = v.tipo === "interior" ? [] : paisesDe(v.destino);
    for (const p of v.viajeros) {
      if (p.noRealizado) {
        noRealizados++;
        continue;
      }
      const clave = [p.id, v.fecha, v.fechaDudosa ? v.motivo : "", paises.join() || v.destino].join("|");
      if (vistos.has(clave)) {
        repetidos++;
        continue;
      }
      vistos.add(clave);
      lista.push({ persona: p, paises, motivo: motivoDe(v), destino: v.destino, texto: v.motivo, fecha: v.fechaDudosa ? null : v.fecha, mes: v.mesLista ?? (v.fechaDudosa ? null : v.fecha.slice(0, 7)) });
    }
  }
  const personas = [...agrupar(lista, (x) => [x.persona.id]).values()]
    .map((suyos) => ({
      ...suyos[0].persona,
      otraCamara: deCamara(oficial.get(suyos[0].persona.id)) !== id,
      partido: legible(oficial.get(suyos[0].persona.id)?.partidoPolitico),
      vigente: Boolean(oficial.get(suyos[0].persona.id)?._propio?.vigente),
      total: suyos.length,
      motivos: contar(suyos),
      viajes: [...suyos].sort((a, b) => MOTIVOS.indexOf(a.motivo) - MOTIVOS.indexOf(b.motivo) || (a.mes ?? "").localeCompare(b.mes ?? "")),
    }))
    .sort(orden)
    // Quienes tienen la misma cantidad comparten el puesto.
    .map((p, _, todas) => ({ ...p, puesto: 1 + todas.filter((x) => x.total > p.total).length }));
  const paises = [...agrupar(lista, (x) => x.paises)].map(([nombre, suyos]) => ({ nombre, total: suyos.length, motivos: contar(suyos) })).sort(orden);

  const porMes = agrupar(lista.filter((x) => x.mes), (x) => [x.mes]);
  const claves = [...porMes.keys()].sort();
  const meses = [];
  for (let [a, m] = claves[0].split("-").map(Number); ; m === 12 ? (a++, (m = 1)) : m++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    const suyos = porMes.get(mes) ?? [];
    meses.push({ id: mes, total: suyos.length, motivos: contar(suyos) });
    if (mes >= claves.at(-1)) break;
  }
  return {
    total: lista.length,
    motivos: contar(lista),
    personas,
    paises,
    meses,
    noRealizados,
    repetidos,
    sinNombres: viajes.filter((v) => !v.viajeros.length).length,
    sinPais: lista.filter((x) => x.motivo !== "interior" && !x.paises.length).map((x) => x.destino),
  };
}
