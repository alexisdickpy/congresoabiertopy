// Lo primero que descarga el buscador de debates (#198): quiénes hablaron, cuándo y en qué archivo está cada cosa.
import { debates } from "../../../laboratorio/debates.js";

export const GET = () => new Response(JSON.stringify(debates().guia), { headers: { "Content-Type": "application/json; charset=utf-8" } });
