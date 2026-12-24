// API de mentira, con la forma de la real, y un cliente mínimo para las pruebas.
import { atender, VERSION_ACTUAL } from "../servidor.js";

const meta = (conjunto, web, avisos = []) => ({
  api: "v1", conjunto, periodos: ["2023-2028"], actualizado: "2026-12-24T14:57:26Z",
  cita: "Origen de los datos: Datos Abiertos Poder Legislativo", licencia: { nombre: "CC BY 4.0", url: "x" },
  publicadoPor: "Congreso Abierto, proyecto independiente sin aval del Congreso Nacional", avisos, web,
});
const SITIO = "https://congresoabiertopy.com";
const voto = (n, fecha, sentido, titulo, leyes = [], esProyectoDeLey = true) => ({ idVotacion: n, fechaTramite: fecha, expedienteCamara: `S-${n}`, sentidoVotacion: sentido, _propio: { tituloCorto: titulo, esProyectoDeLey, leyes } });
const ley = (n, titulo) => ({ numeroLey: n, _propio: { numeroLey: n, tituloCorto: titulo, idProyectos: [{ a: 1 }], api: `/api/v1/leyes/${n}.json` } });

export const ARCHIVOS = {
  "index.json": { meta: meta("indice", `${SITIO}/datos/api/`), datos: { conjuntos: [{ id: "leyes" }, { id: "nuevo" }] } },
  "nuevo.json": { meta: meta("nuevo", `${SITIO}/nuevo/`), datos: Array.from({ length: 30 }, (_, n) => ({ n, raro: 'a"}],{\\' })) },
  "busqueda/leyes.json": { meta: meta("busqueda", null), datos: { _propio: { entradas: [{ id: "7200", palabras: "7200 que establece emergencia nacional" }, { id: "7100", palabras: "7100 que crea impuesto al tabaco nanduti" }] } } },
  "leyes.json": { meta: meta("leyes", `${SITIO}/leyes/`), datos: [ley("7200", "QUE ESTABLECE “EMERGENCIA” }},{ NACIONAL"), ley("7100", "QUE CREA IMPUESTO")] },
  "busqueda/proyectos.json": { meta: meta("busqueda", null), datos: { _propio: { entradas: [{ id: 5, palabras: "s 1 tabaco" }, { id: 6, palabras: "s 2 tabaco" }] } } },
  "proyectos.json": { meta: meta("proyectos", `${SITIO}/proyectos/`), datos: [{ idProyecto: 5, _propio: { ley: "7100", api: "/api/v1/proyectos/5.json" } }, { idProyecto: 6, _propio: { ley: null, api: "/api/v1/proyectos/6.json" } }] },
  "proyectos/6.json": { meta: meta("proyectos", null), datos: { idProyecto: 6, appURL: "https://silpy.congreso.gov.py/expediente/6" } },
  "legisladores.json": { meta: meta("legisladores", `${SITIO}/legisladores/`), datos: [{ apellidos: "Pérez", _propio: { slug: "ana-perez", api: "/api/v1/legisladores/ana-perez.json" } }] },
  "legisladores/ana-perez.json": { meta: meta("legisladores", `${SITIO}/legisladores/ana-perez/`), datos: { comisiones: Array.from({ length: 40 }, (_, n) => ({ n })) } },
  "legisladores/ana-perez/votos.json": {
    meta: meta("legisladores", `${SITIO}/legisladores/ana-perez/`),
    datos: { periodos: [{ votos: [voto(3, "27/10/2026", "SI", "EMERGENCIA NACIONAL", ["7200"]), voto(2, "01/02/2025", "AUSENTE", "PEDIDO DE INFORME", [], false), voto(1, "10/09/2023", "NO", "IMPUESTO")] }] },
  },
  "votaciones/9.json": { meta: meta("votaciones", null), datos: { idVotacion: 9, appURL: "https://silpy.congreso.gov.py/votacion/9", votos: Array.from({ length: 80 }, (_, n) => ({ n, sentidoVotacion: "SI" })) } },
  "estadisticas.json": { meta: meta("estadisticas", `${SITIO}/estadisticas/`), datos: { _propio: {} } },
};

export const contexto = (archivos = ARCHIVOS) => ({
  sitio: SITIO,
  pedir: async (url) => {
    const a = archivos[url.replace(`${SITIO}/api/v1/`, "")];
    return a ? new Response(JSON.stringify(a)) : new Response("no", { status: 404 });
  },
});

export const enviar = (cuerpo, cabeceras = {}, ctx = contexto()) =>
  atender(new Request(`${SITIO}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", ...cabeceras }, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }), ctx);

/** Pedido con la forma de la versión 2026-07-28. */
export const enviarActual = (method, params = {}, cabeceras = {}, ctx) =>
  enviar(
    { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": VERSION_ACTUAL, "io.modelcontextprotocol/clientCapabilities": {} } } },
    { "MCP-Protocol-Version": VERSION_ACTUAL, "Mcp-Method": method, ...(params.name ? { "Mcp-Name": params.name } : {}), ...cabeceras },
    ctx,
  );

/** Llama a una herramienta y devuelve su respuesta ya interpretada (o el texto del error). */
export async function usar(name, args, ctx) {
  const { result } = await (await enviar({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, {}, ctx)).json();
  return result.isError ? { error: result.content[0].text } : JSON.parse(result.content[0].text);
}
