// Índice de los debates de cada cámara (#198, #204). Sin HTML. Lee datos/propios/debates/ y debates-senado/, que generan
// laboratorio/debates.py y debates_senado.py (rama laboratorio) a partir de los Diarios de Sesiones, y lo reparte en archivos chicos: el navegador
// descarga solo los de las palabras buscadas y los de los fragmentos que muestra.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { claves, comparar, comprimir, separar } from "./buscadorDebates.js";
import { CARPETAS_DEBATES, carpetaDatos } from "./datos.js";
import { palabras } from "./palabras.js";

/** Una palabra con más usos que estos se guarda solo junto a la que la sigue. */
export const MUY_COMUN = 20000;
/** Tamaño buscado de cada archivo, sin comprimir: caracteres del índice y palabras de texto. */
const LARGO_INDICE = 100000;
const PALABRAS_TEXTO = 3000;

const guardado = {};

/** `camara`: "diputados" o "senadores". En la salida, `diputados` son las personas de esa cámara. */
export function debates(camara = "diputados") {
  if (guardado[camara]) return guardado[camara];
  const CARPETA = join(carpetaDatos, CARPETAS_DEBATES[camara]);
  const diarios = readdirSync(CARPETA)
    .map((a) => JSON.parse(readFileSync(join(CARPETA, a), "utf-8")))
    .sort((a, b) => comparar(a.fecha, b.fecha) || comparar(a.url, b.url));

  const diputados = palabras(camara).diputados;
  const personas = diputados.map(({ id, nombre, corto, sigla, clase, foto, url }) => ({ id, nombre, corto, sigla, clase, foto, url }));
  const lugarDe = new Map(personas.map((p, i) => [Number(p.id), i]));
  // Quien no se pudo unir a un diputado figura con el rótulo del diario, tal cual.
  const sinUnir = new Map();

  const sesiones = [];
  // Por intervención: quién habla y cuántas palabras dice.
  const hablas = [];
  const textos = [];
  const inicioTextos = [];
  const lugares = new Map();
  // Cómo se escribe cada palabra, en minúsculas y con sus tildes.
  const formas = new Map();
  let total = 0;
  let enArchivo = Infinity;
  for (const d of diarios) {
    let propias = 0;
    for (const x of d.intervenciones) {
      let quien = lugarDe.get(x.idLegislador);
      if (quien === undefined) {
        if (!sinUnir.has(x.encabezado)) sinUnir.set(x.encabezado, personas.push({ rotulo: x.encabezado }) - 1);
        quien = sinUnir.get(x.encabezado);
      }
      const desde = total;
      for (const [pagina, texto] of x.paginas) {
        if (enArchivo >= PALABRAS_TEXTO) {
          textos.push([]);
          inicioTextos.push(total);
          enArchivo = 0;
        }
        const lista = separar(texto);
        textos.at(-1).push({ n: hablas.length, pagina, desde: total, texto });
        for (const p of lista) {
          if (!lugares.has(p.clave)) lugares.set(p.clave, []);
          lugares.get(p.clave).push(total++);
          const forma = texto.slice(p.desde, p.hasta).toLowerCase();
          if (forma !== p.clave) formas.set(forma, (formas.get(forma) ?? 0) + 1);
        }
        enArchivo += lista.length;
      }
      hablas.push([quien, total - desde]);
      propias++;
      // Un lugar vacío entre intervenciones: así ninguna frase pasa de una a la otra.
      total++;
    }
    // `retirado`: la Cámara ya no lo tiene en su lista, pero su PDF sigue publicado (#251).
    sesiones.push({ fecha: d.fecha, tipo: d.tipo, url: d.url, intervenciones: propias, ...(d.retirado && { retirado: d.retirado }) });
  }

  const comunes = new Set([...lugares].filter(([, l]) => l.length > MUY_COMUN).map(([p]) => p));
  const comunEn = new Map();
  for (const p of comunes) for (const x of lugares.get(p)) comunEn.set(x, p);
  // La forma con tildes, si es la más usada.
  const escrita = new Map();
  for (const [forma, n] of formas) {
    const c = claves(forma)[0];
    if (n * 2 > lugares.get(c).length) escrita.set(c, forma);
  }
  const indice = [];
  const primeras = [];
  let largo = Infinity;
  for (const palabra of [...lugares.keys()].sort(comparar)) {
    const suyos = lugares.get(palabra);
    const tras = {};
    for (const x of suyos) {
      const anterior = comunEn.get(x - 1);
      if (anterior) (tras[anterior] ??= []).push(x);
    }
    const entrada = comunes.has(palabra) ? {} : { l: comprimir(suyos) };
    if (Object.keys(tras).length) entrada.t = Object.fromEntries(Object.entries(tras).map(([p, l]) => [p, comprimir(l)]));
    if (escrita.has(palabra)) entrada.f = escrita.get(palabra);
    const pesa = JSON.stringify(entrada).length + palabra.length + 4;
    if (largo + pesa > LARGO_INDICE) {
      indice.push(Object.create(null));
      primeras.push(palabra);
      largo = 0;
    }
    indice.at(-1)[palabra] = entrada;
    largo += pesa;
  }

  guardado[camara] = {
    sesiones,
    diputados,
    palabras: hablas.reduce((s, h) => s + h[1], 0),
    intervenciones: hablas.length,
    sinUnir: [...sinUnir.keys()],
    indice,
    textos,
    /** Lo primero que descarga el navegador: quiénes hablaron, cuándo y en qué archivo está cada cosa. */
    guia: { personas, sesiones, hablas: hablas.flat(), comunes: [...comunes], primeras, inicioTextos },
  };
  return guardado[camara];
}
