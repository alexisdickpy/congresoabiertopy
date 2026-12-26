// Copia Sveltia CMS (#231) de node_modules a public/admin/sveltia/, para servirlo desde el propio sitio. Sin los mapas de
// depuración. La copia no se sube al repositorio: se regenera en cada compilación.
import { cpSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const origen = resolve(raiz, "node_modules", "@sveltia", "cms", "dist");
const destino = resolve(raiz, "public", "admin", "sveltia");

rmSync(destino, { recursive: true, force: true });
cpSync(origen, destino, { recursive: true, filter: (ruta) => !/\.(map|mjs)$/.test(ruta) });
console.log(`Editor copiado: ${destino}`);
