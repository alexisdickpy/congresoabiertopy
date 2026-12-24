// Texto de los debates (#198), repartido en archivos chicos: el navegador descarga solo los que necesita.
import { debates } from "../../../../laboratorio/debates.js";

export const getStaticPaths = () => debates().textos.map((_, n) => ({ params: { n: String(n) } }));
export const GET = ({ params }) => new Response(JSON.stringify(debates().textos[Number(params.n)]), { headers: { "Content-Type": "application/json; charset=utf-8" } });
