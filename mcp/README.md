# Servidor MCP

Permite que un asistente de IA consulte los datos de Congreso Abierto (#206). Es público, de solo lectura, sin clave y sin costo. Responde en `https://congresoabiertopy.com/mcp`. Cómo conectarlo, para el público: [`/datos/mcp/`](https://congresoabiertopy.com/datos/mcp/).

**No tiene datos propios ni guarda nada**: lee los archivos de la [API pública](../docs/api.md) en cada consulta, así que se actualiza con ellos. Corre en Cloudflare Workers, sin sesiones, sin registros y sin dependencias.

| Archivo | Qué hace |
|---|---|
| [`servidor.js`](servidor.js) | El protocolo: qué versión habla cada asistente, errores e instrucciones de uso de los datos. |
| [`herramientas.js`](herramientas.js) | Las consultas disponibles y cómo se arma cada respuesta. |
| [`datos.js`](datos.js) | Lectura y búsqueda en los archivos de la API. |
| [`worker.js`](worker.js) | Conecta lo anterior con Cloudflare. |
| [`medicion/`](medicion/) | Mide el procesamiento de las consultas más pesadas. |

## Herramientas

| Nombre | Para qué |
|---|---|
| `buscar_legisladores`, `buscar_leyes`, `buscar_proyectos` | Buscar por palabras o número. Sin texto, dan el listado: las leyes y los proyectos, del más reciente al más antiguo. Devuelven el identificador que piden las demás. |
| `ver_ficha` | Un legislador, una ley, un proyecto o un partido. |
| `ver_votacion` | Una votación nominal, con el voto de cada legislador. |
| `votos_de_legislador` | Los votos de una persona, con filtros por sentido, título, ley y fechas. |
| `estadisticas` | Las cifras principales. |
| `ver_conjuntos`, `leer_datos` | Leer cualquier archivo de la API. |

Toda respuesta lleva `enlace` (la página del sitio o, si no tiene, la ficha oficial del Congreso), `fuente` (cita, fecha de actualización y licencia) y `avisos`. Los campos oficiales van con su nombre y su valor; lo que agrega el proyecto, dentro de `_propio`, igual que en la API. Fuera de eso, el servidor solo suma los datos de la consulta: `total`, `desde`, `enlace` y `listasRecortadas`, que dice qué listas largas se muestran por partes.

**Un conjunto nuevo de la API** aparece solo en `ver_conjuntos` y se lee con `leer_datos`, sin tocar este servidor. Una herramienta propia para ese conjunto es una entrada más en `HERRAMIENTAS`.

## Protocolo

Atiende la versión 2026-07-28 de [MCP](https://modelcontextprotocol.io/specification/latest), en la que cada pedido es independiente, y las que empiezan con `initialize` (2025-11-25, 2025-06-18 y 2025-03-26), sin emitir sesiones. Acepta pedidos desde cualquier origen: es público y no hay sesión ni dato privado que otra página pueda aprovechar.

## Límites del plan gratuito

- **10 ms de procesamiento por consulta.** Por eso, en los archivos grandes se busca en el texto y se interpreta solo lo que se va a mostrar. La espera de red no cuenta.
- **100.000 consultas por día**, compartidas con el [bot](../bot/) y el [formulario de contacto](../contacto/). Si se agotan, los tres servicios dejan de responder hasta la medianoche UTC. El sitio y la API no se afectan.
- Cada respuesta tiene hasta 60.000 caracteres, para no llenar la conversación.

### Medición

El flujo "Medición del servidor MCP" (`.github/workflows/mcp-medicion.yml`, a mano desde *Actions*) publica una copia temporal en Cloudflare, le hace las consultas más pesadas de cada herramienta, prueba la conexión con el cliente oficial de MCP y borra la copia. Conviene repetirlo al cambiar `datos.js` o `herramientas.js`, o si la API crece mucho.

Resultado del 24/12/2026, 128 consultas, todas con respuesta correcta y ninguna cortada por Cloudflare. Se registró el procesamiento de 88, con 5 o 6 mediciones por consulta:

| Consulta | Mediana (ms) | Máxima (ms) |
|---|---|---|
| `buscar_proyectos`, palabras muy comunes | 6 | 10 |
| `buscar_proyectos`, sin ningún registro con todas las palabras | 6 | 6 |
| `votos_de_legislador`, con filtro por texto | 5 | 9 |
| `ver_ficha`, la ley con la ficha más larga | 4 | 13 |
| `leer_datos`, el final de la lista de proyectos | 4 | 8 |
| Las demás | 3 o menos | 5 |

La de 13 ms fue una sola vez: Cloudflare tolera que una consulta pase del límite de vez en cuando, no de forma seguida.

## Despliegue

Se despliega solo al cambiar `mcp/` en `main` (`.github/workflows/mcp.yml`), con el mismo token de Cloudflare que el bot y el formulario de contacto. No necesita secretos nuevos.

## Pruebas

```bash
npm test --prefix mcp
```

`sitio/pruebas/unidad/mcp.test.js` comprueba además el servidor contra los archivos reales de la API y que sus enlaces coincidan con las direcciones del sitio.
