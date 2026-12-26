// Búsqueda en los debates de Diputados (#198). Sin HTML ni dependencias: la usan la compilación, que arma el
// índice, y el navegador, que lo consulta.
//
// Todas las palabras de los debates están numeradas de corrido. El índice guarda, por palabra, los lugares en que
// aparece, como diferencias con el anterior. Las muy comunes ("de", "la") ocuparían demasiado: se guardan junto a
// la palabra que las sigue ("de jubilaciones"), y así las frases que las llevan también se encuentran exactas.

const PALABRA = /[\p{L}\p{M}\p{N}]+(?:['’ʼ´‘`][\p{L}\p{M}]+)*/gu;

/** Minúsculas, sin tildes y con la ñ. */
const clave = (palabra) =>
  palabra
    .toLowerCase()
    .replace(/[’ʼ´‘`]/g, "'")
    .normalize("NFD")
    .replace(/n\u0303/g, "ñ")
    .replace(/\p{Mn}/gu, "");

/** Palabras de un texto: [{ clave, desde, hasta }], con su lugar en el texto. */
export const separar = (texto) => [...String(texto).matchAll(PALABRA)].map((m) => ({ clave: clave(m[0]), desde: m.index, hasta: m.index + m[0].length }));
export const claves = (texto) => separar(texto).map((p) => p.clave);

/** Último lugar de `inicios` (en orden) que no pasa de `x`. */
export function ubicar(inicios, x) {
  let a = 0;
  let b = inicios.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (inicios[m] <= x) a = m;
    else b = m - 1;
  }
  return a;
}
/** Orden de las palabras en el índice. No depende del idioma del navegador. */
export const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Archivo del índice que tiene una palabra. `primeras`: la primera de cada archivo. */
export function archivoDe(primeras, palabra) {
  let k = 0;
  while (k + 1 < primeras.length && comparar(primeras[k + 1], palabra) <= 0) k++;
  return k;
}

export const comprimir = (lugares) => lugares.map((x, i) => (i ? x - lugares[i - 1] : x));
export function expandir(saltos) {
  let suma = 0;
  return saltos.map((s) => (suma += s));
}

/**
 * Qué pedir al índice para una búsqueda. Las palabras muy comunes del final no se tienen en cuenta.
 * frase: [{ palabra, tras, corre }]: `palabra`, precedida por la común `tras` si la hay, a `corre` lugares del inicio.
 * sueltas: las palabras que no son comunes, sin repetir.
 */
export function planear(texto, comunes) {
  const lista = claves(texto);
  while (lista.length && comunes.has(lista.at(-1))) lista.pop();
  const frase = [];
  lista.forEach((palabra, i) => {
    if (comunes.has(palabra)) return frase.push({ palabra: lista[i + 1], tras: palabra, corre: i + 1 });
    if (!i || !comunes.has(lista[i - 1])) frase.push({ palabra, tras: null, corre: i });
  });
  return { largo: lista.length, frase, sueltas: [...new Set(lista.filter((p) => !comunes.has(p)))] };
}

/** Lugares donde empieza la frase. `entradas`: Map de palabra a { l: saltos, t: { común: saltos } }. */
export function lugaresDeFrase({ frase }, entradas) {
  const listas = frase
    .map(({ palabra, tras, corre }) => {
      const e = entradas.get(palabra);
      return { corre, lugares: expandir((tras ? e?.t?.[tras] : e?.l) ?? []) };
    })
    .sort((a, b) => a.lugares.length - b.lugares.length);
  if (!listas.length) return [];
  const [menor, ...otras] = listas;
  const conjuntos = otras.map((o) => ({ corre: o.corre, lugares: new Set(o.lugares) }));
  return menor.lugares.map((x) => x - menor.corre).filter((x) => conjuntos.every((c) => c.lugares.has(x + c.corre)));
}

/** Agrupa lugares por intervención: [{ n: intervención, lugares }]. */
export function porIntervencion(lugares, inicios) {
  const salida = [];
  for (const x of lugares) {
    const n = ubicar(inicios, x);
    if (salida.at(-1)?.n === n) salida.at(-1).lugares.push(x);
    else salida.push({ n, lugares: [x] });
  }
  return salida;
}

/** Intervenciones que tienen todas las palabras, juntas o no. Sus lugares son los de la menos usada. */
export function conTodas({ sueltas }, entradas, inicios) {
  const grupos = sueltas.map((p) => porIntervencion(expandir(entradas.get(p)?.l ?? []), inicios)).sort((a, b) => a.length - b.length);
  if (!grupos.length) return [];
  const otras = grupos.slice(1).map((g) => new Set(g.map((x) => x.n)));
  return grupos[0].filter((x) => otras.every((o) => o.has(x.n)));
}

/**
 * Otras formas de una palabra ("jubilado": "jubilados", "jubilación"), de más a menos usadas: [forma escrita, usos].
 * De las cortas, solo el plural o el singular: "salud" no lleva a "saludo".
 */
export function parecidas(palabra, archivo) {
  const raiz = palabra.slice(0, -2);
  const plural = (a, b) => b === `${a}s` || b === `${a}es`;
  const sirve = palabra.length >= 7 ? (p) => p.startsWith(raiz) : (p) => plural(p, palabra) || plural(palabra, p);
  return Object.entries(archivo)
    .filter(([p, e]) => p !== palabra && e.l && sirve(p))
    .map(([p, e]) => [e.f ?? p, e.l.length])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
}

/**
 * Fragmento literal alrededor de un lugar. `tramos`: [{ n, pagina, desde, texto }] de los archivos de texto.
 * `inicio` y `cierre`: lugares donde empieza la intervención y donde ya terminó.
 * Devuelve { pagina, partes: [{ texto, marca }], antes, despues }: la página es donde empieza lo buscado.
 */
export function fragmento(tramos, { n, inicio, cierre, lugar, largo, marcar, contexto = 28 }) {
  const propias = [];
  for (const t of tramos) if (t.n === n) separar(t.texto).forEach((p, i, todas) => propias.push({ ...p, t, lugar: t.desde + i, ultima: i === todas.length - 1 }));
  const i = propias.findIndex((p) => p.lugar === lugar);
  if (i < 0) return null;
  let desde = Math.max(0, i - contexto);
  let hasta = Math.min(propias.length - 1, i + largo - 1 + contexto);
  // No corta una cifra ("40.000.000") ni nada que se escriba sin espacios.
  const pegadas = (a, b) => a.t === b.t && !/\s/.test(a.t.texto.slice(a.hasta, b.desde));
  while (desde > 0 && pegadas(propias[desde - 1], propias[desde])) desde--;
  while (hasta < propias.length - 1 && pegadas(propias[hasta], propias[hasta + 1])) hasta++;
  const partes = [];
  const sumar = (texto, marca) => {
    if (!texto) return;
    if (partes.at(-1)?.marca === marca) partes.at(-1).texto += texto;
    else partes.push({ texto, marca });
  };
  const marcada = (p) => (p.lugar >= lugar && p.lugar < lugar + largo) || Boolean(marcar?.has(p.clave));
  for (let k = desde; k <= hasta; k++) {
    const p = propias[k];
    if (k > desde) {
      const a = propias[k - 1];
      const entre = a.t === p.t ? p.t.texto.slice(a.hasta, p.desde) : `${a.t.texto.slice(a.hasta)} ${p.t.texto.slice(0, p.desde)}`;
      // Lo que separa dos palabras de la misma frase se marca con ellas.
      sumar(entre, marcada(a) && marcada(p) && p.lugar > lugar && p.lugar < lugar + largo);
    }
    sumar(p.t.texto.slice(p.desde, p.hasta), marcada(p));
  }
  const fin = propias[hasta];
  if (hasta === propias.length - 1) sumar(fin.t.texto.slice(fin.hasta), false);
  return { pagina: propias[i].t.pagina, partes, antes: propias[desde].lugar > inicio, despues: fin.lugar < cierre - 1 };
}
