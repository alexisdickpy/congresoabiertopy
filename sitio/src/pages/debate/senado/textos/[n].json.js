// Texto de los debates del Senado (#204), repartido en archivos chicos: el navegador descarga solo los que necesita.
import { debates } from "../../../../lib/debates.js";

export const getStaticPaths = () => debates("senadores").textos.map((_, n) => ({ params: { n: String(n) } }));
export const GET = ({ params }) => new Response(JSON.stringify(debates("senadores").textos[Number(params.n)]), { headers: { "Content-Type": "application/json; charset=utf-8" } });
