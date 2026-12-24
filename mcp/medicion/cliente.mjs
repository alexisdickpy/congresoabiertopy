// Conexión real con el cliente oficial de MCP. Se ejecuta en la medición, con @modelcontextprotocol/sdk instalado aparte.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const cliente = new Client({ name: "prueba-congreso-abierto", version: "1.0.0" });
await cliente.connect(new StreamableHTTPClientTransport(new URL(process.argv[2])));
const { tools } = await cliente.listTools();
console.log("Conectado:", cliente.getServerVersion().name, "·", tools.map((t) => t.name).join(", "));
const r = await cliente.callTool({ name: "buscar_leyes", arguments: { texto: "emergencia nacional", limite: 1 } });
console.log(r.content[0].text.slice(0, 600));
await cliente.close();
if (r.isError || tools.length < 5) process.exit(1);
