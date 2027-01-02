// Conteos que descarga el buscador de palabras (#194).
import { palabras } from "../../../laboratorio/palabras.js";

export const GET = () => new Response(JSON.stringify(palabras().paraBuscador()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
