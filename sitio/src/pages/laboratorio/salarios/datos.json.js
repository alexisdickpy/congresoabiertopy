// Nóminas por legislador que descarga la página de salarios (#52).
import { salarios } from "../../../laboratorio/salarios.js";

export const GET = () => new Response(JSON.stringify(salarios().paraNavegador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
