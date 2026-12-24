// Palabras de los debates de Diputados (#194). Sin HTML. Lee laboratorio/datos/palabras-diputados.json,
// que genera laboratorio/palabras.py a partir de los Diarios de Sesiones.
//
// Criterios:
// - Solo intervenciones de diputados. La conducción de la sesión y los invitados no cuentan.
// - Las comparaciones son cada 10.000 palabras: unos hablan mucho más que otros.
// - Palabras distintivas: las que un grupo usa más que el resto, no las que más usa. Se ordenan por la razón de
//   probabilidades logarítmica con prior de Dirichlet informativo (Monroe, Colaresi y Quinn, 2008), que evita
//   que dominen las muy raras o las muy comunes.
// - Partido: el actual (lib/afiliaciones.js) para todo el período.
// - Contar palabras no dice si se habló a favor o en contra.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { partidoActual } from "../lib/afiliaciones.js";
import { fuente, personas } from "../lib/datos.js";
import { clasePartido, partidoUnificado, siglaDe } from "../lib/partidos.js";
import * as rutas from "../lib/rutas.js";
import { legible } from "../lib/texto.js";

/** Mínimos de palabras dichas para comparar a un partido o a un diputado. */
export const MINIMO_PARTIDO = 20000;
export const MINIMO_DIPUTADO = 5000;
/** Un término distintivo se usó al menos estas veces; en un diputado, en estas sesiones distintas. */
export const MINIMO_USOS = 10;
export const MINIMO_SESIONES = 3;
/** Un término distintivo se usa al menos este número de veces más que en el resto. */
export const MINIMO_RAZON = 1.5;
/** Peso del prior, en palabras. */
const PESO = 2000;

// Vocabulario del trámite parlamentario: se puede buscar, pero no entra en las listas.
const TRAMITE = new Set(
  `proyecto proyectos ley leyes comision comisiones articulo articulos dictamen dictamenes aprobacion aprobar aprobado acompañar acompañamiento
  modificacion modificaciones rechazo rechazar declaracion resolucion bancada bancadas informe informes presente propuesta version
  aplazamiento postergacion mesa directiva presidencia proyectista proyectistas camaras senado senadores senador legisladores legislador
  sancion inciso parrafo texto exposicion motivos votar voto votacion debate oradores orador intervencion acta reglamento quorum estudio
  asesora aconseja sine die dias semanas semana meses mes año años ciento horas hora minutos minuto fecha preferencia sobretablas tablas
  presentado presentar presentamos presento proyectada general particular pedido pedidos aprobacion solicitamos trata acompañen acompañe`.split(/\s+/),
);
// Muletillas y palabras de enlace: tampoco dicen de qué se habla. También las terminadas en "-mente".
const MULETILLAS = new Set(
  `asimismo monton vuelta rato repente mencione menciono mencionar disculpen debido necesario mientras efecto ciertos ciertas distintos distintas
  saludarles saludar agradecerle agradecer agradecerles solicitarle ojala distinguidos distinguidas estimados estimadas estimado diferente importante importantes
  tiempo personas persona situacion millones adelante atras viendo queda quedar parecer imagino poquito etcetera deseo apreciados apreciadas expuesto visto afuera expresar`.split(/\s+/),
);
const ENLACE = new Set(["de", "del", "la", "las", "los", "el", "y", "a", "al", "en"]);
/** Si un término entra en las listas. Todos se pueden buscar igual. */
export function vaEnListas(clave, texto = clave) {
  const partes = clave.split(" ").filter((p) => !ENLACE.has(p));
  // Con puso (ko'ápe, he'i) son casi siempre partículas del guaraní.
  if (partes.some((p) => p.includes("'") || TRAMITE.has(p) || MULETILLAS.has(p) || p.endsWith("mente"))) return false;
  // Una palabra suelta muy corta solo si es una sigla (IPS).
  return partes.length > 1 || clave.length > 3 || texto === texto.toUpperCase();
}

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "palabras-diputados.json");

/** Términos distintivos de un grupo frente al resto: [{ i, usos, razon, z }], de más a menos distintivo. */
export function distintivos({ usos, total, usosTodos, totalTodos, sirve = () => true }) {
  const salida = [];
  for (const [i, n] of usos) {
    if (n < MINIMO_USOS || !sirve(i)) continue;
    const m = usosTodos[i] - n;
    const resto = totalTodos - total;
    const a = (PESO * usosTodos[i]) / totalTodos;
    const logit = (x, t) => Math.log((x + a) / (t + PESO - x - a));
    const z = (logit(n, total) - logit(m, resto)) / Math.sqrt(1 / (n + a) + 1 / (m + a));
    const razon = m ? n / total / (m / resto) : Infinity;
    if (z > 1.96 && razon >= MINIMO_RAZON) salida.push({ i, usos: n, razon, z });
  }
  return salida.sort((x, y) => y.z - x.z);
}

/** Quita los términos que repiten a otro ya elegido ("caja" y "caja fiscal"). */
export function sinRepetir(lista, claveDe, cantidad) {
  const elegidos = [];
  for (const x of lista) {
    const partes = claveDe(x).split(" ").filter((p) => p.length > 3);
    if (elegidos.some((e) => partes.some((p) => claveDe(e).split(" ").includes(p)))) continue;
    elegidos.push(x);
    if (elegidos.length === cantidad) break;
  }
  return elegidos;
}

const deTres = (c) => Array.from({ length: c.length / 3 }, (_, k) => [c[3 * k], c[3 * k + 1], c[3 * k + 2]]);
const trimestreDe = (mes) => `${mes.slice(0, 4)}-T${Math.ceil(Number(mes.slice(5)) / 3)}`;

let guardado;

export function palabras() {
  if (guardado) return guardado;
  const d = JSON.parse(readFileSync(RUTA, "utf-8"));
  const { terminos } = d;
  const claveDe = (x) => terminos[x.i][0];
  const visible = (i) => vaEnListas(terminos[i][0], terminos[i][1]);
  const usosTodos = terminos.map((t) => t[2]);
  const registros = new Map(fuente(d.periodo, "legisladores.json").map((l) => [String(l.idLegislador), l]));
  const slugs = new Map(personas().flatMap((p) => p.legisladores.map((l) => [String(l.idLegislador), p.slug])));

  const todos = Object.entries(d.diputados).map(([id, v]) => {
    const l = registros.get(id);
    const partido = partidoActual(l);
    return { id, nombre: legible(`${l.nombres} ${l.apellidos}`), url: rutas.legislador(slugs.get(id)), oficial: partido, partido: partidoUnificado(partido), ...v, c: deTres(v.c) };
  });
  const totalTodos = todos.reduce((s, x) => s + x.palabras, 0);
  // "Elisa" pasa a "Villa Elisa" si casi siempre se dice así.
  const enFrase = (lista) =>
    lista.map((x) => lista.find((y) => y !== x && y.usos >= 0.7 * x.usos && claveDe(y).split(" ").length > claveDe(x).split(" ").length && ` ${claveDe(y)} `.includes(` ${claveDe(x)} `)) ?? x);
  const mostrar = (lista, cantidad) =>
    sinRepetir(enFrase(lista), claveDe, cantidad).map((x) => ({ clave: terminos[x.i][0], texto: terminos[x.i][1], usos: x.usos, razon: x.razon }));

  const grupos = new Map();
  for (const x of todos) {
    if (!x.partido) continue;
    if (!grupos.has(x.partido.id)) grupos.set(x.partido.id, { id: x.partido.id, sigla: siglaDe(x.oficial), nombre: legible(x.partido.nombre), clase: clasePartido(x.oficial), palabras: 0, diputados: 0, usos: new Map(), quienes: new Map() });
    const g = grupos.get(x.partido.id);
    g.palabras += x.palabras;
    g.diputados++;
    for (const [i, n] of x.c) {
      g.usos.set(i, (g.usos.get(i) ?? 0) + n);
      g.quienes.set(i, (g.quienes.get(i) ?? 0) + 1);
    }
  }
  const partidos = [...grupos.values()].sort((a, b) => b.diputados - a.diputados || a.sigla.localeCompare(b.sigla, "es"));
  for (const g of partidos) {
    g.compara = g.palabras >= MINIMO_PARTIDO;
    // Con varios diputados, el término no puede ser de uno solo.
    const sirve = (i) => visible(i) && g.quienes.get(i) >= Math.min(2, g.diputados);
    g.distintivas = g.compara ? mostrar(distintivos({ usos: g.usos, total: g.palabras, usosTodos, totalTodos, sirve }), 10) : [];
  }

  const diputados = todos
    .map((x) => {
      const sesiones = new Map(x.c.map(([i, , s]) => [i, s]));
      const compara = x.palabras >= MINIMO_DIPUTADO;
      const sirve = (i) => visible(i) && sesiones.get(i) >= MINIMO_SESIONES;
      return {
        id: x.id,
        nombre: x.nombre,
        url: x.url,
        sigla: siglaDe(x.oficial),
        clase: clasePartido(x.oficial),
        palabras: x.palabras,
        sesiones: x.sesiones,
        compara,
        distintivas: compara ? mostrar(distintivos({ usos: x.c, total: x.palabras, usosTodos, totalTodos, sirve }), 6) : [],
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const trimestres = [];
  for (const [mes, v] of Object.entries(d.meses)) {
    const id = trimestreDe(mes);
    if (trimestres.at(-1)?.id !== id) trimestres.push({ id, palabras: 0, usos: new Map() });
    const t = trimestres.at(-1);
    t.palabras += v.palabras;
    for (let k = 0; k < v.c.length; k += 2) t.usos.set(v.c[k], (t.usos.get(v.c[k]) ?? 0) + v.c[k + 1]);
  }
  for (const t of trimestres) {
    t.distintivas = t.palabras >= MINIMO_PARTIDO ? mostrar(distintivos({ usos: t.usos, total: t.palabras, usosTodos, totalTodos, sirve: visible }), 6) : [];
  }

  const lista = (frase, cantidad) =>
    terminos
      .map(([clave, texto, usos], i) => ({ i, clave, texto, usos }))
      .filter((t) => t.clave.includes(" ") === frase && visible(t.i))
      .slice(0, cantidad);

  guardado = {
    datos: d,
    totalTodos,
    atribuido: d.reparto.diputados / (d.reparto.diputados + d.reparto.otros),
    sesiones: d.sesiones,
    masUsadas: lista(false, 25),
    frases: lista(true, 25),
    partidos,
    diputados,
    trimestres,
    paraBuscador: () => paraBuscador({ terminos, todos, partidos, trimestres }),
  };
  return guardado;
}

/** Conteos para el navegador: por término, usos por partido y trimestre y los cinco diputados que más lo usan. */
function paraBuscador({ terminos, todos, partidos, trimestres }) {
  const quienes = terminos.map(() => []);
  todos.forEach((x, k) => {
    if (x.palabras >= MINIMO_DIPUTADO) for (const [i, n] of x.c) if (n >= 5) quienes[i].push([k, n]);
  });
  const parte = ([k, n]) => n / todos[k].palabras;
  return {
    partidos: partidos.filter((p) => p.compara).map((p) => ({ sigla: p.sigla, clase: p.clase, palabras: p.palabras })),
    trimestres: trimestres.map((t) => ({ id: t.id, palabras: t.palabras })),
    diputados: todos.map((x) => ({ nombre: x.nombre, sigla: siglaDe(x.oficial), clase: clasePartido(x.oficial), url: x.url, palabras: x.palabras })),
    terminos: terminos.map(([clave, texto, usos], i) => [
      clave,
      texto,
      usos,
      partidos.filter((p) => p.compara).map((p) => p.usos.get(i) ?? 0),
      trimestres.map((t) => t.usos.get(i) ?? 0),
      quienes[i].sort((a, b) => parte(b) - parte(a)).slice(0, 5).flat(),
    ]),
  };
}
