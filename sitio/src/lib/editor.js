// Configuración de Sveltia CMS (#231), el segundo editor de textos. Sale de .pages.yml, la de Pages CMS: los campos se
// definen una sola vez y los dos editores muestran siempre los mismos.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const RAIZ = join(process.cwd(), "..");
const leerTexto = (ruta) => readFileSync(join(RAIZ, ruta), "utf-8");
const leer = (ruta) => JSON.parse(leerTexto(ruta));
const REPOSITORIO = "alexisdickpy/congresoabiertopy";
/** Las secciones de textos y las de datos propios, en dos grupos. */
const GRUPOS = [
  { name: "textos", label: "Textos del sitio", icon: "article", carpeta: "sitio/src/contenido/" },
  { name: "propios", label: "Temas, partidos y test", icon: "category", carpeta: "datos/propios/" },
];

const TIPOS = {
  string: { widget: "string" },
  text: { widget: "text" },
  number: { widget: "number", value_type: "int" },
  boolean: { widget: "boolean" },
  // Sin editor visual: reescribiría el texto y protegería las llaves de las partes automáticas.
  "rich-text": { widget: "text" },
};

/** Los campos en el orden del archivo, que es en el que Sveltia los guarda: así un cambio no reordena lo demás. */
function camposDe(campos, valores) {
  // En una lista, el orden que más se repite: los elementos con menos campos no dicen dónde van los que les faltan.
  const claves = valores.map((v) => Object.keys(v).join());
  const veces = (k) => claves.filter((otra) => otra === k).length;
  const orden = [...new Set(claves.toSorted((a, b) => veces(b) - veces(a)).flatMap((k) => k.split(",")))];
  const lugar = (c) => (orden.includes(c.name) ? orden.indexOf(c.name) : orden.length);
  return campos.toSorted((a, b) => lugar(a) - lugar(b)).map((c) => campo(c, valores.map((v) => v[c.name]).filter((v) => v !== undefined && v !== null).flat()));
}

/** Un campo de Pages CMS como campo de Sveltia, con los valores que tiene hoy. Un tipo sin equivalente detiene la compilación. */
function campo(c, valores) {
  const comun = {
    name: c.name,
    label: c.label ?? c.name,
    // Un texto se puede dejar vacío, igual que en Pages CMS.
    required: false,
    // La ayuda se muestra con formato: sin las barras, "[texto](dirección)" se vería como un enlace.
    ...(c.description && { hint: c.description.replace(/[[\]]/g, "\\$&") }),
    ...(c.readonly && { readonly: true }),
  };
  if (c.type !== "object" && !TIPOS[c.type]) throw new Error(`.pages.yml: el tipo "${c.type}" de ${c.name} no tiene equivalente en Sveltia (lib/editor.js).`);
  if (c.hidden) return { name: comun.name, label: comun.label, widget: "hidden" };
  // Sveltia quita los espacios de los costados de un texto corto; en uno largo respeta los del comienzo, que a veces separan
  // el texto de lo anterior.
  const conEspacio = c.type === "string" && valores.some((v) => /^\s/.test(v));
  const contenido = c.type === "object" ? { fields: camposDe(c.fields, valores) } : TIPOS[conEspacio ? "text" : c.type];
  // Una parte entera no es opcional: si lo fuera, se podría borrar con una casilla.
  if (!c.list) return c.type === "object" ? { ...comun, required: true, widget: "object", collapsed: true, ...contenido } : { ...comun, ...contenido };
  const { min, max, collapsible } = c.list === true ? {} : c.list;
  const fija = min !== undefined && min === max;
  return {
    ...comun,
    widget: "list",
    collapsed: true,
    ...(min !== undefined && { min }),
    ...(max !== undefined && { max }),
    // Una lista de cantidad fija no se agranda ni se achica: el sitio espera esos elementos.
    ...(fija && { allow_add: false, allow_remove: false }),
    ...(collapsible?.summary && { summary: collapsible.summary.replace(/\{(\w+)\}/g, "{{$1}}") }),
    ...(c.type === "object" ? contenido : { field: { name: "valor", label: c.label ?? c.name, ...contenido } }),
  };
}

/** Configuración completa. `rama` es donde se guarda: en una vista previa, la suya, así probar no publica nada. */
export function configuracionDelEditor(rama = "main") {
  const { content } = parse(leerTexto(".pages.yml"));
  const collections = GRUPOS.map(({ carpeta, ...grupo }) => ({
    ...grupo,
    files: content.filter((s) => s.path.startsWith(carpeta)).map((s) => ({ name: s.name, label: s.label, file: s.path, format: "json", fields: camposDe(s.fields, [leer(s.path)]) })),
  }));
  const incluidas = collections.reduce((n, g) => n + g.files.length, 0);
  if (incluidas !== content.length) throw new Error(".pages.yml: hay una sección en una carpeta que Sveltia no incluye (lib/editor.js).");
  return {
    backend: {
      name: "github",
      repo: REPOSITORIO,
      branch: rama,
      // Se entra con una clave personal de GitHub, sin servicio de inicio de sesión (docs/edicion-de-textos.md).
      auth_methods: ["token"],
      commit_messages: { update: "Editar {{path}} desde Sveltia" },
    },
    app_title: "Editor · Congreso Abierto",
    media_folder: "sitio/public",
    editor: { preview: false },
    // Un campo que no está en el texto sigue sin estar: guardar solo cambia lo que se editó.
    output: { unset_optional_fields: true, json: { indent_style: "space", indent_size: 2 } },
    collections,
  };
}
