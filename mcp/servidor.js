// Servidor MCP público, de solo lectura y sin estado (#206), sobre HTTP.
// Atiende la versión 2026-07-28 del protocolo, en la que cada pedido trae todo lo necesario, y también las
// anteriores, que empiezan con `initialize` y siguen en uso. No emite sesiones ni guarda nada.
import { ErrorDeConsulta } from "./datos.js";
import { HERRAMIENTAS, validar } from "./herramientas.js";

export const VERSION_ACTUAL = "2026-07-28";
export const VERSIONES_ANTERIORES = ["2025-11-25", "2025-06-18", "2025-03-26"];
const VERSIONES = [VERSION_ACTUAL, ...VERSIONES_ANTERIORES];
const MAXIMO_PEDIDO = 32 * 1024;
const PAGINA = "/datos/mcp/"; // sitio/src/lib/rutas.js, documentacionMcp
const META = "io.modelcontextprotocol/";

const SERVIDOR = { name: "congreso-abierto", title: "Congreso Abierto", version: "1.0.0", websiteUrl: "https://congresoabiertopy.com" };
export const INSTRUCCIONES = [
  "Datos del Congreso Nacional de Paraguay, período 2023-2028: legisladores, leyes, proyectos de ley y votaciones nominales.",
  "Los publica Congreso Abierto, un proyecto independiente sin vínculo con el Congreso ni aval de su parte.",
  "Para responder: buscar primero, usar el identificador que devuelve la búsqueda y dar el enlace a la ficha.",
  'Citar siempre "Origen de los datos: Datos Abiertos Poder Legislativo" (o la cita que traiga la respuesta) con la fecha de actualización.',
  "Los campos oficiales van como los publica el Congreso, aunque tengan errores. Lo que está en _propio lo agrega Congreso Abierto y no es oficial.",
  "AUSENTE es una ausencia en una votación nominal: no indica si la persona estuvo en la sesión.",
  "El partido y la bancada son los actuales, sin historial. No sumar cifras de Senadores y Diputados.",
  "No atribuir intenciones ni completar con suposiciones lo que los datos no dicen.",
].join("\n");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Last-Event-ID, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
  "Access-Control-Max-Age": "86400",
};

const json = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const vacia = (status, extra = {}) => new Response(null, { status, headers: { ...CORS, ...extra } });
const fallo = (id, code, message, status, data) => json({ jsonrpc: "2.0", ...(id === undefined ? {} : { id }), error: { code, message, ...(data ? { data } : {}) } }, status);

/** Las cabeceras con acentos llegan como =?base64?…?=. */
function decodificar(valor) {
  const m = /^=\?base64\?(.*)\?=$/.exec(valor ?? "");
  if (!m) return valor;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

const HERRAMIENTAS_PUBLICAS = HERRAMIENTAS.map(({ ejecutar, ...h }) => ({
  ...h,
  annotations: { title: h.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}));

async function llamar(ctx, params) {
  const herramienta = HERRAMIENTAS.find((h) => h.name === params?.name);
  if (!herramienta) return null;
  try {
    const r = await herramienta.ejecutar(ctx, validar(herramienta.inputSchema, params.arguments));
    return { content: [{ type: "text", text: typeof r === "string" ? r : JSON.stringify(r) }], isError: false };
  } catch (e) {
    // Un dato mal pedido vuelve como texto, para que el asistente pueda corregirlo.
    const mensaje = e instanceof ErrorDeConsulta ? e.message : "No se pudo completar la consulta.";
    return { content: [{ type: "text", text: mensaje }], isError: true };
  }
}

/** Comprobaciones de la versión 2026-07-28. Devuelve la respuesta de error, o null si está bien. */
function revisarActual(request, { id, method, params }) {
  const meta = params?._meta;
  const version = meta?.[`${META}protocolVersion`];
  const cabecera = request.headers.get("MCP-Protocol-Version");
  if (typeof version !== "string") return fallo(id, -32602, `Missing _meta ${META}protocolVersion`, 400);
  if (cabecera !== version) return fallo(id, -32020, "Header mismatch: MCP-Protocol-Version does not match _meta", 400);
  if (version !== VERSION_ACTUAL) return fallo(id, -32022, "Unsupported protocol version", 400, { supported: VERSIONES, requested: version });
  const capacidades = meta[`${META}clientCapabilities`];
  if (!capacidades || typeof capacidades !== "object") return fallo(id, -32602, `Missing _meta ${META}clientCapabilities`, 400);
  if (request.headers.get("Mcp-Method") !== method) return fallo(id, -32020, "Header mismatch: Mcp-Method does not match body", 400);
  if (method === "tools/call" && decodificar(request.headers.get("Mcp-Name")) !== params?.name) return fallo(id, -32020, "Header mismatch: Mcp-Name does not match body", 400);
  return null;
}

/** Atiende un pedido HTTP. `ctx.pedir` lee una dirección y `ctx.sitio` es la dirección del sitio. */
export async function atender(request, ctx) {
  if (request.method === "OPTIONS") return vacia(204);
  if (request.method !== "POST") {
    // Quien abre la dirección en el navegador va a la página que explica cómo conectarla.
    if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) return vacia(302, { Location: ctx.sitio + PAGINA });
    return vacia(405, { Allow: "POST, OPTIONS" });
  }
  // Se acepta cualquier origen: es público, de solo lectura y sin sesión, así que no hay nada que proteger de otra página.
  if (Number(request.headers.get("Content-Length")) > MAXIMO_PEDIDO) return fallo(undefined, -32600, "Request too large", 413);
  const cuerpo = await request.text();
  if (cuerpo.length > MAXIMO_PEDIDO) return fallo(undefined, -32600, "Request too large", 413);
  let pedido;
  try {
    pedido = JSON.parse(cuerpo);
  } catch {
    return fallo(undefined, -32700, "Parse error", 400);
  }
  if (!pedido || typeof pedido !== "object" || Array.isArray(pedido) || pedido.jsonrpc !== "2.0") return fallo(undefined, -32600, "Invalid Request", 400);
  const { id, method, params } = pedido;
  if (id === undefined || id === null) return typeof method === "string" ? vacia(202) : fallo(undefined, -32600, "Invalid Request", 400);
  if (typeof method !== "string" || !["string", "number"].includes(typeof id)) return fallo(undefined, -32600, "Invalid Request", 400);

  const version = request.headers.get("MCP-Protocol-Version");
  const actual = method !== "initialize" && (version === VERSION_ACTUAL || method === "server/discover" || params?._meta?.[`${META}protocolVersion`] !== undefined);
  if (actual) {
    const error = revisarActual(request, pedido);
    if (error) return error;
  } else if (method !== "initialize" && version && !VERSIONES_ANTERIORES.includes(version)) {
    return fallo(id, -32022, "Unsupported protocol version", 400, { supported: VERSIONES, requested: version });
  }

  const bien = (resultado, guardable = false) =>
    json({
      jsonrpc: "2.0",
      id,
      result: actual
        ? { resultType: "complete", ...resultado, ...(guardable ? { ttlMs: 3600000, cacheScope: "public" } : {}), _meta: { [`${META}serverInfo`]: SERVIDOR } }
        : resultado,
    });

  if (method === "tools/list") return bien({ tools: HERRAMIENTAS_PUBLICAS }, true);
  if (method === "tools/call") {
    const r = await llamar(ctx, params);
    return r ? bien(r) : fallo(id, -32602, `Unknown tool: ${String(params?.name).slice(0, 100)}`, actual ? 400 : 200);
  }
  if (actual && method === "server/discover") return bien({ supportedVersions: VERSIONES, capabilities: { tools: {} }, instructions: INSTRUCCIONES }, true);
  if (!actual && method === "initialize") {
    const pedida = params?.protocolVersion;
    return bien({ protocolVersion: VERSIONES_ANTERIORES.includes(pedida) ? pedida : VERSIONES_ANTERIORES[0], capabilities: { tools: {} }, serverInfo: SERVIDOR, instructions: INSTRUCCIONES });
  }
  if (!actual && method === "ping") return bien({});
  return fallo(id, -32601, "Method not found", actual ? 404 : 200);
}
