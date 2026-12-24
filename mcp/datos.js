// Lectura de los archivos de la API (#205). El plan gratuito da 10 ms de procesamiento por consulta, así que
// de los archivos grandes se busca en el texto y se interpreta solo lo que se va a mostrar.

/** Error con un mensaje útil para el asistente: se devuelve como resultado de la herramienta. */
export class ErrorDeConsulta extends Error {}

/** Texto de un archivo de la API, por su dirección dentro de /api/v1/. */
export async function leerTexto(ctx, ruta) {
  let r;
  try {
    r = await ctx.pedir(`${ctx.sitio}/api/v1/${ruta}`);
  } catch {
    throw new ErrorDeConsulta("No se pudieron leer los datos en este momento. Se puede volver a intentar.");
  }
  if (r.status === 404) throw new ErrorDeConsulta(`No existe ${ruta}. Conviene buscar primero para obtener el identificador.`);
  if (!r.ok) throw new ErrorDeConsulta("No se pudieron leer los datos en este momento. Se puede volver a intentar.");
  return r.text();
}

export const leer = async (ctx, ruta) => JSON.parse(await leerTexto(ctx, ruta));

/** Posición siguiente al valor JSON que empieza en `i`, sin interpretarlo. */
function finDelValor(t, i) {
  let nivel = 0;
  for (; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c === 34) {
      // Cadena: termina en la primera comilla sin escapar.
      for (;;) {
        i = t.indexOf('"', i + 1);
        let barras = 0;
        while (t.charCodeAt(i - 1 - barras) === 92) barras++;
        if (barras % 2 === 0) break;
      }
    } else if (c === 123 || c === 91) nivel++;
    else if (c === 125 || c === 93) {
      if (nivel === 0) return i;
      if (--nivel === 0) return i + 1;
    } else if (c === 44 && nivel === 0) return i;
  }
  return i;
}

const INICIO = '"datos":';

/** `meta` de un archivo sin interpretar el resto. */
export function metaDe(texto) {
  const i = texto.indexOf(INICIO);
  return JSON.parse(`${texto.slice(0, i).replace(/,\s*$/, "")}}`).meta;
}

const SEPARADOR = "}},{"; // entre dos registros de un listado: cada uno termina en su _propio

/** Tramo de un archivo cuyo `datos` es una lista, o null si `datos` es un objeto. */
export function tramoDeLista(texto, desde, limite) {
  let i = texto.indexOf(INICIO) + INICIO.length;
  if (texto[i] !== "[") return null;
  i++;
  // Camino rápido: buscar el separador es mucho menos trabajo que recorrer el texto.
  const inicios = [i];
  for (let j = texto.indexOf(SEPARADOR, i); j >= 0; j = texto.indexOf(SEPARADOR, j + 3)) inicios.push(j + 3);
  if (inicios.length > 1) {
    const tramo = inicios.slice(desde, desde + limite);
    if (!tramo.length) return { total: inicios.length, elementos: [] };
    const siguiente = inicios[desde + limite];
    try {
      const elementos = JSON.parse(`[${texto.slice(tramo[0], siguiente ? siguiente - 1 : texto.lastIndexOf("]"))}]`);
      if (elementos.length === tramo.length) return { total: inicios.length, elementos };
    } catch {
      // El separador aparece también dentro de un registro: se recorre todo.
    }
  }
  const elementos = [];
  let total = 0;
  const saltarEspacios = () => {
    while (texto.charCodeAt(i) <= 32) i++;
  };
  saltarEspacios();
  while (i < texto.length && texto[i] !== "]") {
    const fin = finDelValor(texto, i);
    if (total >= desde && elementos.length < limite) elementos.push(JSON.parse(texto.slice(i, fin)));
    total++;
    i = fin;
    saltarEspacios();
    if (texto[i] === ",") i++;
    saltarEspacios();
  }
  return { total, elementos };
}

/** Registros de un listado, por la dirección de su ficha (`_propio.api`), en el orden pedido. */
export function registrosDeLista(texto, direcciones) {
  const faltan = new Set(direcciones);
  const hallados = new Map();
  const CLAVE = '"api":"';
  // Una sola pasada: cada registro termina en su _propio, "…}},{…".
  for (let i = texto.indexOf(INICIO); faltan.size && (i = texto.indexOf(CLAVE, i)) >= 0; i += CLAVE.length) {
    const api = texto.slice(i + CLAVE.length, texto.indexOf('"', i + CLAVE.length));
    if (!faltan.delete(api)) continue;
    const previo = texto.lastIndexOf(SEPARADOR, i);
    const inicio = previo < 0 ? texto.indexOf("[", texto.indexOf(INICIO)) + 1 : previo + 3;
    try {
      const r = JSON.parse(texto.slice(inicio, texto.indexOf("}}", i) + 2));
      if (r._propio?.api === api) hallados.set(api, r);
    } catch {
      // Otro formato: se resuelve abajo.
    }
  }
  if (hallados.size < direcciones.length) {
    for (const r of JSON.parse(texto).datos) if (direcciones.includes(r._propio?.api)) hallados.set(r._propio.api, r);
  }
  return direcciones.flatMap((d) => hallados.get(d) ?? []);
}

/** Igual que `normalizar` en sitio/src/lib/texto.js, con la que se arma el índice de búsqueda. */
export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

const LETRAS = { a: "[aáàâäã]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôöõ]", u: "[uúùûü]", n: "[nñ]", c: "[cç]" };

/**
 * Comprueba si un texto oficial tiene todas las palabras (o el comienzo de cada una), sin importar acentos ni
 * mayúsculas. Compara directo sobre el original: normalizar cientos de títulos cuesta mucho más.
 */
export function comparador(palabras) {
  const reglas = palabras.map((p) => new RegExp(`(?:^|[^a-z0-9áéíóúüñ])${[...p].map((c) => LETRAS[c] ?? c).join("")}`, "i"));
  return (texto) => reglas.every((regla) => regla.test(texto));
}

const COMUNES = new Set("a al con de del el en la las lo los o para por que se su un una y ley leyes proyecto proyectos senador senadora senadores diputado diputada diputados legislador legisladora legisladores sobre".split(" "));

/** Palabras de una búsqueda, sin las que están en casi todos los registros. */
export function terminos(texto) {
  const todas = [...new Set(normalizar(String(texto).replace(/(\d)\.(?=\d{3})/g, "$1")).split(" ").filter(Boolean))];
  const utiles = todas.filter((p) => !COMUNES.has(p));
  return (utiles.length ? utiles : todas).slice(0, 12);
}

/**
 * Busca en un índice de /api/v1/busqueda/: registros con todas las palabras (o el comienzo de cada una).
 * Si ninguno las tiene todas, los que tienen más, y `parcial` lo indica.
 */
export function buscarEnIndice(texto, palabras) {
  const CLAVE = '"palabras":"';
  const idHasta = (fin) => {
    const i = texto.lastIndexOf('"id":', fin) + 5;
    return JSON.parse(texto.slice(i, texto.indexOf(",", i)));
  };
  // Lo más común es que haya registros con todas: se mira solo donde está la palabra más larga, que suele ser la menos repetida.
  const [larga, ...otras] = [...palabras].sort((a, b) => b.length - a.length);
  const completos = [];
  for (let i = texto.indexOf(larga, texto.indexOf(INICIO) + INICIO.length); i >= 0; ) {
    const antes = texto.charCodeAt(i - 1);
    if (antes === 32 || (antes === 34 && texto.startsWith(CLAVE, i - CLAVE.length))) {
      const fin = texto.indexOf('"', i);
      const registro = ` ${texto.slice(texto.lastIndexOf('"', i - 1) + 1, fin)}`;
      if (otras.every((p) => registro.includes(` ${p}`))) completos.push(idHasta(fin));
      i = texto.indexOf(larga, fin);
    } else i = texto.indexOf(larga, i + 1);
  }
  if (completos.length || !otras.length) return { ids: completos, parcial: false };
  // Si no, se cuentan las palabras de cada registro.
  const aciertos = new Map(); // fin del texto de cada registro → cuántas palabras tiene
  for (const p of palabras) {
    let i = texto.indexOf(p, texto.indexOf(INICIO) + INICIO.length);
    while (i >= 0) {
      const antes = texto.charCodeAt(i - 1);
      if (antes === 32 || (antes === 34 && texto.startsWith(CLAVE, i - CLAVE.length))) {
        const fin = texto.indexOf('"', i);
        aciertos.set(fin, (aciertos.get(fin) ?? 0) + 1);
        i = texto.indexOf(p, fin);
      } else i = texto.indexOf(p, i + 1);
    }
  }
  let maximo = 0;
  for (const n of aciertos.values()) if (n > maximo) maximo = n;
  const ids = [...aciertos]
    .filter(([, n]) => n === maximo)
    .map(([fin]) => fin)
    .sort((a, b) => a - b)
    .map(idHasta);
  return { ids, parcial: ids.length > 0 && maximo < palabras.length };
}
