// Worker del servidor MCP (#206). Responde en congresoabiertopy.com/mcp (wrangler.toml).
import { atender } from "./servidor.js";

export default {
  fetch(request, env) {
    return atender(request, { sitio: env.SITIO, pedir: (url) => fetch(url, { cf: { cacheEverything: true, cacheTtl: 300 } }) });
  },
};
