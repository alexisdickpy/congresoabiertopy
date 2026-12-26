// Lista de audios que descarga la página para escuchar las sesiones (#196).
import { audios } from "../../../laboratorio/audios.js";

export const GET = () => new Response(JSON.stringify(audios().paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
