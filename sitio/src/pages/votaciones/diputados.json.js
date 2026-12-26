// Votaciones que descarga la sección "Más votaciones de Diputados" (#195).
import { masVotaciones } from "../../lib/masVotaciones.js";

export const GET = () => new Response(JSON.stringify(masVotaciones().paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
