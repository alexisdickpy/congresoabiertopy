# Consultas en lenguaje natural

Interpreta preguntas escritas en español para responderlas con los datos del sitio (#169). Funciona como un chat. Lo usan la página [`/chat/`](https://congresoabiertopy.com/chat/) y la burbuja de todas las páginas (#245). **Está a prueba.**

Cada pregunta pasa por cuatro pasos:

1. **Entender.** El modelo elige el tipo de consulta de una lista cerrada y propone el tema. El programa reconoce personas, leyes, partidos y fechas, y corrige las contradicciones.
2. **Buscar.** El programa busca en los datos publicados y arma las cifras, las listas, el enlace y la fecha.
3. **Redactar.** El modelo escribe una a tres oraciones usando solo los datos hallados.
4. **Comprobar.** El programa revisa el texto: cada cifra y cada nombre tienen que estar en los datos, y una cifra no puede quedar junto a otra persona. Si algo no coincide, el modelo falla o tarda, se muestra la frase armada por el programa.

La comprobación detecta cifras y nombres ajenos a los datos, no todos los errores de sentido. Por eso la página muestra siempre los datos y el enlace debajo de la respuesta. Lo que el sitio dice de sí mismo (quién lo hace, si es oficial, privacidad), los votos de una persona y los resultados aproximados son textos fijos que el modelo no redacta.

| Archivo | Qué hace |
|---|---|
| [`tipos.js`](tipos.js) | Lista cerrada de tipos de consulta. Cada uno corresponde a una herramienta del [servidor MCP](../mcp/README.md). |
| [`extraer.js`](extraer.js) | Lo que el programa reconoce sin modelo: persona, ley, partido, cámara, fechas, tema. |
| [`interprete.js`](interprete.js) | El pedido a cada modelo, la lectura de su salida y las comprobaciones. |
| [`respuestas.js`](respuestas.js) | Busca y arma los datos de cada respuesta. |
| [`redactar.js`](redactar.js) | El pedido de redacción y la comprobación del texto. |
| [`envios.js`](envios.js) | Guarda las preguntas que la persona elige enviar. |
| [`generar-calculos.mjs`](generar-calculos.mjs) | Genera `calculos.json`: rankings, cantidades, viajes, salarios, textos del sitio. Se vuelve a generar y desplegar solo después de cada sincronización de datos (`.github/workflows/consultas.yml`); la copia del repositorio sirve para las pruebas. |
| [`probar.mjs`](probar.mjs) | Prueba el servicio publicado después de desplegarlo. |
| [`medicion/`](medicion/) | Preguntas de prueba, calificación y resultados. |

## Medición del chat

Con el modelo real y los datos publicados, 26/12/2026: **132 de 136 preguntas bien entendidas (97 %)**.

- Ese número no es una medición independiente. 121 de esas preguntas ya se habían usado para corregir. De las 15 nuevas, acertó 11.
- "Bien entendida" solo mira el tipo de consulta. Al leer las 136 respuestas aparecieron otros errores de sentido, que se corrigieron después; puede haber más.
- Consumo: unas 18 neuronas por pregunta, cerca de 550 preguntas por día dentro de la cuota gratuita.
- Demora: 1,6 segundos la mitad de las veces y 10 en la más lenta.
- Procesamiento en una computadora: entre 2 y 10 ms por pregunta. Falta medirlo en Cloudflare, donde el plan gratuito da 10 ms.

Las preguntas están en `medicion/conversacion-1.json` a `conversacion-5.json`. Todas ya se usaron para corregir.

## Medición de la interpretación (24/12/2026)

Anterior al chat: mide solo el primer paso.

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
- Mide la interpretación, no la respuesta final.
- Los 4 errores graves de la segunda medición se corrigieron después, en el programa. Al recalificar las mismas salidas, los aciertos pasan a 120 de 122, pero **ese número no es una medición**: la cifra válida sigue siendo 116 (95 %) hasta medir con preguntas nuevas.
- Para que un error grave se note, la respuesta tiene que decir qué se entendió ("Votos de… en 2025").

## Repetirla

El flujo "Medición de las consultas en lenguaje natural" (a mano desde *Actions*) publica una copia temporal protegida con una clave, hace las preguntas y la borra. Usa el token de Cloudflare que ya tiene el proyecto. Las 122 preguntas con `glm-4.7-flash` gastan unas 900 neuronas.

**Las preguntas de los dos grupos reservados ya se usaron.** Si se corrige el intérprete a partir de sus errores, pasan a ser de ajuste y hay que escribir otras nuevas, antes de corregir, para volver a medir.

## Pruebas

```bash
npm test --prefix consultas
```

## Servicio

Lo despliega `.github/workflows/consultas.yml` al cambiar esta carpeta en `main`, después de cada sincronización de datos o a mano.

`worker.js` recibe el pedido, `servicio.js` lo atiende, `interprete.js` interpreta la pregunta y `respuestas.js` arma la respuesta con la API pública.

### Pedido

`POST https://congresoabiertopy.com/api/consultas`, con `Content-Type: application/json`. Se atiende solo desde el sitio y sus vistas previas (`ORIGENES` en `wrangler.toml`).

- `pregunta`: texto, hasta 300 caracteres.
- `anterior` (opcional): la pregunta anterior, para entender "¿y los diputados?". No se guarda.
- `persona` (opcional): identificador de un legislador, tomado de una opción de la respuesta anterior.

### Respuesta

Siempre es JSON con los mismos campos. Los que no corresponden van en `null` o como lista vacía. Mostrar todo como texto, no como HTML.

| Campo | Contenido |
|---|---|
| `estado` | `respuesta`, `sin_resultados`, `aclarar`, `sin_datos` (el sitio no tiene esos datos), `limite`, `cuota`, `guardada` o `error` |
| `entendido` | `{ texto, tipo, datos }`. Mostrar siempre `texto` si no es `null` |
| `mensaje` | La respuesta, o qué pasó |
| `pregunta` | La pregunta completa que se respondió: sirve como `anterior` de la siguiente |
| `redaccion` | Quién escribió `mensaje`: `modelo`, `programa` o `fija` |
| `seguir` | Preguntas sugeridas para continuar |
| `cifras` | `[{ etiqueta, valor }]` |
| `listas` | `[{ titulo, total, elementos }]`. Los elementos tienen `titulo` y, según el caso, `detalle`, `cifras`, `barra` (0 a 100, para dibujarla), `fecha`, `estado`, `partido` y `enlace` (puede ser `null`). `total` puede ser mayor que lo que se muestra |
| `opciones` | `[{ texto, detalle?, persona?, pregunta? }]`. Con `pregunta`, enviar esa pregunta. Con `persona`, repetir la pregunta original con ese identificador |
| `enlaces` | `[{ texto, enlace }]`: búsquedas del sitio, para cuando no hay respuesta |
| `enlace` | Página con la información completa |
| `fuente` | `{ cita, actualizado, licencia }`. Mostrar la cita con la fecha |
| `avisos` | Aclaraciones que se muestran con los datos |

Estados HTTP: 200 en los cuatro primeros; 400, 403 y 405 (`error`) si el pedido está mal formado, viene de una página no autorizada o no es POST; 429 (`limite`); 503 (`cuota`); 502 (`error`).

### Privacidad y límite por visitante

Las preguntas no se registran (`observability` desactivado). Se envían a Workers AI para interpretarlas y redactar la respuesta. No se guardan, con una excepción: las que la persona elige enviar.

El límite es de 5 preguntas por minuto y usa el contador de Cloudflare. La clave es la dirección IP (en IPv6, solo la red). Cloudflare la usa para contar durante ese minuto; el servicio no la guarda ni la escribe en ningún lado. El conteo es aproximado y separado en cada centro de datos de Cloudflare.

### Preguntas enviadas para mejorar (#214)

Debajo de cada respuesta, la página pregunta si era lo que se buscaba. Si la persona dice que no y acepta, se hace el mismo `POST` con `enviar: true`, `pregunta` y, si están, `completa`, `entendido`, `tipo` y `estado`. Responde `guardada` (200) o `error`.

- **Qué se guarda:** esos campos y el día. Sin dirección IP, identificador ni hora. Los correos, teléfonos y números de cédula se tapan antes de guardar (`envios.js`); el filtro no reconoce nombres ni otros datos escritos en la pregunta.
- **Dónde:** en un espacio privado de Cloudflare KV, `consultas-preguntas-enviadas`, que crea el despliegue. No se publican en este repositorio ni en los registros de Actions.
- **Cuánto tiempo:** sin plazo fijo, mientras sirvan para mejorar el chat.
- **Límites:** el mismo de 5 pedidos por minuto y hasta unas 200 por día, para no gastar las 1.000 escrituras gratuitas de la cuenta, que usa también el bot.
- **Para qué:** una persona las lee y corrige el intérprete. Nada lo cambia en forma automática.

### Probar en local

Con `node consultas/local.mjs` responde en `http://localhost:8790/api/consultas`, para páginas en `http://localhost:4321` o `4322`. No necesita cuenta ni gasta cuota. Usa los datos publicados y las respuestas guardadas del modelo a las 310 preguntas de `medicion/`; las demás preguntas se interpretan con una regla simple que no sirve para medir. Para ver los otros casos, agregar al pedido `"simular": "limite"`, `"cuota"` o `"error"` (solo existe en local).

En Windows puede hacer falta `NODE_OPTIONS=--use-system-ca`.

### Ejemplos

Son respuestas del servicio del 24/12/2026, anteriores al chat: faltan los campos nuevos y cambió el texto de `mensaje`. Van con las listas recortadas a un elemento y las opciones a dos.

**Con resultados.** Pedido: `{"pregunta":"leyes de salud sancionadas en 2024"}`. Estado HTTP 200.

```json
{
  "estado": "respuesta",
  "entendido": {
    "texto": "Leyes sancionadas sobre “salud” en 2024",
    "tipo": "buscar_leyes",
    "datos": {
      "texto": "salud",
      "desde": "2024-01-01",
      "hasta": "2024-12-31"
    }
  },
  "mensaje": "15 leyes.",
  "cifras": [],
  "listas": [
    {
      "titulo": "De la más reciente a la más antigua",
      "total": 15,
      "elementos": [
        {
          "titulo": "Ley 7.448",
          "detalle": "QUE DESAFECTA DEL DOMINIO PÚBLICO UNA FRACCIÓN DEL INMUEBLE PROPIEDAD DEL MINISTERIO DE EDUCACIÓN Y CIENCIAS A SER DESTINADO A EDIFICIO PÚBLICO DE ACUERDO AL ARTÍCULO 267 DE LA LEY…",
          "fecha": "18/12/2024",
          "enlace": "https://congresoabiertopy.com/leyes/7448/"
        }
      ]
    }
  ],
  "opciones": [],
  "enlaces": [],
  "enlace": "https://congresoabiertopy.com/leyes/",
  "fuente": {
    "cita": "Origen de los datos: Datos Abiertos Poder Legislativo",
    "actualizado": "2026-12-24T14:57:26Z",
    "licencia": "CC BY 4.0"
  },
  "avisos": [
    "Se busca en los títulos, no en el texto completo de las leyes."
  ]
}
```

**Sin resultados.** Pedido: `{"pregunta":"¿Hay alguna ley sobre energía solar?"}`. Estado HTTP 200.

```json
{
  "estado": "sin_resultados",
  "entendido": {
    "texto": "Leyes sancionadas sobre “energia solar”",
    "tipo": "buscar_leyes",
    "datos": {
      "texto": "energia solar"
    }
  },
  "mensaje": "No figura ninguna ley con esas palabras en el título, entre las sancionadas desde el 01/07/2023.",
  "cifras": [],
  "listas": [],
  "opciones": [],
  "enlaces": [],
  "enlace": "https://congresoabiertopy.com/leyes/",
  "fuente": {
    "cita": "Origen de los datos: Datos Abiertos Poder Legislativo",
    "actualizado": "2026-12-24T14:57:26Z",
    "licencia": "CC BY 4.0"
  },
  "avisos": []
}
```

**Hay que aclarar, con opciones.** Pedido: `{"pregunta":"¿Cómo votó Ovelar?"}`. Estado HTTP 200.

```json
{
  "estado": "aclarar",
  "entendido": null,
  "mensaje": "Hay más de un legislador con ese apellido. ¿De quién se trata?",
  "cifras": [],
  "listas": [],
  "opciones": [
    {
      "texto": "Silvio Adalberto Ovelar Benítez",
      "persona": "silvio-adalberto-ovelar-benitez",
      "detalle": "Senadores · Asociación Nacional Republicana ANR"
    },
    {
      "texto": "Blanca Margarita Ovelar de Duarte",
      "persona": "blanca-margarita-ovelar-de-duarte",
      "detalle": "Senadores · Asociación Nacional Republicana ANR"
    }
  ],
  "enlaces": [
    {
      "texto": "Buscar leyes",
      "enlace": "https://congresoabiertopy.com/leyes/"
    }
  ],
  "enlace": null,
  "fuente": null,
  "avisos": []
}
```

**Pregunta no entendida.** Pedido: `{"pregunta":"asdf qwer"}`. Estado HTTP 200.

```json
{
  "estado": "aclarar",
  "entendido": null,
  "mensaje": "No quedó claro de quién o de qué ley se trata. Probá con el nombre y apellido, el número de ley o el tema.",
  "cifras": [],
  "listas": [],
  "opciones": [
    {
      "texto": "¿Qué leyes hay sobre protección animal?",
      "pregunta": "¿Qué leyes hay sobre protección animal?"
    },
    {
      "texto": "¿Cómo se votó la ley 7513?",
      "pregunta": "¿Cómo se votó la ley 7513?"
    }
  ],
  "enlaces": [
    {
      "texto": "Buscar leyes",
      "enlace": "https://congresoabiertopy.com/leyes/"
    }
  ],
  "enlace": null,
  "fuente": null,
  "avisos": []
}
```

**Límite alcanzado.** Pedido: `{"pregunta":"hola"}`. Estado HTTP 429.

```json
{
  "estado": "limite",
  "entendido": null,
  "mensaje": "Hiciste muchas preguntas seguidas. Esperá un minuto y volvé a intentar.",
  "cifras": [],
  "listas": [],
  "opciones": [],
  "enlaces": [
    {
      "texto": "Buscar leyes",
      "enlace": "https://congresoabiertopy.com/leyes/"
    }
  ],
  "enlace": null,
  "fuente": null,
  "avisos": []
}
```

**Cuota agotada.** Pedido: `{"pregunta":"hola"}`. Estado HTTP 503.

```json
{
  "estado": "cuota",
  "entendido": null,
  "mensaje": "Se alcanzó el máximo de preguntas de hoy. Vuelve a estar disponible a las 21:00 de Paraguay. Mientras tanto, los datos se pueden buscar en el sitio.",
  "cifras": [],
  "listas": [],
  "opciones": [],
  "enlaces": [
    {
      "texto": "Buscar leyes",
      "enlace": "https://congresoabiertopy.com/leyes/"
    }
  ],
  "enlace": null,
  "fuente": null,
  "avisos": []
}
```

**Error.** Pedido: `{"pregunta":"hola"}`. Estado HTTP 502.

```json
{
  "estado": "error",
  "entendido": null,
  "mensaje": "No se pudo responder en este momento. Se puede volver a intentar.",
  "cifras": [],
  "listas": [],
  "opciones": [],
  "enlaces": [
    {
      "texto": "Buscar leyes",
      "enlace": "https://congresoabiertopy.com/leyes/"
    }
  ],
  "enlace": null,
  "fuente": null,
  "avisos": []
}
```

### Comprobado en Cloudflare (24/12/2026)

Con `probar.mjs`: ocho preguntas de tipos distintos, todas bien, y rechazo de las que llegan desde el sitio público.

- **Procesador:** la mitad de los pedidos usó 7 ms o menos, y los más pesados, entre 12 y 33 ms. El plan gratuito da 10 ms por pedido. Ninguno se cortó, pero con mucho uso podría pasar; en ese caso la respuesta de Cloudflare no es JSON y la página tiene que mostrar un error.
- **Demora:** entre 0,7 y 8,4 segundos, casi todo por el modelo.
- **Límite por visitante:** es aproximado. De ocho preguntas seguidas, frenó entre una y tres.
