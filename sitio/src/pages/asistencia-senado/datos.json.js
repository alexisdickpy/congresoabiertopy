// Presencias y ausencias por senador que descarga la página de asistencia (#223).
import { asistencia } from "../../lib/asistencia.js";

export const GET = () => new Response(JSON.stringify(asistencia("senadores").paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
