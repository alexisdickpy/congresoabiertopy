# Consultas en lenguaje natural

Interpreta preguntas escritas en español para responderlas con los datos del sitio (#169). **Está en medición: no se usa en el sitio ni se despliega.**

El modelo solo elige el tipo de consulta y, según el modelo, propone el tema. El programa reconoce personas, leyes, partidos y fechas, comprueba lo que propone el modelo y armará la respuesta con los datos, el enlace y la fecha. Así, el modelo no puede inventar una cifra; sí puede entender mal la pregunta, y eso es lo que se mide.

| Archivo | Qué hace |
|---|---|
| [`tipos.js`](tipos.js) | Lista cerrada de tipos de consulta. Cada uno corresponde a una herramienta del [servidor MCP](../mcp/README.md). |
| [`extraer.js`](extraer.js) | Lo que el programa reconoce sin modelo: persona, ley, partido, cámara, fechas, tema. |
| [`interprete.js`](interprete.js) | El pedido a cada modelo, la lectura de su salida y las comprobaciones. |
| [`medicion/`](medicion/) | Preguntas de prueba, calificación y resultados. |

## Resultado

**`glm-4.7-flash` acertó 116 de 122 preguntas reservadas (95 %) y supera el mínimo acordado de 9 de cada 10.** Medición del 24/12/2026, en una sola pasada ([detalle](medicion/resultados-2.md)).

| | |
|---|---|
| Errores graves (mostraría datos que no corresponden) | 4 |
| Errores leves (pide aclarar o dice que no hay datos sin necesidad) | 2 |
| Neuronas por pregunta | 7,63 |
| Preguntas por día sin gasto | 1.310: 10.000 neuronas gratuitas entre el consumo medio, según la [lista de precios](https://developers.cloudflare.com/workers-ai/platform/pricing/). La cuota es de toda la cuenta |
| Tiempo del modelo | 0,5 s la mitad de las veces; 95 % en menos de 3,4 s |
| Procesamiento del programa | 0,2 ms de mediana en una computadora, no medido en Cloudflare. El plan gratuito de Workers da 10 ms |

Un acierto exige que coincidan el tipo de consulta y todos los datos. Cloudflare declara que [no guarda las preguntas ni entrena con ellas](https://developers.cloudflare.com/workers-ai/platform/data-usage/).

### Cómo se llegó

1. **Primera medición**, 118 preguntas reservadas ([detalle](medicion/resultados-1.md)): `glm-4.7-flash` 105 (89 %), `clef-2` 98 (83 %), `clef-flash` 96 (81 %) y `granite-4.0-h-micro` 90 (76 %). Ninguno alcanzó. De los 13 errores del mejor, 7 eran del programa.
2. **Preguntas nuevas**, registradas antes de corregir. Las 118 anteriores pasaron a ser de ajuste.
3. **Correcciones:** los nombres se comprueban palabra por palabra, el tema se corrige con las palabras de los títulos oficiales, y las instrucciones llevan más ejemplos.
4. **Segunda medición**, la de arriba. Los otros modelos no se volvieron a medir.

### Límites

- Las preguntas las escribió un asistente de IA, no son de usuarios reales, y el mismo autor escribió el intérprete.
- Con 122 preguntas, el resultado real estaría entre el 90 % y el 98 %, aproximadamente.
- Mide la interpretación, no la respuesta final. Las herramientas de búsqueda todavía no filtran leyes ni proyectos por fecha, y algunas preguntas lo piden.
- Los 4 errores graves de la segunda medición se corrigieron después, en el programa. Al recalificar las mismas salidas, los aciertos pasan a 120 de 122, pero **ese número no es una medición**: la cifra válida sigue siendo 116 (95 %) hasta medir con preguntas nuevas.
- Para que un error grave se note, la respuesta tiene que decir qué se entendió ("Votos de… en 2025").

## Repetirla

El flujo "Medición de las consultas en lenguaje natural" (a mano desde *Actions*) publica una copia temporal protegida con una clave, hace las preguntas y la borra. Usa el token de Cloudflare que ya tiene el proyecto. Las 122 preguntas con `glm-4.7-flash` gastan unas 900 neuronas.

**Las preguntas de los dos grupos reservados ya se usaron.** Si se corrige el intérprete a partir de sus errores, pasan a ser de ajuste y hay que escribir otras nuevas, antes de corregir, para volver a medir.

## Pruebas

```bash
npm test --prefix consultas
```
