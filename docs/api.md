# API pública

Archivos JSON de solo lectura en `https://congresoabiertopy.com/api/v1/`, gratis y sin clave (#205). La presentación para el público está en [`/datos/api/`](https://congresoabiertopy.com/datos/api/).

## Cómo funciona

No hay servidor ni base de datos. `npm run build` genera los archivos con los mismos módulos de `sitio/src/lib/` que usan las páginas, y Cloudflare Pages los publica con el sitio. Se actualizan con cada sincronización de `datos/`.

| Pieza | Qué hace |
|---|---|
| `sitio/src/lib/apiConjuntos.js` | **Lista central de conjuntos** (`CONJUNTOS`): qué archivos tiene cada uno y con qué datos. |
| `sitio/src/lib/api.js` | El sobre común (`meta` y `datos`) y el índice. |
| `sitio/src/pages/api/v1/[...ruta].js` | Escribe cada archivo. |
| `sitio/src/pages/datos/api.astro` | Página de documentación. La lista de direcciones sale de los conjuntos. |
| `sitio/src/contenido/api.json` | Nombres, descripciones, avisos y citas, editables desde Pages CMS. |
| `sitio/public/_headers` | CORS (`Access-Control-Allow-Origin: *`) y `noindex`, solo para `/api/v1/*`. |
| `sitio/public/_redirects` | `/api/v1/` responde con `index.json`. |

`/api/contacto` es de un Worker aparte ([contacto/](../contacto/)), con su propia ruta exacta. La API no usa esa dirección.

El [servidor MCP](../mcp/README.md) lee estos archivos para responder a asistentes de IA. Un cambio en la forma de los índices de búsqueda o de los listados puede afectarlo: lo comprueba `sitio/pruebas/unidad/mcp.test.js`.

## Direcciones

El [índice](https://congresoabiertopy.com/api/v1/index.json) las lista todas, con cantidad y ejemplo.

| Dirección | Identificador |
|---|---|
| `legisladores.json`, `legisladores/{slug}.json`, `legisladores/{slug}/votos.json`, `legisladores/{slug}/proyectos.json` | `_propio.slug` |
| `leyes.json`, `leyes/{numero}.json` | `_propio.numeroLey` |
| `proyectos.json`, `proyectos/{idProyecto}.json` | `idProyecto` |
| `votaciones.json`, `votaciones/{idVotacion}.json` | `idVotacion` |
| `partidos.json`, `partidos/{id}.json` | `_propio.id` (partido unificado) |
| `votaciones-nominales-por-legislador.json`, `estadisticas.json`, `sesiones-diputados.json`, `temas.json` | |
| `busqueda/legisladores.json`, `busqueda/leyes.json`, `busqueda/proyectos.json` | El `id` de cada entrada es el identificador del registro |

Los listados son del período vigente. Al sumar otro período (#15), los suyos irán en direcciones nuevas; los registros ya no chocan, porque llevan identificadores únicos, y `meta.periodos` dice a cuál corresponden.

## Forma de cada archivo

```json
{
  "meta": {
    "api": "v1",
    "conjunto": "leyes",
    "periodos": ["2023-2028"],
    "actualizado": "2026-12-23T14:59:31Z",
    "cita": "Origen de los datos: Datos Abiertos Poder Legislativo",
    "licencia": { "nombre": "CC BY 4.0", "url": "…" },
    "fuente": { "nombre": "…", "url": "…" },
    "publicadoPor": "…",
    "avisos": ["…"],
    "web": "https://congresoabiertopy.com/leyes/7158/",
    "documentacion": "https://congresoabiertopy.com/datos/api/"
  },
  "datos": {}
}
```

- `actualizado` es la última comprobación con la fuente (`datos/estado.json`).
- `web` es la página del sitio con lo mismo, o `null` si no tiene.
- **Campos oficiales:** el mismo nombre y valor que en `datos/` ([diccionario](../datos/diccionario.md)).
- **`_propio`:** todo lo que agrega este proyecto. Ahí están también los títulos recortados de los listados (`tituloCorto`), la fecha en formato ISO y la dirección del registro completo (`api`). Las cifras siguen la [metodología](metodologia.md).
- **Autores de un proyecto:** los de `autores.json` si están; si no, los legisladores del período que figuran en `expedientes.json`, con `_propio.autoresSoloDelPeriodo: true`. Una lista vacía significa que la copia no tiene autores, no que el proyecto no los tenga.
- **Sesiones de Diputados:** otra fuente, sin licencia indicada. Su `meta` lleva la cita y la aclaración propias ([LICENSE-DATOS.md](../LICENSE-DATOS.md)).
- **Búsqueda:** `palabras` tiene las palabras distintas de cada registro, en minúsculas y sin acentos (`normalizar` en `lib/texto.js`), para comparar sin transformar nada en el momento.

## Estabilidad

En `v1` no se quitan direcciones ni campos, ni cambia su significado. Agregar sí se puede. Un cambio incompatible va en `/api/v2/`, y `v1` se mantiene un tiempo.

## Agregar un conjunto de datos

1. Poner el cálculo en su módulo de `sitio/src/lib/`, el mismo que usa la página.
2. Sumar una entrada a `CONJUNTOS` en `apiConjuntos.js`:

   ```js
   {
     id: "nuevo-conjunto",
     fuente: "congreso",          // clave de FUENTES en api.js; si el origen es otro, agregarlo ahí con su cita y su licencia
     avisos: ["ausente"],         // claves de "avisos" en api.json
     archivos: [
       { patron: "nuevo-conjunto.json", entradas: (p) => uno(p, rutas.laPagina(), () => calculo(p)) },
     ],
   }
   ```

   Lo oficial va con su nombre; lo propio, dentro de `_propio`. Senadores y Diputados, siempre por separado.
3. Sumar sus textos a `conjuntos` en `contenido/api.json`, con un título y una descripción por archivo y en el mismo orden, y subir `min` y `max` de esa lista en `.pages.yml`.
4. Agregar una prueba de sus valores contra `datos/` en `sitio/pruebas/unidad/api.test.js`.
5. Agregarlo a la tabla de direcciones de este documento.

El índice y la página de documentación se completan solos.

## Límites

Cloudflare Pages gratuito admite 20.000 archivos y 25 MiB por archivo. Al 24/12/2026 la API suma unos 4.100 archivos. Las pruebas fallan antes de llegar:

| Control | Tope de la prueba |
|---|---|
| Archivos de todo el sitio | 15.000 |
| Cualquier archivo del sitio | 22 MiB |
| Listado o índice de búsqueda de la API | 1,5 MiB |
| Registro de la API | 512 KiB |

Por eso los 18.477 expedientes no van de a un archivo: los que no son proyectos de ley están en `datos/` y, contados por tipo, en la ficha de cada legislador. Si un listado se acerca al tope, conviene separarlo por año en direcciones nuevas.
