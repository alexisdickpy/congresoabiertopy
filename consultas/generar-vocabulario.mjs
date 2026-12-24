// Escribe vocabulario.json: las palabras de los títulos de leyes y proyectos, para corregir la escritura del tema.
// Con la dirección del sitio publicado: node generar-vocabulario.mjs. Alcanza con repetirlo cada tanto.
import fs from "node:fs";
const palabras = new Set();
for (const c of ["leyes", "proyectos"]) {
  const { datos } = await (await fetch(`https://congresoabiertopy.com/api/v1/busqueda/${c}.json`)).json();
  for (const e of datos._propio.entradas) for (const p of e.palabras.split(" ")) if (p.length > 3 && !/\d/.test(p)) palabras.add(p);
}
fs.writeFileSync(new URL("./vocabulario.json", import.meta.url), `${JSON.stringify([...palabras].sort())}\n`);
console.log(`${palabras.size} palabras`);
