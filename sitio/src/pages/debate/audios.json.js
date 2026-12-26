// Audios de las sesiones de Diputados (#196) que descarga la página Debate.
import { audiosParaNavegador } from "../../lib/grabaciones.js";

export const GET = () => new Response(JSON.stringify(audiosParaNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
