// Videos de las sesiones de las dos cámaras (#197, #236) que descarga la página Debate.
import { videosParaNavegador } from "../../lib/grabaciones.js";

export const GET = () => new Response(JSON.stringify(videosParaNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
