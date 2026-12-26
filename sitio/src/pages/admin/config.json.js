// Configuración de Sveltia CMS (lib/editor.js). Cloudflare Pages da el nombre de la rama que compila.
import { configuracionDelEditor } from "../../lib/editor.js";

export const GET = () => new Response(JSON.stringify(configuracionDelEditor(process.env.CF_PAGES_BRANCH || "main")), { headers: { "Content-Type": "application/json; charset=utf-8" } });
