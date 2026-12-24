// Votaciones que descarga el explorador (#195).
import { votacionesLaboratorio } from "../../../laboratorio/votaciones.js";

export const GET = () => new Response(JSON.stringify(votacionesLaboratorio().paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
