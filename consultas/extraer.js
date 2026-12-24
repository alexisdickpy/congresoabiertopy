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
/** 2 si son iguales, 1 si se parecen, 0 si no. */
function parecido(a, b) {
  if (a === b) return 2;
  if (a.length < 4 || b.length < 4) return 0;
  const [x, y] = [sonido(a), sonido(b)];
  if (x === y) return 1.5;
  return Math.min(x.length, y.length) >= 6 && distancia(x, y) <= 1 ? 1 : 0;
}

// Palabras comunes que también son nombres o apellidos: solas no alcanzan para reconocer a alguien.
const COMUNES = new Set("del de la las los el blanco rios franco puerto pilar central san pedro vera rosario leon mercado ley leyes lista libre concepcion santa victoria luz sol villa campo jesus maria jose juan carlos luis".split(" "));
/** Apodos de uso público. */
const APODOS = { bachi: "basilio nunez", "beto ovelar": "silvio ovelar", "yamy nal": "norma aquino", chaqueñito: "javier vera", "lalo gomes": "eulalio gomes", "nano galaverna": "juan carlos galaverna" };

/**
 * Persona nombrada en el texto: { slug }, { ambigua: [slugs] } o {}.
 * `legisladores`: registros de /api/v1/legisladores.json.
 */
export function persona(texto, legisladores, camara) {
  let t = normalizar(texto);
  for (const [apodo, nombre] of Object.entries(APODOS)) t = t.replace(new RegExp(`\\b${apodo}\\b`), nombre);
  const palabras = t.split(" ").filter((p) => p.length > 2 && !/\d/.test(p));
  let mejor = 0;
  let lista = [];
  for (const l of legisladores) {
    const nombres = normalizar(l.nombres).split(" ");
    const apellidos = normalizar(l.apellidos).split(" ").filter((p) => p.length > 2 && !["del", "las", "los", "vda"].includes(p));
    let puntos = 0;
    let firmes = 0;
    let deApellido = false;
    for (const p of palabras) {
      const ap = Math.max(0, ...apellidos.map((x, i) => parecido(p, x) && parecido(p, x) + (i === 0 ? 0.5 : 0)));
      const no = Math.max(0, ...nombres.map((x) => parecido(p, x)));
      const v = Math.max(ap, no);
      if (!v) continue;
      puntos += v;
      if (ap) deApellido = true;
      if (!COMUNES.has(p)) firmes++;
    }
    if (!firmes) continue;
    // Solo un nombre de pila: vale si es poco común (lo decide el desempate) y está bien escrito.
    if (!deApellido && puntos < 2) continue;
    if (!deApellido) puntos -= 0.4;
    if (puntos > mejor + 0.01) [mejor, lista] = [puntos, [l]];
    else if (Math.abs(puntos - mejor) <= 0.01) lista.push(l);
  }
  if (lista.length > 1 && camara) {
    const deCamara = lista.filter((l) => normalizar(l.camaraParlamentario).includes(camara));
    if (deCamara.length) lista = deCamara;
  }
  if (!lista.length) return {};
  return lista.length === 1 ? { slug: lista[0]._propio.slug } : { ambigua: lista.map((l) => l._propio.slug) };
}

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

export const partido = (t) => PARTIDOS.find(([, r]) => r.test(normalizar(t)))?.[0];
export const departamento = (t) => DEPARTAMENTOS.find((d) => (ALIAS_DEPARTAMENTO[d] ?? new RegExp(`\\b${normalizar(d)}\\b`)).test(normalizar(t)));
export function camara(t) {
  const n = normalizar(t);
  const hay = (...formas) => n.split(" ").some((p) => formas.some((f) => parecido(p, f)));
  const s = hay("senado", "senador", "senadora", "senadores", "senadoras");
  const d = hay("diputado", "diputada", "diputados", "diputadas");
  return s === d ? undefined : s ? "senadores" : "diputados";
}

const dia = (a, m, d) => new Date(Date.UTC(a, m, d)).toISOString().slice(0, 10);
/** Período que pide la pregunta. `hoy` es una fecha "AAAA-MM-DD". */
export function fechas(texto, hoy) {
  const n = normalizar(texto);
  const [a, m] = hoy.split("-").map(Number);
  const anio = (x) => ({ desde: `${x}-01-01`, hasta: `${x}-12-31` });
  const mes = n.match(new RegExp(`\\b(${MESES.join("|").replace("septiembre", "sep?tiembre|setiembre")})(?: de(?:l)?)?(?: (20\\d\\d))?\\b`));
  if (mes && mes[1] !== undefined) {
    const i = /^se/.test(mes[1]) ? 8 : MESES.indexOf(mes[1]);
    const x = Number(mes[2] ?? (i + 1 > m ? a - 1 : a));
    return { desde: dia(x, i, 1), hasta: dia(x, i + 1, 0) };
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

// Palabras de la pregunta que no son el tema.
const RELLENO = new Set(
  "a al con de del el en la las lo los o u y e para por x que q se su sus un una unos unas es son fue ser era hay ay ahi algun alguna algunos algunas sobre acerca respecto relacion tema temas tiene tienen tenga tengan ver cual cuales como cuando donde quien quienes kien cuanto cuanta cuantos cuantas me te le les nos si no ya ese esa eso este esta esto mas muy todo toda todos todas ley leyes lei leis proyecto proyectos projecto projectos expediente voto votos votar votaron votacion votaciones boto botos resultado resultados senado senador senadora senadores senadoras diputado diputada diputados diputadas camara camaras congreso nacional nacionales legislador legisladora legisladores partido bancada sancionada sancionadas sancionado aprobada aprobadas aprobado aprobados aprobo aprobaron tramite estado existe existen busca buscar buscame quiero kiero saber sabes mostrame mostrar dame pasame decime contame info informacion datos lista che year año años ano anos pasado ultimo ultima ultimos ultimas ultimamente recientes reciente nuevo nueva nuevos nuevas ingreso presentado presentados presentada presentaron presento paso favor contra porfa favor durante desde hasta entre estan esta vigente vigentes actual actualmente algo cosa cosas fueron hubo habia hacer trata tratan refiere referente figura figuran abstuvo abstencion abstenciones ausente ausencias falto faltas"
    .split(" "),
);
const esRelleno = (p) => RELLENO.has(p) || (p.length >= 5 && [...RELLENO].some((r) => r.length >= 5 && parecido(p, r)));
/** Lo que queda de la pregunta al quitar lo ya reconocido: el tema para el buscador. */
export function tema(texto, quitar = []) {
  const fuera = quitar.flatMap((x) => normalizar(x).split(" ")).filter(Boolean);
  return normalizar(texto)
    .split(" ")
    .filter((p) => p.length > 1 && !/\d/.test(p) && !esRelleno(p) && !MESES.includes(p) && !fuera.some((x) => parecido(p, x)))
    .join(" ");
}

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
