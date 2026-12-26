// Presencias y ausencias por diputado que descarga la página de asistencia (#200).
import { asistencia } from "../../../laboratorio/asistencia.js";

export const GET = () => new Response(JSON.stringify(asistencia().paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
