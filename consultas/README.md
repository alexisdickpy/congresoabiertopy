# Consultas en lenguaje natural

Interpreta preguntas escritas en español para responderlas con los datos del sitio (#169). **Está en medición: no se usa en el sitio ni se despliega.**

El modelo solo elige el tipo de consulta y, según el modelo, propone el tema. El programa reconoce personas, leyes, partidos y fechas, comprueba lo que propone el modelo y armará la respuesta con los datos, el enlace y la fecha. Así, el modelo no puede inventar una cifra; sí puede entender mal la pregunta, y eso es lo que se mide.

| Archivo | Qué hace |
|---|---|
| [`tipos.js`](tipos.js) | Lista cerrada de tipos de consulta. Cada uno corresponde a una herramienta del [servidor MCP](../mcp/README.md). |
| [`extraer.js`](extraer.js) | Lo que el programa reconoce sin modelo: persona, ley, partido, cámara, fechas, tema. |
| [`interprete.js`](interprete.js) | El pedido a cada modelo, la lectura de su salida y las comprobaciones. |
| [`medicion/`](medicion/) | Preguntas de prueba, calificación y resultados. |

## Medición del 24/12/2026

**Ningún modelo alcanza el mínimo acordado de 9 aciertos de cada 10.** 118 preguntas reservadas, una pasada por modelo ([detalle](medicion/resultados-2026-12-24.md)):

| Modelo | Aciertos | Errores leves | Errores graves | Neuronas por pregunta | Preguntas por día | Tiempo mediano / 95 % |
|---|---|---|---|---|---|---|
| `glm-4.7-flash` | **105 (89 %)** | 7 | 6 | 5,95 | 1.680 | 0,5 s / 5,1 s |
| `clef-2` | 98 (83 %) | 10 | 10 | 22,15 | 451 | 0,1 s / 0,1 s |
| `clef-flash` | 96 (81 %) | 8 | 14 | 3,51 | 2.851 | 0,1 s / 0,4 s |
| `granite-4.0-h-micro` | 90 (76 %) | 15 | 13 | 1,70 | 5.889 | 1,6 s / 10 s |

- **Acierto:** el tipo y todos los datos son los esperados. **Error grave:** mostraría datos que no corresponden. **Error leve:** pide aclarar o dice que no hay datos sin necesidad.
- De los 13 errores de `glm-4.7-flash`, 7 son del programa y 6 del modelo. Los del programa: confunde palabras con apellidos ("cámara" con "Gamarra") y deja palabras de más en el tema. Con el tipo siempre bien elegido, el programa solo llega a 108 de 118.
- "Preguntas por día" es el cálculo de 10.000 neuronas gratuitas entre el consumo medio, según la [lista de precios](https://developers.cloudflare.com/workers-ai/platform/pricing/). La cuota es de toda la cuenta.
- Cloudflare declara que [no guarda las preguntas ni entrena con ellas](https://developers.cloudflare.com/workers-ai/platform/data-usage/).

### Límites de esta medición

- Las preguntas las escribió un asistente de IA, no son de usuarios reales. Las reservadas se registraron antes de programar el intérprete, pero son del mismo autor.
- Con 118 preguntas, el 89 % tiene un margen de unos 6 puntos hacia cada lado.
- Mide la interpretación, no la respuesta final. Las herramientas de búsqueda todavía no filtran leyes ni proyectos por fecha, y algunas preguntas lo piden.
- Falta reducir el procesamiento: reconocer los datos de una pregunta tarda unos 9 ms (mediana en una computadora, no en Cloudflare) y el plan gratuito de Workers da 10 ms. Casi todo es comparar nombres, que se puede preparar de antemano o hacer en el navegador.

## Repetirla

El flujo "Medición de las consultas en lenguaje natural" (a mano desde *Actions*) publica una copia temporal protegida con una clave, hace las preguntas y la borra. Usa el token de Cloudflare que ya tiene el proyecto. Las 118 preguntas con `glm-4.7-flash` gastan unas 700 neuronas.

**Las preguntas reservadas ya se usaron.** Si se corrige el intérprete a partir de sus errores, pasan a ser de ajuste y hay que escribir otras nuevas, antes de corregir, para volver a medir.

## Pruebas

```bash
npm test --prefix consultas
```
