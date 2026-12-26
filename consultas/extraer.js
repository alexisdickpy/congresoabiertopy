// Datos que el programa reconoce en la pregunta sin ningún modelo: persona, ley, partido, cámara, fechas y demás.
import { normalizar } from "../mcp/datos.js";

const MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");

/** Cantidad de letras que hay que cambiar para pasar de una palabra a otra. */
export function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length];
}
/** Escritura aproximada al sonido, para comparar "busarquis" con "buzarquis" o "patrik" con "patrick". */
const sonido = (p) => p.replace(/ck/g, "k").replace(/qu(?=[ei])/g, "k").replace(/c(?=[ei])/g, "s").replace(/[cq]/g, "k").replace(/z/g, "s").replace(/v/g, "b").replace(/h/g, "").replace(/ll/g, "y").replace(/(.)\1/g, "$1");
/** Si para pasar de una palabra a otra alcanza con cambiar, agregar o quitar una letra. */
function cerca(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const conSonido = (p) => ({ p, s: sonido(p) });
/** 2 si son iguales, 1,5 si suenan igual, 1 si cambia una letra, 0 si no se parecen. */
function parecido(a, b) {
  if (a.p === b.p) return 2;
  if (a.p.length < 4 || b.p.length < 4) return 0;
  if (a.s === b.s) return 1.5;
  return a.s.length >= 6 && b.s.length >= 6 && cerca(a.s, b.s) ? 1 : 0;
}

// Palabras comunes que también son nombres o apellidos: solas no alcanzan para reconocer a alguien.
const COMUNES = new Set("del de la las los el blanco rios franco puerto pilar central san pedro vera rosario leon mercado ley leyes lista libre concepcion santa victoria luz sol villa campo jesus maria jose juan carlos luis dia dias".split(" "));
/** Apodos de uso público. */
const APODOS = { bachi: "basilio nunez", "beto ovelar": "silvio ovelar", "yamy nal": "norma aquino", chaqueñito: "javier vera", "lalo gomes": "eulalio gomes", "nano galaverna": "juan carlos galaverna" };

/** Nombres y apellidos ya separados: prepararlos en cada pregunta gastaba casi todo el procesamiento. */
const preparados = new WeakMap();
function preparar(legisladores) {
  if (!preparados.has(legisladores)) {
    preparados.set(
      legisladores,
      legisladores.map((l) => ({
        l,
        nombres: normalizar(l.nombres).split(" ").map(conSonido),
        apellidos: normalizar(l.apellidos).split(" ").filter((p) => p.length > 2 && !["del", "las", "los", "vda"].includes(p)).map(conSonido),
      })),
    );
  }
  return preparados.get(legisladores);
}

/**
 * Persona nombrada en el texto: { slug, firme }, { ambigua: [slugs] } o {}. `firme`: coinciden dos palabras o más.
 * `legisladores`: registros de /api/v1/legisladores.json. `todas`: el texto es solo un nombre, así que cada palabra
 * tiene que ser de esa persona ("Santiago Peña" no es otra persona de apellido Peña).
 */
export function persona(texto, legisladores, camara, { todas = false, exacta = false } = {}) {
  let t = normalizar(texto);
  for (const [apodo, nombre] of Object.entries(APODOS)) t = t.replace(normalizar(apodo), nombre);
  const palabras = t.split(" ").filter((p) => p.length > 2 && !/\d/.test(p) && !RELLENO.has(p)).map(conSonido).filter((p) => !PARTICULAS.has(p.p));
  if (!palabras.length) return {};
  let mejor = 0;
  let lista = [];
  let firme = false;
  for (const { l, nombres, apellidos } of preparar(legisladores)) {
    let puntos = 0;
    let coinciden = 0;
    let raras = 0;
    let deApellido = false;
    for (const p of palabras) {
      let ap = 0;
      apellidos.forEach((x, i) => {
        const v = parecido(p, x);
        if (v) ap = Math.max(ap, v + (i === 0 ? 0.5 : 0));
      });
      let v = ap;
      for (const x of nombres) v = Math.max(v, parecido(p, x));
      if (!v) continue;
      puntos += v;
      coinciden++;
      if (ap) deApellido = true;
      if (!COMUNES.has(p.p)) raras++;
    }
    if (!raras || (todas && coinciden < palabras.length) || (exacta && puntos < 2 * palabras.length)) continue;
    if (!deApellido && puntos < 2) continue;
    if (!deApellido) puntos -= 0.4;
    if (puntos > mejor + 0.01) [mejor, lista, firme] = [puntos, [l], coinciden > 1];
    else if (Math.abs(puntos - mejor) <= 0.01) lista.push(l);
  }
  if (lista.length > 1 && camara) {
    const deCamara = lista.filter((l) => normalizar(l.camaraParlamentario).includes(camara));
    if (deCamara.length) lista = deCamara;
  }
  if (!lista.length) return {};
  return lista.length === 1 ? { slug: lista[0]._propio.slug, firme } : { ambigua: lista.map((l) => l._propio.slug) };
}
const PARTICULAS = new Set(["del", "las", "los", "vda", "don", "doña", "dona", "señor", "senor", "señora", "senora"]);

const PARTIDOS = [
  ["asociacion-nacional-republicana-anr", /\b(anr|colorad[oa]s?|asociacion nacional republicana)\b/],
  ["partido-liberal-radical-autentico-plra", /\b(plra|liberal(es)?)\b/],
  ["movimiento-conciencia-democratica-nacional", /\b(yo creo|conciencia democratica)\b/],
  ["partido-cruzada-nacional", /\bcruzada nacional\b/],
  ["partido-encuentro-nacional-pen", /\b(encuentro nacional|pen)\b/],
  ["partido-patria-querida-ppq", /\b(patria querida|ppq)\b/],
  ["partido-pais-solidario-pps", /\b(pais solidario|pps)\b/],
  ["partido-democratico-progresista-pdp", /\b(democratico progresista|pdp|progresistas?)\b/],
  ["partido-participacion-ciudadana", /\b(participacion ciudadana|ppc)\b/],
  ["independiente", /\bindependientes?\b/],
];
const DEPARTAMENTOS = ["ALTO PARANÁ", "AMAMBAY", "ALTO PARAGUAY", "GUAIRÁ", "ÑEEMBUCÚ", "CORDILLERA", "CENTRAL", "MISIONES", "PARAGUARÍ", "SAN PEDRO", "ITAPÚA", "CAAGUAZÚ", "CANINDEYÚ", "PTE. HAYES", "CAPITAL", "CAAZAPÁ", "CONCEPCION", "BOQUERÓN"];
const ALIAS_DEPARTAMENTO = { "PTE. HAYES": /\bpresidente hayes\b|\bpte hayes\b/, CAPITAL: /\bcapital\b|\basuncion\b/ };

/** Si el tema es, en realidad, el apellido de quien presentó: "proyectos de Rolón". Tiene que estar bien escrito. */
export function autor(texto, pregunta, legisladores, cam) {
  const quien = persona(texto, legisladores, cam, { todas: true, exacta: true });
  return (quien.slug || quien.ambigua) && new RegExp(`\\b(de|del|por)( (el|la))?( (senador|diputado)a?)? ${normalizar(texto)}\\b`).test(normalizar(pregunta)) ? quien : {};
}

export const partido = (t) => PARTIDOS.find(([, r]) => r.test(normalizar(t)))?.[0];
/** Nombre para mostrar de cada departamento oficial. */
export const DEPARTAMENTOS_CON_NOMBRE = Object.fromEntries(
  DEPARTAMENTOS.map((d) => [d, { "PTE. HAYES": "Presidente Hayes", CAPITAL: "la Capital", CONCEPCION: "Concepción" }[d] ?? d.toLowerCase().replace(/(^| )(\p{L})/gu, (_, e, l) => e + l.toUpperCase())]),
);
const PARTES_DEPARTAMENTO = DEPARTAMENTOS.map((d) => [d, normalizar(d).split(" ").map(conSonido)]);
export function departamento(t) {
  const n = normalizar(t);
  const exacto = DEPARTAMENTOS.find((d) => (ALIAS_DEPARTAMENTO[d] ?? new RegExp(`\\b${normalizar(d)}\\b`)).test(n));
  if (exacto) return exacto;
  // Con errores de escritura: "ñembucu", "caguazu".
  const palabras = n.split(" ").map(conSonido);
  return PARTES_DEPARTAMENTO.find(([d, partes]) => !ALIAS_DEPARTAMENTO[d] && partes.every((x) => palabras.some((p) => parecido(p, x))))?.[0];
}
const DE_SENADORES = ["senado", "senador", "senadora", "senadores", "senadoras"].map(conSonido);
const DE_DIPUTADOS = ["diputado", "diputada", "diputados", "diputadas"].map(conSonido);
export function camara(t) {
  const n = normalizar(t);
  const palabras = n.split(" ").map(conSonido);
  const hay = (formas) => palabras.some((p) => formas.some((f) => parecido(p, f)));
  const s = hay(DE_SENADORES);
  const d = hay(DE_DIPUTADOS);
  return s === d ? undefined : s ? "senadores" : "diputados";
}

const dia = (a, m, d) => new Date(Date.UTC(a, m, d)).toISOString().slice(0, 10);
/** Período que pide la pregunta. `hoy` es una fecha "AAAA-MM-DD". */
export function fechas(texto, hoy) {
  const n = normalizar(texto);
  const [a, m, d] = hoy.split("-").map(Number);
  const anio = (x) => ({ desde: `${x}-01-01`, hasta: `${x}-12-31` });
  const mes = n.match(new RegExp(`\\b(${MESES.join("|").replace("septiembre", "sep?tiembre|setiembre")})(?: de(?:l)?)?(?: (20\\d\\d))?\\b`));
  if (mes && mes[1] !== undefined) {
    const i = /^se/.test(mes[1]) ? 8 : MESES.indexOf(mes[1]);
    const x = Number(mes[2] ?? (i + 1 > m ? a - 1 : a));
    return { desde: dia(x, i, 1), hasta: dia(x, i + 1, 0) };
  }
  // Las semanas empiezan el lunes.
  const semana = /\besta semana\b/.test(n) ? 0 : /\bsemana (pasada|anterior)\b/.test(n) ? 1 : null;
  if (semana !== null) {
    const lunes = d - ((new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7) - 7 * semana;
    return { desde: dia(a, m - 1, lunes), hasta: dia(a, m - 1, lunes + 6) };
  }
  if (/\beste mes\b/.test(n)) return { desde: dia(a, m - 1, 1), hasta: dia(a, m, 0) };
  if (/\b(el )?mes pasado\b/.test(n)) return { desde: dia(a, m - 2, 1), hasta: dia(a, m - 1, 0) };
  if (/\beste año\b|\beste ano\b/.test(n)) return anio(a);
  if (/\baño pasado\b|\bano pasado\b/.test(n)) return anio(a - 1);
  const anios = [...n.replace(/\bley(es)?\b[^.]{0,20}?\d{1,4} (de )?20\d\d/g, "").matchAll(/(?<!\d )\b(20[0-3]\d)\b/g)].map((x) => Number(x[1])).sort();
  if (!anios.length) return {};
  if (/\bdesde\b/.test(n) && anios.length === 1) return { desde: `${anios[0]}-01-01` };
  return { desde: `${anios[0]}-01-01`, hasta: `${anios.at(-1)}-12-31` };
}

export function ley(texto) {
  const t = String(texto).replace(/(\d)\.(?=\d{3}\b)/g, "$1");
  const conPalabra = t.match(/\ble[iy](?:es)?\b\D{0,12}?(\d{1,4})\b/i)?.[1];
  // Sin la palabra "ley", solo los números que se usan desde 2023.
  return conPalabra && !/^20\d\d$/.test(conPalabra) ? conPalabra : t.match(/\b7\d{3}\b/)?.[0];
}
export const expediente = (t) => t.match(/\b([sd])\s?-?\s?(\d{6,7})\b/i)?.slice(1).join("-").toUpperCase();

export function sentido(texto) {
  const n = normalizar(texto);
  if (/\babst(en|uv|in)/.test(n) || /\bvot\w* (en )?blanco\b/.test(n)) return "ABSTENCIÓN/BLANCO";
  if (/\bausen|\bfalt(o|a|aron)\b/.test(n)) return "AUSENTE";
  if (/\ben contra\b|\b(q|que) no\b|\brechaz/.test(n)) return "NO";
  if (/\ba favor\b|\b(q|que) si\b|\bapoy(o|a|aron)\b/.test(n)) return "SI";
  return undefined;
}
export function metrica(texto) {
  const n = normalizar(texto);
  if (/\babst(en|uv|in)|\ben blanco\b/.test(n)) return "abstencion";
  if (/\bausen|\bfalt|\basist|\bpresen/.test(n)) return "ausente";
  if (/\bdistint|\bdiferent|\bdisiden|\bcontra (de )?su (partido|bancada)|\bmayoria\b/.test(n)) return "distinto";
  return undefined;
}

/** "más" o "menos" si pregunta quién va, asiste o vota más o menos, sin nombrar otra medida. */
export function participacion(texto) {
  const n = normalizar(texto);
  const va = "(?:va|van|fue|fueron|asiste|asisten|asistio|vota|votan|voto|votaron|participa|participan|participo)";
  if (/\b(ausen|falt|abst|distint|diferent|contra|rebeld|favor|parecid|igual)/.test(n)) return undefined;
  const m = n.match(new RegExp(`\\b${va} (mas|menos)\\b|\\b(mas|menos) ${va}\\b`));
  return m?.[1] ?? m?.[2];
}

// Palabras de la pregunta que no son el tema.
const RELLENO = new Set(
  "a al con de del el en la las lo los o u y e para por x que q se su sus un una unos unas es son fue ser era hay ay ahi algun alguna algunos algunas sobre acerca respecto relacion tema temas tiene tienen tenga tengan ver cual cuales como cuando donde quien quienes kien cuanto cuanta cuantos cuantas me te le les nos si no ya ese esa eso este esta esto mas muy todo toda todos todas ley leyes lei leis proyecto proyectos projecto projectos expediente voto votos votar votaron votacion votaciones boto botos resultado resultados senado senador senadora senadores senadoras diputado diputada diputados diputadas camara camaras congreso nacional nacionales legislador legisladora legisladores partido bancada sancionada sancionadas sancionado sancionados rechazado rechazados archivado archivados retirado retirados vetado vetados logro lograron convertir menos total autor autora autores aprobacion aprobaciones consiguio consiguieron sancionaron promulgado promulgados promulgada promulgadas convertido convertidos convirtieron convirtio aprobada aprobadas aprobado aprobados aprobo aprobaron tramite estado existe existen busca buscar buscame quiero kiero saber sabes mostrame mostrar dame pasame decime contame info informacion datos lista che year año años ano anos pasado ultimo ultima ultimos ultimas ultimamente recientes reciente nuevo nueva nuevos nuevas ingreso presentado presentados presentada presentaron presento paso favor contra porfa favor durante desde hasta entre estan esta vigente vigentes actual actualmente algo cosa cosas fueron hubo habia hacer trata tratan refiere referente figura figuran abstuvo abstencion abstenciones ausente ausencias falto faltas historial vez veces salio salieron quedo ingresaron ayer hoy mes meses semana semanas dia dias cada nominal nominales registro registros"
    .split(" "),
);
const RELLENO_CON_SONIDO = [...RELLENO].filter((p) => p.length >= 5).map(conSonido);
const esRelleno = (p) => RELLENO.has(p.p) || (p.p.length >= 5 && RELLENO_CON_SONIDO.some((r) => parecido(p, r)));
/** Lo que queda de la pregunta al quitar lo ya reconocido: el tema para el buscador. */
export function tema(texto, quitar = []) {
  const fuera = quitar.flatMap((x) => normalizar(x).split(" ")).filter(Boolean).map(conSonido);
  return normalizar(texto)
    .split(" ")
    .map(conSonido)
    .filter((p) => p.p.length > 1 && !/\d/.test(p.p) && !esRelleno(p) && !MESES.includes(p.p) && !fuera.some((x) => parecido(p, x)))
    .map((p) => p.p)
    .join(" ");
}

/** Palabras de los títulos de leyes y proyectos, para corregir la escritura del tema. `palabras`: lista sin repetir. */
export function vocabulario(palabras) {
  const conocidas = new Set(palabras);
  const porSonido = new Map();
  for (const p of palabras) if (p.length > 3 && !porSonido.has(sonido(p))) porSonido.set(sonido(p), p);
  return { conocidas, porSonido };
}
/** El mismo vocabulario a partir de vocabulario.json, que ya trae los sonidos. */
export const vocabularioListo = ({ palabras, porSonido }) => ({ conocidas: new Set(palabras), porSonido: new Map(Object.entries(porSonido)) });
/** "tavaco" → "tabaco", si solo la segunda figura en los títulos. Lo que no se reconoce queda igual. */
export const corregirEscritura = (texto, { conocidas, porSonido }) => texto.split(" ").map((p) => (conocidas.has(p) ? p : (porSonido.get(sonido(p)) ?? p))).join(" ");

/** Todo lo que el programa reconoce en una pregunta. */
export function extraer(pregunta, legisladores, hoy) {
  const cam = camara(pregunta);
  const quien = persona(pregunta, legisladores, cam);
  const p = partido(pregunta);
  const slugs = quien.slug ? [quien.slug] : (quien.ambigua ?? []);
  const nombres = slugs.map((s) => legisladores.find((l) => l._propio.slug === s)._propio.nombre);
  const sinPartido = PARTIDOS.reduce((t, [, r]) => t.replace(new RegExp(r, "g"), " "), normalizar(pregunta));
  return {
    persona: quien.slug,
    personaFirme: quien.firme,
    personaAmbigua: quien.ambigua,
    ley: ley(pregunta),
    expediente: expediente(pregunta),
    partido: p,
    camara: cam,
    departamento: departamento(pregunta),
    sentido: sentido(pregunta),
    metrica: metrica(pregunta),
    texto: tema(sinPartido, nombres) || undefined,
    ...fechas(pregunta, hoy),
  };
}
