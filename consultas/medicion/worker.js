// Copia temporal para medir: pasa un pedido a Workers AI y devuelve la salida y el tiempo. Exige una clave que se
// genera en cada medición, para que nadie más gaste la cuota. No guarda nada.
export const MODELOS = ["@cf/cloudflare/clef-flash", "@cf/cloudflare/clef-2", "@cf/ibm-granite/granite-4.0-h-micro", "@cf/zai-org/glm-4.7-flash"];

export default {
  async fetch(pedido, env) {
    if (pedido.method !== "POST" || !env.CLAVE || pedido.headers.get("authorization") !== `Bearer ${env.CLAVE}`) return new Response("No", { status: 403 });
    const { modelo, entrada } = await pedido.json();
    if (!MODELOS.includes(modelo)) return new Response("Modelo no permitido", { status: 400 });
    const inicio = Date.now();
    try {
      const salida = await env.AI.run(modelo, entrada);
      return Response.json({ salida, ms: Date.now() - inicio });
    } catch (e) {
      return Response.json({ error: String(e?.message ?? e).slice(0, 300), ms: Date.now() - inicio });
    }
  },
};
