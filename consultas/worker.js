// Worker de las consultas en lenguaje natural (#169). Responde en congresoabiertopy.com/api/consultas (wrangler.toml).
import { vocabularioListo } from "./extraer.js";
import { atender, conMemoria } from "./servicio.js";
import palabras from "./vocabulario.json";

// Se preparan una sola vez, al iniciar, y sirven para todas las consultas.
const vocabulario = vocabularioListo(palabras);
const pedir = conMemoria((url) => fetch(url, { cf: { cacheEverything: true, cacheTtl: 300 } }));

export default {
  fetch(request, env) {
    return atender(request, env, { vocabulario, pedir });
  },
};
