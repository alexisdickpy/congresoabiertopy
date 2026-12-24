import assert from "node:assert/strict";
import test from "node:test";

import { atender, VERSION_ACTUAL } from "../servidor.js";
import { contexto, enviar, enviarActual } from "./apoyo.js";

const P = "io.modelcontextprotocol/";

test("versión actual: descubre, lista y llama sin sesión", async () => {
  const d = await (await enviarActual("server/discover")).json();
  assert.ok(d.result.supportedVersions.includes(VERSION_ACTUAL));
  assert.equal(d.result.resultType, "complete");
  assert.match(d.result.instructions, /AUSENTE/);
  const r = await enviarActual("tools/list");
  assert.equal(r.headers.get("Mcp-Session-Id"), null);
  const l = (await r.json()).result;
  assert.equal(l.cacheScope, "public");
  assert.ok(l.ttlMs > 0 && l.tools.length > 0);
  for (const h of l.tools) {
    assert.match(h.name, /^[a-z_]+$/);
    assert.equal(h.inputSchema.type, "object");
    assert.equal(h.annotations.readOnlyHint, true);
    assert.ok(h.description && !("ejecutar" in h));
  }
  const c = await (await enviarActual("tools/call", { name: "estadisticas", arguments: {} })).json();
  assert.equal(c.result.isError, false);
  assert.equal(c.result.resultType, "complete");
});

test("versión actual: rechaza lo que no coincide", async () => {
  const casos = [
    [await enviarActual("tools/list", {}, { "Mcp-Method": "otro" }), 400, -32020],
    [await enviarActual("tools/call", { name: "estadisticas" }, { "Mcp-Name": "otra" }), 400, -32020],
    [await enviarActual("tools/list", {}, { "MCP-Protocol-Version": "2025-11-25" }), 400, -32020],
    [await enviarActual("tools/call", { name: "nada" }), 400, -32602],
    [await enviarActual("ping"), 404, -32601],
    [await enviar({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { "MCP-Protocol-Version": VERSION_ACTUAL }), 400, -32602],
    [await enviar({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { [`${P}protocolVersion`]: "2099-01-01", [`${P}clientCapabilities`]: {} } } }, { "MCP-Protocol-Version": "2099-01-01", "Mcp-Method": "tools/list" }), 400, -32022],
    [await enviar({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { "MCP-Protocol-Version": "1900-01-01" }), 400, -32022],
  ];
  for (const [r, estado, codigo] of casos) {
    assert.equal(r.status, estado);
    assert.equal((await r.json()).error.code, codigo);
  }
  const b64 = `=?base64?${Buffer.from("estadisticas").toString("base64")}?=`;
  assert.equal((await enviarActual("tools/call", { name: "estadisticas" }, { "Mcp-Name": b64 })).status, 200);
});

test("versiones anteriores: initialize, aviso, ping, lista y llamada", async () => {
  const pedir = async (method, params, v) => (await enviar({ jsonrpc: "2.0", id: "a", method, params }, v ? { "MCP-Protocol-Version": v } : {})).json();
  assert.equal((await pedir("initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion, "2025-06-18");
  const i = (await pedir("initialize", { protocolVersion: "2030-01-01" })).result;
  assert.equal(i.protocolVersion, "2025-11-25");
  assert.deepEqual(i.capabilities, { tools: {} });
  const aviso = await enviar({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(aviso.status, 202);
  assert.equal(await aviso.text(), "");
  assert.deepEqual((await pedir("ping")).result, {});
  const l = (await pedir("tools/list", {}, "2025-06-18")).result;
  assert.ok(l.tools.length && !("resultType" in l));
  assert.equal((await pedir("tools/call", { name: "nada" })).error.code, -32602);
  assert.equal((await pedir("resources/list")).error.code, -32601);
});

test("HTTP: métodos, navegador, CORS y pedidos inválidos", async () => {
  const ir = (method, headers = {}) => atender(new Request("https://congresoabiertopy.com/mcp", { method, headers }), contexto());
  assert.equal((await ir("GET", { Accept: "text/event-stream" })).status, 405);
  assert.equal((await ir("DELETE")).status, 405);
  const nav = await ir("GET", { Accept: "text/html,*/*" });
  assert.equal(nav.status, 302);
  assert.equal(nav.headers.get("Location"), "https://congresoabiertopy.com/datos/mcp/");
  const o = await ir("OPTIONS");
  assert.equal(o.status, 204);
  assert.equal(o.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(o.headers.get("Access-Control-Allow-Headers"), /Mcp-Method/);
  assert.equal((await enviar("{mal")).status, 400);
  assert.equal((await enviar([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status, 400);
  assert.equal((await enviar("null")).status, 400);
  assert.equal((await enviar({ jsonrpc: "2.0", id: {}, method: "ping" })).status, 400);
  assert.equal((await enviar("x".repeat(40000))).status, 413);
});
