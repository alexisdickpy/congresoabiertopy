// Sveltia CMS (#231) usa los campos de .pages.yml: los dos editores deben ofrecer los mismos y no perder nada al guardar.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";

import { configuracionDelEditor } from "../../src/lib/editor.js";

const raiz = join(process.cwd(), "..");
const leerJson = (ruta) => JSON.parse(readFileSync(join(raiz, ruta), "utf-8"));
const { content: secciones } = parse(readFileSync(join(raiz, ".pages.yml"), "utf-8"));
const config = configuracionDelEditor();
const archivos = config.collections.flatMap((c) => c.files);

test("Sveltia edita los mismos archivos y campos que Pages CMS", () => {
  assert.deepEqual(archivos.map((a) => a.file).sort(), secciones.map((s) => s.path).sort());
  const nombres = (campos, ruta) => campos.flatMap((c) => [`${ruta}.${c.name}`, ...nombres(c.fields ?? [], `${ruta}.${c.name}`)]);
  for (const s of secciones) {
    const archivo = archivos.find((a) => a.file === s.path);
    assert.equal(archivo.label, s.label);
    assert.deepEqual(nombres(archivo.fields, "").sort(), nombres(s.fields, "").sort(), s.path);
  }
});

test("cada texto tiene en Sveltia un campo que lo guarda como está", () => {
  const listas = (v) => (Array.isArray(v) ? v : [v]);
  function revisar(campos, valor, ruta) {
    // Sveltia escribe en el orden de los campos: si es el del archivo, un cambio no reordena lo demás.
    const orden = campos.map((c) => c.name);
    const enComun = (lista, otra) => lista.filter((x) => otra.includes(x));
    if (!Array.isArray(valor)) assert.deepEqual(enComun(orden, Object.keys(valor)).length, Object.keys(valor).length, `${ruta}: faltan campos`);
    for (const [clave, v] of Object.entries(valor)) {
      const campo = campos.find((c) => c.name === clave);
      const aqui = `${ruta}.${clave}`;
      if (campo.widget === "hidden") continue;
      assert.equal(campo.widget === "list", Array.isArray(v), aqui);
      const interior = campo.widget === "list" ? (campo.field ?? { widget: "object" }) : campo;
      for (const x of listas(v)) {
        if (x === null) continue;
        assert.equal(interior.widget === "object", typeof x === "object", aqui);
        if (typeof x === "object") revisar(campo.fields, x, aqui);
        // Un texto corto (string) pierde los espacios del comienzo al guardar; uno largo (text), no.
        else if (interior.widget === "string") assert.ok(!/^\s|\s$/.test(x), `${aqui}: perdería un espacio`);
        else if (interior.widget === "text") assert.ok(!/[^\n ] +$/.test(x), `${aqui}: perdería el espacio final`);
      }
    }
  }
  for (const a of archivos) {
    const contenido = leerJson(a.file);
    revisar(a.fields, contenido, a.file);
    const claves = a.fields.map((c) => c.name).filter((n) => n in contenido);
    assert.deepEqual(claves, Object.keys(contenido), `${a.file}: otro orden`);
  }
});

test("una vista previa guarda en su rama y no en la publicada", () => {
  assert.equal(config.backend.branch, "main");
  assert.equal(configuracionDelEditor("issue-1-prueba").backend.branch, "issue-1-prueba");
  assert.deepEqual(config.backend.auth_methods, ["token"]);
});
