// Worker de las consultas en lenguaje natural (#169). Responde en congresoabiertopy.com/api/consultas (wrangler.toml).
import { atender } from "./servicio.js";
import vocabulario from "./vocabulario.json";

export default {
  fetch(request, env) {
    return atender(request, env, { vocabulario, pedir: (url) => fetch(url, { cf: { cacheEverything: true, cacheTtl: 300 } }) });
  },
};
