// Conteos que descarga el buscador de palabras (#204).
import { palabras } from "../../../laboratorio/palabras.js";

export const GET = () => new Response(JSON.stringify(palabras("senadores").paraBuscador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
