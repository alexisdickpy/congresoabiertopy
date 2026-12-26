// Los textos editables y la configuración de Pages CMS (.pages.yml) deben coincidir: el editor borra al
// guardar los campos que no figuran en la configuración.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parse, parseDocument } from "yaml";

import { fill } from "../../src/lib/rellenar.js";
import { textos } from "../textos.js";

const raiz = join(process.cwd(), "..");
const config = readFileSync(join(raiz, ".pages.yml"), "utf-8").replace(/\r/g, "");

/** La configuración leída como la lee el editor: un error de formato detiene las pruebas (#230). */
const { content: secciones } = parse(config);
const leerJson = (ruta) => JSON.parse(readFileSync(join(raiz, ruta), "utf-8"));

/**
 * Diferencias entre un texto y sus campos: lo que el editor borraría al guardar o no podría mostrar. Un campo puede no
 * estar en el texto: el editor quita los que se dejan vacíos, y siguen en la configuración para poder completarlos.
 */
function diferencias(campos, valor, ruta) {
  const porNombre = new Map(campos.map((c) => [c.name, c]));
  const problemas = porNombre.size === campos.length ? [] : [`${ruta}: hay campos repetidos`];
  for (const [clave, v] of Object.entries(valor)) {
    const campo = porNombre.get(clave);
    const aqui = `${ruta}.${clave}`;
    if (!campo) problemas.push(`${aqui}: falta en .pages.yml`);
    else if (Boolean(campo.list) !== Array.isArray(v)) problemas.push(`${aqui}: uno es una lista y el otro no`);
    else {
      for (const e of [v].flat()) {
        const esObjeto = e !== null && typeof e === "object";
        if (esObjeto !== (campo.type === "object")) problemas.push(`${aqui}: no es de tipo ${campo.type}`);
        else if (esObjeto) problemas.push(...diferencias(campo.fields, e, aqui));
      }
    }
  }
  return problemas;
}

test(".pages.yml es un YAML válido, con un nombre distinto para cada sección (#230)", () => {
  assert.deepEqual(parseDocument(config).errors, []);
  assert.equal(new Set(secciones.map((s) => s.name)).size, secciones.length, "Dos secciones tienen el mismo nombre");
});

test("cada texto editable figura en .pages.yml, en su lugar y con su tipo", () => {
  const rutas = [...Object.keys(textos).map((n) => `sitio/src/contenido/${n}.json`), ...["temas", "partidos", "test-afinidad"].map((n) => `datos/propios/${n}.json`)];
  assert.deepEqual(secciones.map((s) => s.path).sort(), rutas.sort());
  assert.deepEqual(secciones.flatMap((s) => diferencias(s.fields, leerJson(s.path), s.path)), []);
});

// Pages CMS no deja guardar un archivo si una lista con cantidad fija (min/max) tiene otra cantidad: al
// agregar o quitar una sección hay que actualizar .pages.yml (#135).
test("las listas con cantidad fija en .pages.yml tienen esa cantidad de elementos", () => {
  const archivos = [
    ...Object.entries(textos).map(([nombre, contenido]) => [`sitio/src/contenido/${nombre}.json`, contenido]),
    ...["temas", "partidos", "test-afinidad"].map((n) => [`datos/propios/${n}.json`, JSON.parse(readFileSync(join(raiz, `datos/propios/${n}.json`), "utf-8"))]),
  ];
  const listas = (valor, nombre) =>
    !valor || typeof valor !== "object"
      ? []
      : Object.entries(valor).flatMap(([k, v]) => [...(k === nombre && Array.isArray(v) ? [v] : []), ...listas(v, nombre)]);
  let revisadas = 0;
  for (const [ruta, contenido] of archivos) {
    const inicio = config.indexOf(`path: ${ruta}\n`);
    const fin = config.indexOf("\n  - name: ", inicio);
    const seccion = config.slice(inicio, fin === -1 ? undefined : fin);
    for (const m of seccion.matchAll(/- name: (\w+)\n(?:[^\n]*\n){0,4}?\s+list:\n\s+min: (\d+)\n\s+max: (\d+)/g)) {
      const [, nombre, min, max] = m;
      const encontradas = listas(contenido, nombre);
      assert.ok(encontradas.length > 0, `No se encontró la lista ${nombre} de ${ruta}`);
      for (const l of encontradas) assert.ok(l.length >= Number(min) && l.length <= Number(max), `${ruta}: ${nombre} tiene ${l.length} elementos y .pages.yml permite ${min} a ${max}`);
      revisadas++;
    }
  }
  assert.ok(revisadas >= 4, `Solo se revisaron ${revisadas} listas`);
});

test("los datos del Congreso no se editan desde Pages CMS", () => {
  assert.ok(!config.includes("path: datos/fuente"), "datos/fuente no debe estar en .pages.yml");
});

test("una parte automática desconocida detiene la compilación", () => {
  assert.equal(fill("Ley {numero}", { numero: 7 }), "Ley 7");
  assert.throws(() => fill("Ley {numeroo}", { numero: 7 }), /numeroo/);
  assert.throws(() => fill(undefined), /Falta un texto/);
});

test("la cita de la fuente nombra los Datos Abiertos del Poder Legislativo", () => {
  assert.ok(textos.general.sitio.cita.includes("Datos Abiertos Poder Legislativo"));
});
