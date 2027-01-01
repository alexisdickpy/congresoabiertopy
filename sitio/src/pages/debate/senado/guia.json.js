// Lo primero que descarga el buscador de debates del Senado (#204): quiénes hablaron, cuándo y en qué archivo está cada cosa.
import { debates } from "../../../lib/debates.js";

export const GET = () => new Response(JSON.stringify(debates("senadores").guia), { headers: { "Content-Type": "application/json; charset=utf-8" } });
