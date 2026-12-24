// Archivos de la API pública (lib/api.js), uno por dirección. La extensión .json es parte de la ruta.
import { archivosDeLaApi } from "../../../lib/api.js";

export function getStaticPaths() {
  return archivosDeLaApi().map((archivo) => ({ params: { ruta: archivo.ruta }, props: { archivo } }));
}

export function GET({ props }) {
  return new Response(props.archivo.contenido(), { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
