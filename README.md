# Congreso Abierto

Observatorio legislativo independiente y portal de datos abiertos sobre el **Congreso Nacional de Paraguay**: qué leyes aprueba, **cómo vota cada senador, diputado, partido y bancada**, quién asiste a las sesiones y qué se dice en los debates. Cubre el período legislativo 2023-2028.

> El sitio está publicado en [congresoabiertopy.com](https://congresoabiertopy.com) y sigue en desarrollo. El avance se sigue en los [Issues](../../issues) de este repositorio.

## Qué ofrece

**Leyes y votaciones**

- [Leyes sancionadas](https://congresoabiertopy.com/leyes/) y [proyectos de ley](https://congresoabiertopy.com/proyectos/), con quién los presentó, su estado y el enlace a la fuente oficial.
- [Votaciones nominales](https://congresoabiertopy.com/votaciones/), con el voto de cada legislador, partido y bancada.

**Legisladores y partidos**

- [Ficha de cada legislador](https://congresoabiertopy.com/legisladores/), con sus votos, las leyes de su autoría, los temas de sus proyectos, su asistencia, sus viajes oficiales y lo que figura a su nombre en la nómina de su cámara.
- [Partidos](https://congresoabiertopy.com/partidos/), [rankings](https://congresoabiertopy.com/rankings/), [estadísticas](https://congresoabiertopy.com/estadisticas/) y [coincidencia de votos](https://congresoabiertopy.com/coincidencia-de-votos/).
- [Viajes oficiales](https://congresoabiertopy.com/viajes/) y [declaraciones juradas](https://congresoabiertopy.com/declaraciones-juradas/): qué declaraciones publica la Contraloría y de qué fecha, sin bienes ni montos.

**Sesiones**

- Asistencia en el [Senado](https://congresoabiertopy.com/asistencia-senado/) y en [Diputados](https://congresoabiertopy.com/asistencia-diputados/), y [sesiones sin quórum](https://congresoabiertopy.com/sesiones-sin-quorum/).
- [Debate](https://congresoabiertopy.com/debate/): las palabras más usadas, un buscador de lo que dijo cada legislador y los videos oficiales de las sesiones.

**Herramientas**

- [Test de afinidad](https://congresoabiertopy.com/test-de-afinidad/) basado en votaciones reales.
- [Chat con IA](https://congresoabiertopy.com/chat/), en prueba, que responde con los datos del sitio.
- Avisos por Telegram con [@CongresoAbiertoPyBot](https://t.me/CongresoAbiertoPyBot).
- [Datos abiertos](https://congresoabiertopy.com/datos/) descargables, una [API pública](docs/api.md) gratuita y sin clave, y un [servidor MCP](mcp/README.md) para consultar los datos desde asistentes de IA.

Las cifras de las dos cámaras se muestran por separado: no se suman.

## Fuente de los datos

Las leyes, los proyectos, los legisladores y buena parte de las votaciones provienen de la [API de Datos Abiertos Legislativos](https://datosv2.congreso.gov.py/web/api-doc/index.html) del Congreso Nacional de Paraguay y se muestran tal como allí se publican, con sus posibles errores. Se actualizan todos los días.

Lo que la API no ofrece se lee de otras publicaciones oficiales, en general una vez por semana: las páginas de cada cámara, el sistema de información legislativa (SILpy), sus canales de YouTube y el portal de declaraciones juradas de la Contraloría General de la República. Cada sección del sitio indica su fuente.

Este proyecto no corrige los valores oficiales. Si un dato parece incorrecto, compárelo con la fuente oficial.

**Origen de los datos: Datos Abiertos Poder Legislativo.** Los datos del Congreso se publican bajo licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es). Este proyecto es independiente y no tiene vínculo con el Congreso Nacional ni cuenta con su aval.

Los indicadores calculados por este proyecto (porcentajes, agregados por bancada, etc.) se identifican como tales y su método se explica en la [metodología](https://congresoabiertopy.com/metodologia/).

## Datos abiertos

La copia propia de los datos está en [`datos/`](datos/), en JSON y en CSV (para abrir en una planilla). Los datos oficiales se actualizan todos los días; las lecturas propias de otras fuentes, cada semana.

- [Leyes](datos/fuente/2023-2028/leyes.csv), [votaciones](datos/fuente/2023-2028/votaciones.csv), [votos individuales](datos/fuente/2023-2028/votos.csv), [legisladores](datos/fuente/2023-2028/legisladores.csv), [autores](datos/fuente/2023-2028/autores.csv) y [tramitaciones](datos/fuente/2023-2028/tramitaciones.csv) del período 2023-2028.
- [Lecturas propias](datos/propios/) de las demás fuentes: asistencia, debates, viajes, salarios, declaraciones juradas, videos y otras.
- [Diccionario de datos](datos/diccionario.md), con lo que significa cada columna y si es un valor oficial o calculado por este proyecto (las columnas propias empiezan con `_propio`).
- [Cómo están organizados los archivos](datos/README.md).

Se pueden reutilizar libremente bajo [CC BY 4.0](LICENSE-DATOS.md), citando "Origen de los datos: Datos Abiertos Poder Legislativo" y la fecha de actualización. Los mismos archivos se pueden descargar desde la página [`/datos/`](https://congresoabiertopy.com/datos/) del sitio.

## Sitio

El sitio está en [`sitio/`](sitio/). Usa Astro con salida estática y búsqueda con Pagefind, sin servidor ni base de datos. Cómo compilarlo y cómo está organizado se explica en [`sitio/README.md`](sitio/README.md).

Se publica en [congresoabiertopy.com](https://congresoabiertopy.com) con Cloudflare Pages conectado al repositorio, que lo compila y publica solo con cada cambio en `main`.

## Cómo está organizado

| Carpeta | Contenido |
|---|---|
| [`sitio/`](sitio/) | El sitio web |
| [`datos/`](datos/) | La copia de los datos |
| [`importador/`](importador/) | El programa que descarga los datos de la API |
| [`consultas/`](consultas/) | El chat con IA |
| [`bot/`](bot/) | El bot de Telegram |
| [`mcp/`](mcp/) | El servidor para asistentes de IA |
| [`contacto/`](contacto/) | El formulario de contacto |
| [`docs/`](docs/) | Metodología, decisiones y API pública |

## Colaborar

Cómo colaborar está en [`CONTRIBUTING.md`](CONTRIBUTING.md). La guía para retomar el trabajo, para personas y agentes de IA, en [`AGENTS.md`](AGENTS.md).

## Privacidad

El sitio no usa cookies, cuentas de usuario ni publicidad. Las visitas se cuentan de forma anónima con Cloudflare Web Analytics y GoatCounter.

Solo se recibe lo que alguien decide enviar: los mensajes de los formularios, los avisos que elige en el bot de Telegram y las preguntas al chat. Las preguntas al chat no se guardan, salvo las que la persona elige enviar para mejorarlo. El detalle está en la [página de privacidad](https://congresoabiertopy.com/privacidad/).

## Licencias

- **Código** con licencia [GNU AGPL-3.0](LICENSE).
- **Datos derivados publicados por este proyecto** con licencia [CC BY 4.0](LICENSE-DATOS.md), con la atribución indicada.

---

Desarrollado por Alexis Dick con asistencia de IA.
