// Índice de palabras (#198), repartido en archivos chicos: el navegador descarga solo los que necesita.
import { debates } from "../../../../laboratorio/debates.js";

export const getStaticPaths = () => debates().indice.map((_, n) => ({ params: { n: String(n) } }));
export const GET = ({ params }) => new Response(JSON.stringify(debates().indice[Number(params.n)]), { headers: { "Content-Type": "application/json; charset=utf-8" } });
