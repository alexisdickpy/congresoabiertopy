# Metodología

Este documento reúne los criterios propios del proyecto, con el detalle técnico de cada archivo. El sitio publica una versión en lenguaje simple en `/metodologia/` (`sitio/src/pages/metodologia.astro`), con las observaciones sobre los datos generadas desde `datos/propios/notas.json` en cada compilación. Si cambia un criterio, actualizar los dos. Las siglas y los términos se explican en el [glosario del sitio](https://congresoabiertopy.com/metodologia/#glosario) (#92), que no se repite aquí.

## Principio: fidelidad a la fuente

Los datos se guardan y se muestran tal como los publica el Congreso, aunque tengan errores. Ningún valor oficial se corrige ni se sobrescribe. Cuando un dato tiene un problema conocido, se conserva el original y se agrega una nota o un campo calculado, siempre señalado como propio del proyecto (clave `_propio` en los archivos de [`datos/`](../datos/README.md)).

## Transformaciones del importador

Cada una se aplica en una capa aparte que no borra el original.

| # | Transformación | Motivo | Dónde queda |
|---|---|---|---|
| 1 | **Fechas a ISO.** Cada fecha `dd/mm/aaaa` se convierte a `aaaa-mm-dd`. Una fecha mal formada (por ejemplo, un año imposible como `0012`) no se corrige: su versión ISO queda vacía y se registra una nota. | Ordenar y comparar fechas. | `_propio.<campo>` junto al campo original; notas de tipo `fecha_mal_formada`. |
| 2 | **Número de ley sin espacios alrededor.** | Agrupar los registros de una misma ley y formar su URL. En el histórico hay un número publicado como `" 6128"`. | `_propio.numeroLey` en leyes. |
| 3 | **Votos individuales en una tabla aparte.** La lista de votos que la API incluye en cada votación se guarda en `votos.csv`, una fila por voto. Del legislador se guarda solo su `idLegislador`; sus datos están en `legisladores.json`. | Tamaño y facilidad de uso. No se pierde ningún valor de los votos. | `votos.csv`. |
| 4 | **Tramitaciones en un archivo aparte.** | Representan casi el 80 % del tamaño del detalle de las leyes. | `tramitaciones.json`. |
| 5 | **Recuento de votos.** Se cuentan los votos individuales por sentido y se comparan con los totales publicados, categoría por categoría. | Los totales publicados no incluyen las mociones (ver abajo). | `_propio.totalesRecalculados` y `_propio.totalesCoinciden` en votaciones; notas `totales_no_coinciden`. |
| 6 | **Enlace entre ley y votación.** Una votación se enlaza con una ley si es del mismo proyecto **y** su trámite (`idTramitacion`) figura entre las tramitaciones publicadas del proyecto. Si es del mismo proyecto pero el trámite no figura, el enlace queda como no resuelto: no se adivina. | Mostrar las votaciones de cada ley. | `_propio.idVotaciones` e `idVotacionesNoResueltas` en leyes; `_propio.idLeyes` y `enlaceLey` en votaciones. |
| 7 | **Votaciones del período.** Una votación pertenece al período si su sesión pertenece a uno de sus períodos parlamentarios anuales. Las votaciones de leyes del período que se hicieron en la legislatura anterior se listan en la ley, pero no se incluyen. | Mantener cada período en su carpeta. | `_propio.idVotacionesOtrosPeriodos` en leyes. |
| 8 | **Slug de cada persona.** Se forma con nombres y apellidos, sin tildes y en minúsculas (por ejemplo, `maria-rocio-abed-de-zacarias`). Si dos personas coinciden, la segunda recibe `-2`. Una vez asignado no cambia, aunque la fuente corrija el nombre. | El `idLegislador` cambia en cada legislatura y no sirve como identificador estable de la URL. | `propios/personas.json`; `_propio.slug` en legisladores y autores. |
| 9 | **Legisladores que solo aparecen en votaciones.** Si alguien vota en el período y no figura en los listados de legisladores, se incluye con los datos que trae el voto. | No dejar votos sin legislador. | `_propio.fuenteRegistro = "votacion"`; notas `legislador_solo_en_votaciones`. |
| 10 | **Correo y teléfono solo en `legisladores.json`.** La API los repite en cada copia del legislador dentro de autores, leyes y votaciones; ahí se omiten. | Guardarlos una sola vez, en el registro del legislador, que es donde la ficha los muestra (decidido en #8). | `legisladores.json` y `.csv`. |
| 12 | **Copia propia de las fotos.** La foto que publica el Congreso en el `fotoURL` de cada legislador se guarda sin cambios. Si no tiene foto (`noimage`), no se guarda nada. Si una descarga falla, se conserva la copia anterior y se avisa, sin detener la sincronización. El sitio muestra una versión reducida (320 × 320 píxeles) generada en cada compilación. | Que las fichas no dependan del servidor del Congreso en cada visita ni conecten al visitante con él. | `fotos/{período}/{idLegislador}.jpg`. |
| 11 | **Orden fijo** de registros y claves. Los votos se ordenan por `idDetalleVotacion`, las tramitaciones por `idTramitacion` y los adjuntos por `idAdjunto`. Los autores conservan el orden de la API, que se mantuvo igual en tres descargas. | La API devuelve esas listas en distinto orden en cada consulta, sin que cambien los datos. Con orden fijo, una descarga sin cambios produce los mismos archivos y el historial del repositorio muestra solo cambios reales de la fuente. | Todos los archivos. |

La unificación de partidos se describe más abajo, en su propia sección (#42). No se unifican bancadas. No se aplica, por ahora, la clasificación de la etapa de cada votación, que se hará en su propio Issue, también en `datos/propios/`.

## Nombres conocidos de partidos

Algunos partidos son más conocidos por otro nombre que el oficial. En ese caso, el sitio muestra el nombre oficial tal como lo publica la API y, entre paréntesis, el nombre conocido, con un aviso de que es un agregado del sitio. Hoy hay uno: "Movimiento Conciencia Democrática Nacional (Yo Creo)", porque las bancadas oficiales de sus legisladores llevan ese nombre. La lista y el fundamento de cada caso están en [`datos/propios/partidos.json`](../datos/propios/partidos.json) (`nombreConocido` y `fundamentoNombreConocido`). No se cambia ningún valor oficial.

## Partidos unificados y los dos niveles de análisis

Decisión de alcance (#42). La API publica el partido (`partidoPolitico`) como texto libre por legislador y período, y a veces escribe el mismo partido de forma distinta en cada cámara. La misma tabla propia, [`datos/propios/partidos.json`](../datos/propios/partidos.json), da a **cada texto oficial** un identificador de partido unificado (`partidoUnificado`), un nombre para mostrarlo (`nombreUnificado`) y el fundamento de la agrupación (`fundamentoUnificado`).

- **Solo se agrupa lo seguro.** Se reúnen dos textos únicamente si un dato oficial muestra que son el mismo partido. Los demás quedan solos, con su propio identificador.
- **Ningún valor oficial cambia.** El texto oficial se sigue mostrando en todas las páginas. El partido unificado es un dato propio y se señala como tal.
- **No suma cámaras.** Unificar solo dice qué textos son el mismo partido. Todas las cifras (votos distintos a la mayoría, ausencias, NO VOTA, abstenciones) se calculan dentro de cada cámara, y nunca se suman senadores y diputados. El partido unificado sirve para poner lado a lado lo que hizo un mismo partido en cada cámara, cada uno con su cifra (por ejemplo, la coincidencia de votos de #43).

Agrupaciones del período 2023-2028 (12 textos oficiales, 11 partidos unificados).

| Partido unificado | Textos oficiales | Fundamento |
|---|---|---|
| `partido-cruzada-nacional` (Partido Cruzada Nacional) | "Partido Cruzada Nacional" (Cámara de Senadores) y "CRUZADA NACIONAL" (Cámara de Diputados) | La bancada oficial de la diputada con el segundo texto se llama PARTIDO CRUZADA NACIONAL "CN", y la de dos de los senadores con el primero, "CRUZADA NACIONAL". |
| `independiente-a` y `independiente` | "Independiente A" (Cámara de Senadores) e "INDEPENDIENTE" (Cámara de Diputados) | **No se agrupan.** Nada en los datos oficiales indica que sean el mismo partido. Sus bancadas oficiales son "LIBERAL INDEPENDIENTE" y "BANCADA INDEPENDIENTE". |
| Los otros 8 | Un texto cada uno | Único texto oficial del partido en el período. |

Los análisis por grupo usan dos niveles.

- **Partido**, con el identificador unificado, comparable entre cámaras. Hoy lo usa el filtro "Partido" del listado de legisladores (valor de URL `?partido={partidoUnificado}`; para los partidos de un solo texto coincide con el slug del texto oficial que usaba antes). El filtro muestra cada partido una sola vez, con su nombre unificado. Las fichas y las tablas muestran siempre el texto oficial.
- **Bancada**, con el nombre oficial, separada por cámara. No se unen bancadas de cámaras distintas, porque son grupos internos de cada cámara con nombres propios. Los legisladores con `bancada` vacía figuran como "Sin bancada registrada".

Los votos distintos a la mayoría de su partido (#39) usan el texto oficial dentro de cada cámara. Dentro de cada cámara cada partido tiene un solo texto en 2023-2028, así que la cifra es la misma con el texto oficial o con el partido unificado.

Partido y bancada siguen siendo un valor por período, sin fecha (ver las limitaciones).

**Composición por bancada** (#183). La sección "¿Cómo se divide cada cámara en bancadas?" de `/partidos/` muestra un círculo por bancada con un punto por legislador adentro, y la misma información en una lista. El cálculo está en `sitio/src/lib/bancadas.js` y la geometría, en `sitio/src/lib/burbujas.js`: la posición de los círculos no tiene significado, solo reúne a los de un mismo partido.

- **Legisladores.** Los mismos de la composición por partido: en ejercicio (`_propio.vigente`), sin los senadores vitalicios. Cada cámara por separado.
- **Bancadas.** Cada texto oficial distinto de `bancada` es una bancada, sin unir nombres parecidos. Quien la tiene vacía figura como "Sin bancada registrada", en una fila que no cuenta como bancada.
- **Partido.** El actual (#180). Da el color del punto y el orden de la lista, y no cambia la bancada oficial. Las bancadas con integrantes de un solo partido van debajo de ese partido; las que reúnen a varios, en un grupo aparte con la cantidad de cada uno; los partidos con una sola fila y los independientes, juntos al final.
- **Orden.** De más a menos legisladores, y a igualdad por nombre.
- **Sin historial.** La bancada es la que la API registra hoy. La página lo avisa.

Comprobación. Las pruebas recuentan las bancadas desde `legisladores.json` y verifican que sumen los legisladores de la composición por partido.

**Cambios de partido que la API no registra** (#180). Van a mano en [`datos/propios/afiliaciones.json`](../datos/propios/afiliaciones.json), con el texto oficial que corrigen, el partido actual, la fecha y las fuentes. Se aplican en `sitio/src/lib/afiliaciones.js` y, para el bot, en `importador/avisos.py`.

- **Dónde se usa el partido actual.** Composición de las cámaras, listado y su filtro, ficha, mapa, estadísticas de autores, proyectos presentados por partido la etiqueta de cada persona en las comparaciones y los autores en los avisos del bot de Telegram (#181). Siempre con el valor oficial a la vista en la ficha.
- **Dónde no.** Todo lo que se calcula con votos por partido (mayorías, votos distintos, unidad de voto, coincidencia, votos por tema, test de afinidad) y las votaciones y fichas de ley, además del voto por partido en los avisos del bot. El cambio no describe los votos anteriores, y aplicarlo haría figurar a alguien votando distinto a un partido en el que no estaba.
- **Cuándo deja de aplicarse.** Cuando la API publica un texto distinto del que la entrada corrige.
- **Requisitos.** El hecho confirmado por la persona o por el partido y al menos dos fuentes públicas.

**Textos nuevos.** Si la API publica un texto de partido que no está en la tabla, el sitio lo trata como un partido aparte, con el slug de su texto, para que la compilación no falle. La prueba `sitio/pruebas/unidad/partidos.test.js` falla hasta que se agregue a la tabla con su identificador y su fundamento.

## Votaciones tomadas de SILpy

La API de datos abiertos es la fuente principal, pero a veces publica las votaciones nominales con mucha demora. En diciembre de 2026 no tenía ninguna votación posterior al 06/11/2026, mientras SILpy, el sistema de información legislativa del Congreso, ya mostraba 22 más. Para no quedar atrasado, en cada sincronización se lee en SILpy el listado de votaciones del período parlamentario en curso de cada cámara, y el detalle solo de las que la API no tiene (#145).

- Cada una se arma con el mismo formato que las de la API, con su resultado, sus totales y el voto de cada legislador tal como los muestra SILpy, y se marca con `_propio.fuente` = `SILpy`. Su página en el sitio lo indica.
- Si la suma de los votos individuales no coincide con los totales publicados, la votación no se usa.
- Los datos del proyecto se toman de la API cuando el proyecto ya figura en ella. SILpy no muestra el identificador del trámite, así que estas votaciones no se enlazan con su trámite ni, hasta que la API las publique, con la ficha de la ley.
- Cuando la API publica la votación, se usa la de la API y la copia de SILpy se descarta. El identificador es el mismo en las dos fuentes, así que no aparece dos veces ni se avisa dos veces en el bot.
- SILpy pide en su archivo robots.txt que solo lo recorran buscadores. Por eso se consulta lo mínimo, dos listados y el detalle de lo que falta, con al menos dos segundos entre pedidos y un identificador del proyecto, y una votación ya guardada no se vuelve a pedir.
- Solo se consulta el período parlamentario en curso. Una votación de un período ya cerrado que la API no publique no se toma de SILpy.

## Leyes tomadas de SILpy

Con las leyes sancionadas pasa lo mismo que con las votaciones. En diciembre de 2026 la API no tenía ninguna ley posterior a la 7745, del 04/11/2026, mientras SILpy ya mostraba 12 leyes del período que la API no publica (14 registros, porque la 7751 reúne tres expedientes). Las 571 leyes que sí publica la API figuran todas en SILpy. Por eso en cada sincronización se buscan en SILpy las leyes cuya sanción, promulgación o publicación cae en los últimos 120 días, y se toman las que la API no tiene (#152).

- Solo se toman las leyes sancionadas dentro del período. Una ley sancionada antes, aunque se promulgue después, no se toma.
- Cada una se arma con el mismo formato que las de la API, con el número, las fechas, el expediente y el título que muestra SILpy, y se marca con `_propio.fuente` = `SILpy`. Su ficha en el sitio lo indica. SILpy no muestra el tipo de promulgación ni la observación del decreto, que quedan sin dato.
- Los datos del proyecto, sus autores, sus tramitaciones y sus archivos se toman de la API cuando el proyecto ya figura en ella, como en las demás leyes. Si la API todavía no publica sus tramitaciones, sus votaciones no se enlazan con la ley.
- Cuando la API publica la ley, se usa la de la API y la copia de SILpy se descarta. El identificador es el mismo en las dos fuentes, así que no aparece dos veces ni se avisa dos veces en el bot.
- Se consulta lo mínimo, el formulario de búsqueda de leyes y su resultado, con las mismas pausas e identificación que las votaciones. Si el resultado tiene más leyes de las que SILpy muestra en una página, el rango de fechas se parte en dos. Una ley ya guardada que deja de aparecer en la búsqueda se conserva hasta que la API la publica.

## Notas sobre la fuente

El importador registra en `datos/propios/notas.json` los problemas que detecta. Cada nota indica su tipo, el registro afectado y, si corresponde, el valor original.

| Tipo | Significado |
|---|---|
| `fecha_mal_formada` | Una fecha que no es válida. |
| `totales_no_coinciden` | Un total publicado de la votación no coincide con el recuento de votos individuales. |
| `menos_votos_que_miembros` | La votación tiene menos votos individuales que miembros con voto de la cámara (45 en el Senado, 80 en Diputados). Puede deberse a bancas vacantes; la fuente no lo aclara. |
| `legislador_repetido_en_votacion` | Un legislador figura más de una vez en la misma votación. |
| `voto_sin_legislador` | Un voto individual no identifica al legislador. |
| `legislador_solo_en_votaciones` | Ver la transformación 9. |
| `enlace_no_resuelto` | Ver la transformación 6. |
| `proyecto_sin_tramitaciones`, `proyecto_sin_adjuntos` | La API no devuelve ese detalle del proyecto. |
| `proyecto_sin_autores` | Proyecto de ley de iniciativa parlamentaria con votaciones en el período cuyos autores la API no publica. |
| `numero_ley_repetido_en_otro_periodo` | El número de una ley del período también figura en otra legislatura. |
| `numero_ley_ausente_en_historico` | Un número de ley del período no figura en el listado histórico. |
| `ley_del_periodo_fuera_de_listado` | Una ley sancionada dentro del período, según el histórico, no figura en el listado del período. |

Las notas con `"origen": "manual"` se escriben a mano y el importador las conserva.

## Totales de votación y mociones

La [auditoría](auditoria-datos.md) encontró 13 votaciones en las que la suma de los totales publicados no coincide con la cantidad de votos individuales. Al comparar categoría por categoría, el importador comprobó que en todas los totales publicados son correctos: la diferencia son los votos "MOCIÓN 1/2/3", que no tienen un total propio en la API. Por eso la comparación se hace por categoría y no por la suma.

## Votos y leyes de cada legislador

La ficha de cada legislador resume sus votos en las votaciones nominales del período sobre proyectos de ley (`proyecto.tipoProyecto` = `PROYECTO DE LEY`, o enlazadas a una ley sancionada en `_propio.idLeyes`) en cuya lista oficial figura (`votos.csv`), hayan llegado a ser ley o no. Cada categoría oficial se cuenta por separado, sin fusionar, y siempre con su denominador, por ejemplo "54 de 130 (41,5%)". La cantidad de AUSENTE de estas votaciones se muestra como una categoría más. La cifra de ausencias se calcula aparte (ver la sección siguiente).

No se incluyen las votaciones sobre otros tipos de expediente (resoluciones, declaraciones, pedidos de informe, acuerdos, designaciones y demás). Los senadores vitalicios no figuran en las listas de votación, así que su ficha no tiene votos.

Cada votación lleva el estado oficial del proyecto (`proyecto.estadoProyecto`), el de la última actualización de los datos y no el del día de la votación. En el período 2023-2028 los estados presentes son `PUBLICADO` (llegó a ser ley), `ARCHIVADO` y `EN TRAMITE`. Un proyecto en trámite aparece solo si ya tuvo al menos una votación nominal. La ficha filtra el resumen y el historial por estado (parámetro `?estado=` en la dirección), con un resumen calculado aparte para cada estado. Las votaciones enlazadas a una ley sancionada del período llevan a la votación dentro de la ficha de la ley; las demás, al expediente oficial en SILpy (`proyecto.appURL`). Una votación sobre un proyecto `PUBLICADO` no tiene ficha de ley porque su ley no figura entre las sancionadas del período, y también enlaza a SILpy.

El sentido de un voto depende de lo que se vota en cada trámite (`tramitacion.descripcionEtapa` y `resultadoTramite`). Un `NO` puede rechazar el proyecto, pero también una modificación de la otra cámara o una objeción del Poder Ejecutivo, y en ese caso mantiene el proyecto. Por eso cada voto se muestra con su trámite y su resultado oficial, y no se calcula una cifra única de proyectos apoyados. El único cálculo que cuenta votos a favor de alguien es [quiénes apoyaron al Ejecutivo](#quiénes-apoyaron-al-ejecutivo), limitado a las votaciones en que un `SI` acepta el pedido.

Las leyes de su autoría son las leyes sancionadas del período en cuyo proyecto figura entre los autores (`autores.json`, registros con `_propio.delPeriodo`).

Tienen ficha todos los legisladores del período, también los que ya no ejercen (`_propio.vigente = false`: no figuran en el listado de legisladores en ejercicio de la API). Su ficha lo indica.

## Expedientes presentados

La ficha de cada legislador cuenta los expedientes del período en que figura entre los autores (`expedientes.json`, de la consulta `legislador/{id}/expedientes`), por tipo oficial (`tipoProyecto`), sin fusionar tipos y en orden alfabético. Se incluyen los que ingresaron desde el inicio del período (`_propio.fechaIngreso`). De los proyectos de ley (`PROYECTO DE LEY`) muestra además cuántos hay en cada estado oficial (`estadoProyecto`), cada uno con su porcentaje sobre el total de sus proyectos de ley. La lista de esos proyectos, con fecha de ingreso, título, estado y enlace al expediente en SILpy, va en una página aparte de cada legislador. Los demás tipos se cuentan, pero no se listan.

La cantidad de expedientes no mide la calidad ni el esfuerzo de un legislador. Los pedidos de informe son control al Poder Ejecutivo, no producción de leyes. Un expediente con varios autores cuenta para cada uno, porque la API no distingue al autor principal. El estado es el de la última actualización, y muchos proyectos siguen en trámite. Por eso el sitio no hace un ranking de legisladores por cantidad de expedientes.

Los expedientes se descargan una vez por semana, los martes, con una consulta por legislador. Los demás días se usa la copia guardada.

### Proyectos de ley de cada legislador

Decisión de alcance (#184). La sección `/legisladores/#proyectos-presentados` reúne en una tabla por cámara las cifras de proyectos de ley de las fichas. El cálculo está en `sitio/src/lib/proyectosPorLegislador.js`.

- **Cifras.** Presentados, ya son ley (`PUBLICADO`), en trámite (`EN TRAMITE`) y archivados o retirados (`ARCHIVADO` y `RETIRADO`). Un estado nuevo de la API iría en "Otros estados", para que nada quede sin contar.
- **Legisladores.** Todos los del período, en ejercicio o no, incluidos los que no presentaron ninguno. Sin los senadores vitalicios.
- **Totales.** Un proyecto con varios autores cuenta para cada uno. El total de la cámara cuenta cada proyecto una sola vez, así que no es la suma de las filas. Las dos cámaras no se suman. A veces varios proyectos terminan en una sola ley, por eso esta cantidad de leyes puede diferir de la de Estadísticas, que cuenta una ley por número. El resumen por cámara y los diez legisladores con más proyectos convertidos en ley están también en Estadísticas, con las mismas cifras.
- **Orden.** Empieza por apellido y se puede ordenar por cualquier columna (`?orden=`). No es un ranking: no numera a nadie ni destaca a los primeros. La página avisa que la cantidad no mide productividad ni calidad y que no todos ejercieron todo el período.

Comprobación. Las pruebas comparan cada fila con la ficha y con un recuento directo de `expedientes.json`.

## Comisiones

La ficha de cada legislador lista las comisiones de las que figura como miembro en cada período parlamentario (`comisiones.json`, de las consultas `comision?idCamara={S|D}` y `comision/{id}/miembros/{idPeriodoParlamentario}`), de las dos cámaras y de todos los tipos que publica la API (`tipoComision`): permanentes, bicamerales, especiales, nacionales y frentes parlamentarios. Se agrupan por período parlamentario, del más reciente al más antiguo, y dentro de cada uno por tipo y por nombre oficial. El tipo se muestra sin el agregado `(A)` ni los espacios de más del texto oficial, que se conserva en los datos. Cada comisión enlaza a su página en SILpy (`appURL`).

**Cobertura verificada (octubre de 2026).** La API lista 47 comisiones en el Senado y 43 en Diputados. Para los cuatro períodos parlamentarios de 2023-2028 hay miembros en 31 a 34 comisiones del Senado y en 33 a 39 de Diputados, con 2.864 integraciones en total. Las comisiones creadas durante el período no tienen miembros en los años anteriores a su creación, y algunas comisiones bicamerales, nacionales y especiales no tienen miembros en ningún período. La cantidad de miembros por período coincide con la página de SILpy en las seis comisiones comparadas (Senado 5, 6 y 10; Diputados 33, 35 y 47), y en la comisión 33 coinciden también los nombres.

**Límites.** La API no publica el cargo de cada miembro dentro de la comisión (presidencia, vicepresidencia, secretaría): el único cargo que trae cada miembro es el de su bancada (`cargoBancada`), que no se usa aquí. La página de cada comisión en SILpy sí muestra la presidencia, la vicepresidencia y la secretaría, pero ese dato no está en la API, y el orden de la lista de la API no coincide con el de SILpy. Los dictámenes (`proyecto/{id}/dictamenes`) indican comisión, fecha y sentido, pero no quién los firmó ni cómo votó cada miembro. Por eso el sitio no muestra cargos ni calcula indicadores del trabajo en comisiones. El campo propio `_propio.orden` es solo la posición en la lista de la API. En Diputados, la entrada `COMISIONES ESPECIALES` no dice a qué comisión especial corresponde: se muestra con esa aclaración. `esComisionActiva` es el valor del día de la descarga, no del período parlamentario.

Los períodos parlamentarios ya terminados no se vuelven a descargar (se reutiliza la copia guardada). El período en curso se reutiliza en la sincronización diaria y se descarga de nuevo en la completa de los domingos.

## Ausencias en votaciones nominales

La API no publica listas de presencia en las sesiones ([auditoría](auditoria-datos.md), sección 7). Lo único disponible es la categoría `AUSENTE` de cada votación nominal, que indica que el legislador no registró su voto en ese momento, aunque pudiera estar en la sesión. Por eso la métrica se llama siempre **ausencias en votaciones nominales**, cuenta votaciones y no días, y nunca se presenta como asistencia, faltas o inasistencias.

Decisión de alcance (#29). La cifra de cada ficha es la cantidad de votaciones nominales del período en que el legislador figura como `AUSENTE` (`votos.csv`, `sentidoVotacion`), sobre **todas** las votaciones nominales en cuya lista oficial figura, de cualquier tipo de expediente (proyectos de ley, resoluciones, declaraciones, elección de autoridades y demás). Se eligió este total, y no solo el de proyectos de ley, porque lo que se mide es si estaba registrado para votar, sin importar qué se votaba. La lista de cada votación incluye solo a quienes ocupaban el cargo ese día (80 en Diputados y 45 en el Senado, salvo las votaciones con menos votos señaladas en las observaciones), así que el total equivale a las votaciones de su cámara mientras ejercía el cargo. Este total es mayor que el del resumen de votos, que cuenta solo proyectos de ley. Ejemplo del período 2023-2028, un diputado que ejerció todo el período figura en 865 votaciones nominales, 793 de ellas sobre proyectos de ley.

La ficha muestra la cantidad con su denominador y su porcentaje, por ejemplo "23 de 96 (24%)", y la lista de las votaciones en que figura como `AUSENTE`, de la más reciente a la más antigua, con la fecha (`tramitacion.fechaTramite`), el número y el tipo de sesión (`tramitacion.idSesion.numeroSesion` y `tipoSesion`) y el expediente (`proyecto.expedienteCamara`), con enlace a la votación oficial en SILpy (`appURL`). Los senadores vitalicios no figuran en las listas de votación, así que no tienen esta cifra.

El Senado publica muchas menos votaciones nominales que Diputados, así que las cifras de las dos cámaras no se comparan directamente. La API no informa si un legislador `AUSENTE` tenía permiso o licencia. La vista comparativa (sección siguiente) usa este mismo cálculo.

### Listas de más veces "AUSENTE" y más veces "presente" al votar

Decisión de alcance (#57). La página `/rankings/` muestra, además de la lista de más "rebeldes", la de más veces "AUSENTE" al votar. Por cámara, los **10** legisladores con mayor porcentaje de votaciones en que figuran como `AUSENTE` sobre las votaciones nominales de su lista, con la misma cifra de la ficha y de la vista comparativa (`ausencias`, sin recalcular), el numerador, el denominador, la foto, el partido y el enlace a su ficha. El cálculo está en `sitio/src/lib/rankings.js` (`masAusentes`).

- **Mínimo.** Entran solo quienes figuran en al menos **100 votaciones nominales** (50 hasta #160), para que no encabecen las listas suplentes o reemplazos con pocas votaciones. Al 21/12/2026 deja fuera a 9 senadores y 2 diputados. Con 50 o con 100, los diez primeros de cada cámara son los mismos en la de más veces "AUSENTE"; en la de más veces "presente", en el Senado, con 50 encabezarían la lista dos personas que figuran en 60 y 62 votaciones.
- **Orden.** El mismo de la lista de más "rebeldes" (`masAltos`), de mayor a menor porcentaje; a igual porcentaje, primero quien figura en más votaciones y, después, por apellido. Incluye a quienes ya no ejercen, señalados como tales. Debajo de cada lista se informa cuántos figuran en menos votaciones que el mínimo.
- **Notas.** La página aclara que la fuente no dice el motivo de cada ausencia (licencias, representaciones oficiales o salir del recinto cuentan igual) y que `AUSENTE` en una votación no es lo mismo que no ir a la sesión. Sin "faltas" ni "inasistencias".
- **Más veces "presente" (#160).** Debajo de la anterior, los 10 de cada cámara que menos figuran como `AUSENTE`, con el mismo mínimo, denominador y orden de desempate. La cifra es el complemento: votaciones en que no figura como `AUSENTE` ÷ votaciones en cuya lista figura (`masPresentes`). `NO VOTA` no es `AUSENTE` y cuenta en ese porcentaje. No mide la presencia en la sesión.
- **Anillo de participación.** En las dos listas, el borde de cada foto muestra las partes de sus votaciones en que votó, figura como `NO VOTA` (tono más suave) y figura como `AUSENTE` (`participacion`). Las cifras van siempre escritas al lado.
- **Portada.** Estas listas no van en la portada.
- **Título (#190).** "Más veces "AUSENTE" al votar" y "Más veces "presente" al votar". Hablan de cada votación y no de la sesión. `AUSENTE` es la palabra del registro oficial. "Presente" es propia, va entre comillas y la página la define: no figura como `AUSENTE` en esa votación. Antes eran más "ausentes" y más "presentes". La página aclara junto al título que solo cuenta votaciones nominales, las únicas con el voto de cada legislador publicado. Las direcciones (`#mas-ausentes` y `#mas-presentes`) no cambiaron.

## Sesiones de Diputados y quórum

Decisión de alcance (#185). `/sesiones-sin-quorum/` (`lib/sesiones.js`) usa `sesiones-diputados.json`, que arma `importador/diputados.py` con las páginas de [Sesión Digital](https://diputados.gov.py/sesiones/sesion-digital), en el sitio de la Cámara de Diputados. La API no registra el quórum.

- **Lectura.** Los dos listados (año en curso y años anteriores) enlazan una página por sesión. Se guardan el título, las horas, el texto del primer control de quórum y el del cierre, sin cambios salvo los rótulos de columna que los cortan. En cada sincronización se piden los listados, las sesiones nuevas y las de los últimos 15 días. Una sesión guardada no se borra. Si la fuente falla, quedan las guardadas y un aviso; si una sesión se levanta por un motivo que el importador no reconoce, también se avisa.
- **Estados** (`_propio.estado`, dato propio). "Sin quórum al inicio": el primer control dice que no reúne o no registra quórum. "Levantada por falta de quórum": comenzó y más adelante el texto dice que no hay quórum y que se levanta la sesión. "Ninguna de las dos": lo demás, incluidas las sesiones con un control intermedio sin quórum que continuaron.
- **Presentación.** Ordinarias y extraordinarias van aparte. En las ordinarias sin quórum al inicio se indica si ese día hubo una extraordinaria que sí comenzó, porque un titular sin ese dato daría a entender que no se sesionó. No se nombran personas ni partidos.
- **Cobertura.** Desde el 22/01/2025, la sesión más antigua que enlaza la fuente. Se probaron además las direcciones de los martes anteriores del período, con los dos formatos de código que usó la fuente (`250520SO` y `250513-SO`), y no existen. Un enlace con un código distinto genera un aviso, para no omitir sesiones. No incluye la sesión preparatoria ni la Comisión Permanente. El Senado no publica un control equivalente; lo que dicen sus actas está en `/asistencia-senado/` (sección siguiente).
- **Verificación (24/12/2026).** Se leyó el texto oficial de las 29 sesiones sin quórum al inicio y de las 75 levantadas. Las 8 planillas de asistencia legibles de las primeras muestran 40 presentes o menos.
- **Planillas de asistencia.** Esta página no las usa. Tienen su propia página y sus propios criterios (sección siguiente).

## Asistencia a las sesiones de Diputados

Decisión de alcance (#200). `/asistencia-diputados/` (`lib/asistencia.js`) usa `datos/propios/asistencia-diputados.json`, una lectura propia de las planillas en PDF de Sesión Digital. El lector es `laboratorio/asistencia.py`, en la rama `laboratorio`. Corre cada lunes (`.github/workflows/laboratorio-diputados.yml`), y el resultado se copia a `main` si pasa las pruebas.

- **Qué planillas se usan.** Las que son de esa sesión, nombran a los 80 diputados, coinciden con sus propios totales y permiten unir cada nombre a un solo diputado. Se descarta la que da por ausente a alguien que votó en esa sesión y la que repite la de otra. Las sesiones sin planilla utilizable figuran con su motivo. No se deduce la asistencia de nadie.
- **Presente** es quien figura registrado, aunque después se haya retirado. La planilla no dice el motivo de una ausencia.
- **Dos grupos.** Las sesiones que comenzaron y las que no, por falta de quórum, nunca se suman. Quórum: 41 de 80 (Constitución, artículo 185).
- **Listas.** Porcentaje sobre las sesiones del grupo en que figura cada diputado, con un mínimo de la mitad de esas sesiones. Los empates van por orden alfabético.
- **Relación con AUSENTE al votar.** Son medidas distintas: en las 18 sesiones de 2026 con planilla legible y votaciones nominales de la primera revisión, 2.119 de las 3.267 marcas AUSENTE corresponden a diputados que la planilla del mismo día da por presentes. Por eso Rankings solo enlaza la página, sin sumar una lista de asistencia.
- **Verificación (25/12/2026).** Las 98 planillas usadas se leyeron también con otro programa: 97 coinciden nombre por nombre y en la restante el error era de la segunda lectura.

## Asistencia a las sesiones del Senado

`/asistencia-senado/` (#223) usa `datos/propios/asistencia-senado.json`, una lectura propia de las actas que publica SILpy en la página de cada sesión. El lector es `laboratorio/asistencia_senado.py`, en la rama `laboratorio`, y corre en la misma tarea de los lunes. Comparte página, cálculo y criterios de las listas con Diputados, pero las cámaras nunca se suman ni se comparan.

- **Presente** es quien el acta nombra al empezar, incluido quien preside. No dice quién llegó después ni quién se retiró.
- **Ausente** es quien el acta nombra como tal. No se deduce: a quien no figura en ninguna lista no se lo cuenta en esa sesión, y tampoco a quien figura en las dos.
- **Nombres.** Cada uno se une a un senador solo si todas sus palabras son de esa única persona. Los demás quedan en `sinUnir`.
- **Qué actas se usan.** Las que dicen la fecha de la sesión. Las demás figuran en la página con su motivo.
- **Verificación (01/01/2027).** De 210 sesiones, 201 tienen un acta que se puede usar: 8 no tienen acta publicada y 1 enlaza la de otra fecha. De las 922 ausencias, solo una no dice «con aviso», y ninguna es de alguien que figure votando en esa sesión en los datos abiertos. 2 actas traen un nombre sin unir y otras 2 ponen a alguien en las dos listas.
- **Quórum.** 23 de 45 (Constitución, artículo 185).
- **Colores.** Los dos gráficos de asistencia y los cuadros de sesiones usan los mismos tres (`--color-sesion-*`): no comenzó por falta de quórum, comenzó y se levantó después por esa razón, y ninguna de las dos. En el Senado las que no comenzaron van con un punto en su fecha y no con una columna, porque no hay lista de presentes. No entran en los porcentajes.
- **Levantadas por falta de quórum (#201).** Cuenta la sesión si un mismo párrafo del acta nombra la falta de quórum y el levantamiento. Una mención suelta del quórum no alcanza. Se guardan la hora y el texto del acta. El acta no dice quiénes se retiraron.
- **Las que no llegaron a comenzar.** SILpy solo registra sesiones que comenzaron. `noComenzaron` reúne las ordinarias que el acta o el Diario de Sesiones de la extraordinaria de ese día menciona como no realizadas, revisadas a mano. No es una lista completa. Un miércoles con extraordinaria y sin ordinaria no alcanza para incluirlo. El lector avisa cuando un acta nueva puede mencionar otra.
- **Verificación del quórum (02/01/2027).** 78 de las 201 actas lo dicen. Las actas que nombran el quórum sin decirlo se leyeron una por una. De las 68 con una hora de cierre en el Diario de Sesiones, 65 coinciden. En las otras 3 (26/03/2025, 23/04/2025 y 28/05/2025) se muestra la del acta.

## Salarios de los legisladores

Decisión de alcance (#52). La ficha de cada legislador (`lib/salarios.js`, `components/SalarioLegislador.astro`) usa `datos/propios/salarios.json`, una lectura propia de las nóminas mensuales en PDF que cada cámara publica por la Ley 5189/2014. El lector es `laboratorio/salarios.py`, en la rama `laboratorio`. El resultado se copia a `main` cada lunes (`.github/workflows/laboratorio-diputados.yml`) si pasa las pruebas.

- **Por mes.** Objetos del gasto 112 (dieta) y 113 (gastos de representación), columna "presupuestado", de la última nómina con monto devengado y sin pagos de otro mes.
- **Acumulado.** La suma de esos dos conceptos en todas las nóminas publicadas desde julio de 2023, con los pagos de otro mes. No cuenta las filas con devengado 0. No se estiman los meses sin nómina o con nómina incompleta: la ficha los nombra.
- **Aparte, sin sumar.** Aguinaldo (114), bonificación por responsabilidad (133), otros gastos del personal (199) y pasajes y viáticos (232).
- **No es el sueldo neto.** La nómina no explica la diferencia entre "presupuestado" y "devengado"; la ficha muestra los dos.
- **Datos personales.** Los PDF incluyen a todo el personal y no se guardan. Solo quedan, de cada legislador, el mes, el concepto y los montos.
- **Verificación (26/12/2026).** Una segunda lectura de las 79 nóminas coincide en 10.082 de los 10.083 registros. El restante, un renglón que la segunda lectura cortó, se comprobó en el PDF: el monto presupuestado es el guardado.
- **Las cámaras no se suman ni se comparan.**

## Viajes oficiales de los legisladores

Decisión de alcance (#199). `/viajes/` (`lib/viajes.js`, `lib/viajesGraficos.js`) y la ficha de cada legislador (`components/ViajesLegislador.astro`) usan `datos/propios/viajes.json`, una lectura propia de las listas de transparencia de cada cámara. El lector es `laboratorio/viajes.py`, en la rama `laboratorio`. El resultado se copia a `main` cada lunes (`.github/workflows/viajes.yml`) si pasa las pruebas.

- **Unidad.** Un legislador en un viaje. No cuentan los no realizados, los repetidos (misma persona, fecha y país) ni los que no nombran a los legisladores.
- **Motivo.** Se clasifica por las palabras de la lista (`motivoDe`). El color es el motivo, nunca el partido.
- **Página.** Las cámaras van por separado: no se suman ni se comparan.
- **Ficha.** Se juntan los registros de la persona en las dos listas. El mismo viaje en ambas cuenta una vez (`mismoViaje`): mismo país, mismo motivo y fecha de Diputados entre la salida y 15 días después del regreso, porque esa lista a veces lleva la fecha del informe. Si las dos fechas tienen el año mal escrito, se comparan el día y el mes.
- **Países.** Un viaje a dos países cuenta en los dos. Un país nuevo se agrega a `PAISES`: una prueba avisa.
- **Mapa.** La distancia a Asunción es la real; la dirección, aproximada.
- **Fechas.** Las que no pueden ser se conservan, señaladas con `fechaDudosa`.
- **Nombres.** El que no se puede unir con seguridad a un legislador no se cuenta (#215).

## Más votaciones de Diputados

Decisión de alcance (#195). `/votaciones/` y las fichas de las leyes muestran, aparte, las votaciones de las planillas de Sesión Digital que no están en los datos abiertos. El lector es `laboratorio/votaciones.py`, en la rama `laboratorio`; el resultado se copia a `main` cada lunes si pasa las pruebas: `datos/propios/votaciones-diputados.json`.

- **Otra fuente.** No entra en rankings, porcentajes, gráficos ni en la API pública, porque no nombra a los ausentes y no siempre coincide con los datos abiertos.
- **Planillas.** Se usan las que cuadran con los totales que declaran y cuyos nombres corresponden, cada uno, a un único diputado. Las demás quedan en `excluidas`, con su motivo.
- **Cuáles se muestran** (`lib/masVotaciones.js`). Sin `enApi`, sin controles de quórum y sin las que ya llegaron a `votaciones.json` o a `votaciones-silpy.json`: misma fecha y votos idénticos, o el mismo proyecto con hasta un 25 % de votos distintos. Se compara también al compilar, porque la copia oficial se actualiza todos los días y esta lectura, cada semana.
- **En la ficha de una ley.** Solo las votaciones que tratan de ese proyecto y de ningún otro.
- **Porcentajes.** Sobre quienes votaron según la planilla.
- **Senado.** Su página de sesiones no enlaza planillas de votación (revisado el 26/12/2026).

## Palabras de los debates

Decisión de alcance (#194, #198, #204). `/debate/` (Diputados), `/debate/senado/`, la portada y `/partidos/` usan el Diario de Sesiones de cada cámara, siempre por separado. Los lectores son `laboratorio/debates.py` y `laboratorio/palabras.py`, para Diputados, y `laboratorio/debates_senado.py`, en la rama `laboratorio`. El resultado se copia a `main` cada lunes (`.github/workflows/laboratorio-diputados.yml`) si pasa las pruebas, siempre de a dos: `datos/propios/debates/` con `palabras-diputados.json`, y `datos/propios/debates-senado/` con `palabras-senado.json`.

- **Unidad.** Las palabras dichas por diputados. La conducción, la Secretaría y los invitados no cuentan.
- **Palabras distintivas** (`lib/palabras.js`). Razón de probabilidades logarítmica con prior de Dirichlet informativo (Monroe, Colaresi y Quinn, 2008): z mayor que 1,96, al menos 10 usos y 1,5 veces más que el resto. En un partido, usadas por dos diputados o más; en un diputado, en tres sesiones o más. Mínimos para comparar: 20.000 palabras por partido y 5.000 por diputado.
- **Nubes** (`lib/nube.js`). Se dibujan al compilar. El área de cada palabra crece con sus usos. Los nombres de pila sueltos no se muestran, porque a veces son de personas privadas.
- **Buscador** (`lib/debates.js`, `lib/buscadorDebates.js`). El índice y el texto se reparten al compilar en archivos chicos, sin servidor; el navegador descarga solo los que necesita. Van con `noindex`: los buscadores no los muestran.
- **Diarios retirados** (#251). Si la Cámara quita un diario de su lista, se conserva mientras su PDF siga publicado, con `retirado` (el día en que se notó), y el buscador lo avisa en cada resultado. Se quita si el PDF deja de existir o si la lista trae otra versión del mismo diario.
- **Por partido.** Porcentaje de intervenciones de sus diputados en que aparece lo buscado, para que no pese cuántos diputados tiene.
- **Sin interpretación.** No se clasifica a nadie a favor o en contra ni se resume lo que dijo.
- **Senado** (#204). Los diarios se toman de SILpy, en Word y sin páginas: el buscador enlaza a la sesión. Se publican unos dos meses después y la página muestra qué parte de las sesiones lo tiene. Quien habla como presidente de una comisión queda sin atribuir, porque el diario no da su nombre.

## Audios y videos de las sesiones

Decisión de alcance (#196, #197, #236). Van al final de `/debate/`. Son enlaces a las grabaciones oficiales; el sitio no copia ninguna ni inserta el reproductor de YouTube. El cálculo está en `lib/grabaciones.js` y los lectores, en `laboratorio/` (rama `laboratorio`): `audios.py`, `videos.py` y `videos_diputados.py`.

- **Audios de Diputados.** Sesión Digital, desde enero de 2025. El orador se une a un diputado si hay una única opción; si el nombre del archivo lo contradice, queda sin unir. Un enlace que no responde no se ofrece.
- **Videos de Diputados.** El título del canal TV Cámara no dice qué sesión es: se unen por horario. La transmisión y la sesión tienen que coincidir al menos 10 minutos, o la mitad de la sesión si duró menos de 20. Sin hora de cierre, vale la transmisión que estaba en el aire al abrir la sesión.
- **Horario de Diputados.** Desde 2025, Sesión Digital; antes, la hora que anota el Diario de Sesiones. No se usa la apertura de SILpy, que muchas veces es la hora de la convocatoria.
- **Videos del Senado.** El título lleva fecha, tipo y número, y tienen que coincidir con el listado de sesiones de SILpy, las votaciones o las tramitaciones. Los demás se listan aparte.
- **Qué se votó.** Votaciones nominales de los datos abiertos: en el Senado, por número de sesión; en Diputados, por fecha y tipo. Con dos sesiones del mismo tipo el mismo día no se muestran, porque no se sabe a cuál corresponden. En Diputados se suman los proyectos de "Más votaciones" (#195), por código de sesión.
- **Renovación.** YouTube pide renovar o borrar estos datos a los 30 días. Los lee cada lunes `.github/workflows/laboratorio-diputados.yml` (#255), con la clave de la API en un secreto de GitHub.

## Declaraciones juradas de bienes

Decisión de alcance (#46). `/declaraciones-juradas/` y la ficha de cada legislador (`lib/declaraciones.js`, `components/DeclaracionesLegislador.astro`) usan `datos/propios/declaraciones.json`, una lectura propia del portal de la Contraloría. El lector es `laboratorio/declaraciones.py`, en la rama `laboratorio`. El portal no contesta a los servidores de GitHub: se lee los domingos desde una computadora y `.github/workflows/laboratorio-diputados.yml` copia el resultado a `main` cada lunes, si pasa las pruebas.

- **Qué se guarda.** Fecha, motivo, cargo, institución y número de cada documento. Ni bienes, ni montos, ni familiares, ni cédulas. No hay comparaciones ni rankings de patrimonio.
- **Identidad.** El nombre no contradice al de la API y el documento dice que la persona ocupa un cargo electivo en el Congreso. Si dos personas cumplen, no se guarda ninguna y se avisa.
- **A mano.** Las excepciones están en `A_MANO`, con su fundamento, y llevan `aMano`: el nombre completo es idéntico, se presentó al asumir, en julio de 2023, y los demás datos del cargo coinciden.
- **Alcance.** Las cargadas en el sistema del portal desde el 30/06/2023. Las escaneadas no se enlazan porque muestran más datos personales.
- **Porcentajes.** Sobre los legisladores en ejercicio de cada cámara, sin vitalicios. El año es el de la última declaración.
- **Ausencia.** No encontrar una declaración no prueba que no se haya presentado.

## NO VOTA y abstenciones en votaciones nominales

Decisión de alcance (#38). Además de las ausencias, la ficha muestra otras dos cifras con **el mismo denominador**, todas las votaciones nominales del período en cuya lista oficial figura, de cualquier tipo de expediente.

- **`NO VOTA`**. Votaciones en que figura con `sentidoVotacion` = `NO VOTA`, es decir, en la lista de la votación sin emitir voto. En el período 2023-2028 esta categoría aparece solo en el Senado.
- **`ABSTENCIÓN/BLANCO`**. Votaciones en que figura con `sentidoVotacion` = `ABSTENCIÓN/BLANCO`, un voto oficial de abstención o en blanco.

Las tres categorías (`AUSENTE`, `NO VOTA` y `ABSTENCIÓN/BLANCO`) significan cosas distintas, así que se muestran siempre por separado y nunca se suman en un índice de "participación". Cada cifra lleva su numerador, su denominador y su porcentaje con la fórmula

> cifra = votaciones en que figura con la categoría ÷ votaciones nominales en cuya lista figura × 100

Estas cifras usan un denominador distinto del resumen de votos de la ficha, que cuenta solo proyectos de ley, por eso pueden no coincidir con el `NO VOTA` y la `ABSTENCIÓN/BLANCO` de ese resumen.

**Vista comparativa** (`/legisladores/votaciones-nominales/`). Una tabla por cámara con los legisladores del período vigente que figuran en al menos una votación nominal, en ejercicio o no, con las tres cifras por separado. Por defecto se ordena por cámara y apellido, y se puede ordenar por cualquiera de las cifras, de mayor a menor porcentaje (parámetro `?orden=` con `ausencias`, `no-vota` o `abstencion`). Los títulos son neutrales y no hay posiciones, puestos ni calificativos. Las cámaras no se mezclan porque el Senado publica muchas menos votaciones nominales que Diputados.

**Descarga.** La misma tabla se publica en la página de datos abiertos, generada en cada compilación del sitio (`/datos/calculados/{período}/votaciones-nominales-por-legislador.csv` y `.json`), con las columnas `periodo`, `camara`, `slug`, `idLegislador`, `nombre`, `vigente`, `votacionesEnSuLista` (el denominador), `ausente`, `noVota` y `abstencionBlanco` (cantidades) y `porcentajeAusente`, `porcentajeNoVota` y `porcentajeAbstencionBlanco` (porcentaje con un decimal). Es un cálculo propio, no un dato oficial, y no se guarda en `datos/`.

## Votos distintos a la mayoría de su bancada o de su partido

Decisión de alcance (#39). La ficha muestra dos cifras separadas, en cuántas votaciones nominales el legislador votó distinto a la mayoría de su **bancada** y, aparte, de su **partido**, sobre todas las votaciones nominales del período en cuya lista oficial figura, de cualquier tipo de expediente (el mismo universo que las ausencias).

- **Voto emitido.** Toda categoría oficial salvo `AUSENTE` y `NO VOTA`, es decir `SI`, `NO`, `ABSTENCIÓN/BLANCO` y, en las 13 votaciones entre propuestas alternativas del período, `MOCIÓN 1`, `MOCIÓN 2` y `MOCIÓN 3`. Las mociones no estaban previstas en el Issue; se cuentan como votos emitidos porque son la elección del legislador en esa votación.
- **Grupo.** Bancada = `bancada` del legislador en `legisladores.json`; partido = `partidoPolitico`. Son los textos oficiales del período, sin fecha. Cada votación es de una sola cámara, así que el grupo reúne a sus miembros de esa cámara. Dentro de cada cámara cada partido tiene un único texto oficial en 2023-2028, por eso el cálculo por partido da lo mismo con o sin la tabla de partidos unificados (#42), y no depende de ella. Los legisladores con `bancada` vacía (10 en el período) no tienen cifra de bancada y no forman parte de la mayoría de ninguna.
- **Mayoría del grupo.** En cada votación, la categoría con más votos entre los votos emitidos de los miembros del grupo, incluido el del propio legislador.
- **Votación comparable.** El legislador emitió voto y el grupo tuvo mayoría. Quedan fuera, y se cuentan aparte en la ficha, los **empates** (dos o más categorías empatan en el primer lugar) y las votaciones en que fue el **único votante** del grupo, porque la mayoría sería su propio voto. Esto último lo decidió el proyecto al acordar el alcance; sin esa regla, un partido de un solo legislador en su cámara aparecería con 0% de votos distintos sin haber podido diferir. Por la misma definición, cuando en un grupo votan solo dos y difieren, es un empate, así que un voto distinto solo aparece cuando votan tres o más miembros del grupo.

> votos distintos = votaciones en que su voto difiere de la mayoría del grupo ÷ votaciones comparables × 100

La ficha muestra cada cifra con su denominador y la lista de las votaciones en que votó distinto a una u otra mayoría, de la más reciente a la más antigua, con la fecha (`tramitacion.fechaTramite`), el expediente con enlace a la votación oficial en SILpy (`appURL`), la etapa (`tramitacion.descripcionEtapa`), su voto y la mayoría de cada grupo (o "Empate" o "Único votante" cuando esa comparación no cuenta). Votar distinto no se presenta como bueno ni malo, y el sentido de cada voto depende del trámite.

La **vista comparativa** agrega dos columnas, "Votos distintos a la mayoría de su bancada" y "de su partido", y se puede ordenar por ellas (`?orden=bancada` o `?orden=partido`); quien no tiene votaciones comparables queda al final. La **tabla descargable** agrega las columnas `bancada` y `partido` (textos oficiales), `votacionesComparablesBancada` y `votacionesComparablesPartido` (denominadores), `distintasBancada` y `distintasPartido` (cantidades) y `porcentajeDistintasBancada` y `porcentajeDistintasPartido` (un decimal), vacías cuando no hay votaciones comparables.

Comprobación. Las pruebas recalculan a mano 12 votaciones de 3 bancadas a partir de `votos.csv` y `legisladores.json`, además de casos sintéticos de mayoría, empate, único votante y mociones.

### Cuadro de más "rebeldes"

Decisión de alcance (#54). La lista Más "rebeldes" muestra, por cámara, los **10** legisladores con mayor porcentaje de votos distintos a la mayoría de su **partido**, con la misma cifra de la vista comparativa (`mayoriaPartido`, sin recalcular), el numerador, el denominador y el enlace a su ficha. El cálculo está en `sitio/src/lib/votosDistintos.js`, con el orden común de `sitio/src/lib/rankings.js` (`masAltos`).

Desde #57 la lista está en la página `/rankings/`, junto a la de más veces "AUSENTE" al votar. Su dirección anterior, `/legisladores/votos-distintos-al-partido/`, redirige a `/rankings/` con una redirección permanente (`sitio/public/_redirects`, que la compilación comprueba con `redireccionesPermanentes` de `lib/rutas.js`), y la entrada "Votos distintos" salió del menú. La entrada "Rankings" lleva a `/rankings/` y también queda marcada en la tabla de votaciones nominales por legislador, que sigue en su dirección y se enlaza desde la página.

- **Mínimo.** Entran solo quienes tienen al menos **50 votaciones comparables** con la mayoría de su partido, para que un porcentaje alto sobre muy pocas votaciones no encabece la lista. En 2023-2028 los diez primeros de cada cámara son los mismos con un mínimo de 20 o de 50; el mínimo deja fuera sobre todo a suplentes y reemplazos con pocas votaciones.
- **Orden.** De mayor a menor porcentaje; a igual porcentaje, primero quien tiene más votaciones comparables y, después, por apellido. Incluye a quienes ya no ejercen, señalados como tales.
- **Solo por partido.** No hay cuadro por bancada; la vista comparativa se puede ordenar por bancada (`?orden=bancada`) y el cuadro la enlaza.
- **Sin votaciones comparables.** Debajo de cada cuadro se nombra, con enlace a su ficha, a quienes tienen partido registrado y ninguna votación comparable, porque en todas las que votaron fueron los únicos de su partido en emitir voto en su cámara. En 2023-2028 son 5 senadores y 5 diputados, y según la API todos están también solos en su bancada (o, en el caso del PEN en el Senado, compartieron bancada con alguien que los reemplazó y nunca votaron juntos), así que la comparación por bancada tampoco aplica. Aparte se informa cuántos tienen entre 1 y 49 votaciones comparables y, si los hubiera, cuántos no tienen partido registrado.
- **Presentación.** Una lista por cámara con el número de orden, la foto oficial (si la hay), el nombre con enlace a la ficha, el partido (texto oficial) y, a la derecha, el porcentaje con el numerador y el denominador (`ListaRanking.astro`, la misma de la lista de más veces "AUSENTE" al votar).
- **Portada.** El bloque Más "rebeldes" va primero entre las vistas de análisis (#92) y muestra los **5** primeros de cada cámara con la misma lista, senadores a la izquierda y diputados a la derecha, con los puestos alineados por fila, y el enlace a `/rankings/`. Es la única vista previa de la portada con nombres de personas. La tabla de votaciones nominales por legislador no tiene tarjeta en la portada.
- **Título.** Más "rebeldes", con la palabra entre comillas porque es un apodo y no una calificación del sitio, y debajo una línea descriptiva ("Legisladores que más veces votaron distinto a la mayoría de su partido"). Ningún otro texto califica el voto.

### Unidad de voto en cada partido

Decisión de alcance (#176). La sección "Unidad de voto en cada partido" de `/partidos/` muestra, con un cuadro por cámara, cuántos votos emitidos por los legisladores de cada partido coincidieron con la mayoría del partido. El cálculo está en `sitio/src/lib/unidadDeVoto.js`.

> votos iguales a la mayoría de su partido ÷ votos emitidos por el partido en las votaciones que cuentan × 100

- **Votaciones.** Todas las nominales del período, con la misma mayoría que #39 (`mayoriasDelPeriodo`). Los empates quedan fuera. Muchas son casi unánimes, y la página avisa que por eso los porcentajes son altos.
- **Al menos tres votantes** (`MINIMO_VOTANTES`). Con dos, si difieren hay empate, así que la cifra solo podría dar 100%. Las cifras por legislador (#39) sí incluyen las votaciones con dos votantes, y por eso su suma puede diferir un poco.
- **Todos los partidos.** Los que emitieron votos en una cámara y nunca llegaron a tres votantes se nombran sin cifra al pie de su cuadro.
- **Orden.** De más a menos legisladores en ejercicio, no por la cifra. Sin calificativos y sin sumar cámaras.
- **Partido.** El que la API registra para el período, sin fecha.

Comprobación. Las pruebas recalculan las cifras desde `votos.csv` y las comparan con la suma de las cifras por legislador, descontadas las votaciones con dos votantes.

## Coincidencia de votos entre partidos y entre bancadas

Decisión de alcance (#43). La página `/coincidencia-de-votos/` muestra qué tan seguido tuvieron la misma posición dos partidos o dos bancadas en las votaciones nominales.

- **Votaciones.** Las nominales del período sobre un proyecto de ley, las mismas del historial de votos de la ficha (#28): 211 en la Cámara de Senadores y 793 en la de Diputados en 2023-2028. Sin filtro por estado del proyecto.
- **Posición de un grupo en una votación.** La misma mayoría que en los votos distintos a la mayoría (#39, `mayoriaDe`). Es la categoría con más votos entre los votos emitidos de sus miembros (`SI`, `NO`, `ABSTENCIÓN/BLANCO` y, si las hay, `MOCIÓN 1`, `MOCIÓN 2` o `MOCIÓN 3`). `AUSENTE` y `NO VOTA` no son votos emitidos. Si ningún miembro emitió voto, el grupo no tiene posición. A diferencia de #39, un grupo en que votó una sola persona sí tiene posición, que es su voto, porque aquí no se compara a esa persona consigo misma sino con otro grupo.
- **Empate.** Si dos o más categorías empatan en el primer lugar, el grupo no tiene posición en esa votación, y esa votación no cuenta para ninguno de sus pares. La página dice en cuántas votaciones tuvo posición cada grupo y en cuántas empató.
- **Grupos.** Partido = partido unificado (#42), con el texto oficial de cada cámara a la vista. Bancada = texto oficial de `bancada`, dentro de su cámara. Los legisladores con `bancada` vacía no forman parte de ninguna bancada. Partido y bancada son los que la API registra para el período, sin fecha.
- **Cámaras.** Cada votación es de una sola cámara, así que cada cifra se calcula dentro de una cámara y nunca se suman senadores y diputados. En la vista por partido, cada fila tiene una columna por cámara, cada una con su propia cifra (lado a lado). Si alguno de los dos partidos no tiene legisladores en una cámara, esa celda lo dice. Las bancadas solo se comparan con las de su cámara.

> coincidencia = votaciones en que los dos grupos tuvieron la misma posición ÷ votaciones en que los dos tuvieron posición × 100

- **Umbral.** Con menos de 20 votaciones en común no se muestra el porcentaje, solo las cantidades, porque una sola votación lo movería mucho. Esos pares van al final de la lista. En 2023-2028 quedan bajo el umbral algunos pares de bancadas del Senado con pocos miembros.
- **Orden.** Se elige un partido o una bancada en un menú (parámetro `?grupo=`, con `partido-{partidoUnificado}` o `bancada-{cámara}-{slug de la bancada}`) y se ven los demás grupos de mayor a menor porcentaje. En la vista por partido se ordena por la mayor de las cifras de las dos cámaras. Sin JavaScript se ven todos los grupos, cada uno con su ancla.
- **Cuadro de todos los pares.** Arriba de la página, un cuadro por cámara con todos los partidos de esa cámara en filas y columnas (la diagonal queda vacía). Cada celda lleva el porcentaje y las cantidades, con un sombreado de un solo tono en cinco niveles (`--color-cuadro-1` a `--color-cuadro-5` de `tokens.css`, los mismos azules del mapa). Desde #93 los niveles se reparten por igual entre el menor y el mayor porcentaje de cada cuadro (`escalaDelCuadro` y `nivelDe` en `lib/coincidencia.js`), porque con un sombreado proporcional al porcentaje casi no se veían diferencias: los porcentajes están cerca entre sí. Una leyenda debajo del cuadro muestra los cinco tonos y el porcentaje menor y mayor. No se usan colores como verde y rojo, que califican. Las celdas bajo el umbral no llevan sombreado. Para las bancadas no hay cuadro, porque en el Senado son más de 20 y no se lee en el celular; se consultan con el menú.
- **Orden de los grupos.** De más a menos legisladores en ejercicio (`_propio.vigente`), y a igualdad por nombre. En cada cuadro y en las bancadas se cuentan los de esa cámara; en el menú de partidos, los del Congreso. Es solo un orden y no cambia ninguna cifra. Cada cuadro muestra la cantidad junto al nombre.
- **Vista previa en la portada.** Bloque "¿Qué partidos votan igual?", después de los más "rebeldes" (#92). Solo partidos, sin bancadas, que están en la página completa. Las dos cámaras lado a lado, con un solo selector de partido. Para cada cámara, el gráfico del partido elegido y el par de partidos con más coincidencia y el de menos, solo entre los pares que alcanzan el umbral (a igual porcentaje, el de más votaciones en común). Sin nombres de personas.
- **Títulos neutrales.** Coincidir o no coincidir no se presenta como bueno ni malo.
- **Menú.** Desde #93 la entrada "Partidos" lleva a `/partidos/`, que enlaza a esta página; la coincidencia la sigue marcando en el menú y conserva su tarjeta en la portada. El nombre de cada partido en el cuadro y en la vista por partido enlaza a su perfil.

**Descarga.** `/datos/calculados/{período}/coincidencia-de-votos-entre-grupos.csv` y `.json`, generados en cada compilación. Una fila por par de grupos y cámara, cada par una sola vez, con las columnas `periodo`, `camara`, `tipoGrupo` (`partido` o `bancada`), `grupoA` y `grupoB` (partido unificado o slug de la bancada), `textoOficialA` y `textoOficialB`, `votacionesEnComun` (el denominador), `coincidencias` (el numerador) y `porcentajeCoincidencia` (un decimal, vacío bajo el umbral). Es un cálculo propio, no un dato oficial.

Comprobación. Las pruebas recalculan a mano 3 pares en 12 votaciones cada uno a partir de `votos.csv` y `legisladores.json` (dos bancadas de Diputados, ANR y PLRA en el Senado, y dos partidos de un solo senador), además de casos sintéticos de posición, empate y grupos sin votos emitidos.

## Quiénes votan parecido

Decisión de alcance (#159). La página `/quienes-votan-parecido/` muestra, por cámara, un mapa con una foto por legislador (cerca = votan parecido, borde = color del partido) y el comparador "¿Quién vota como quién?". El cálculo está en `sitio/src/lib/parecidos.js` y `sitio/src/lib/comparador.js` y se rehace entero en cada compilación.

- **Votaciones.** Las nominales del período de cualquier tipo de expediente (proyectos de ley, resoluciones, declaraciones, acuerdos, designaciones), a diferencia de la coincidencia entre partidos (#43), que usa solo proyectos de ley. De ellas, solo las que tuvieron desacuerdo: la opción menos votada entre `SI` y `NO` reunió al menos el 10 % de los votos emitidos. En las casi unánimes todos votan igual y no distinguen a nadie. Las cámaras se calculan por separado.
- **Votos emitidos.** Todas las categorías salvo `AUSENTE` y `NO VOTA`. Dos personas votaron igual si su categoría es la misma.
- **Personas.** Quienes emitieron voto en al menos 40 de esas votaciones, aunque ya no ejerzan. La página dice cuántas quedan fuera.

> porcentaje de un par = votaciones en que los dos votaron igual ÷ votaciones en que los dos emitieron voto × 100

- **Mínimo del par.** 20 votaciones en común. Con menos no hay porcentaje: el comparador nombra a esas personas aparte y, al agrupar, ese par no se cuenta.
- **Redondeo.** Entero. Solo se escribe 100 % si votaron igual en todas; 99,6 % se muestra como 99 %.
- **Grupos.** Se agrupa por enlace promedio sobre la distancia (1 − proporción de votos iguales). El partido no interviene. Como hay distancias empatadas, el resultado de una sola pasada dependía del orden de los datos; por eso se hace por consenso. El cálculo se repite 500 veces, cada vez sin un 20 % de los días de votación y con los empates resueltos al azar, y se agrupa según cuántas veces quedó junto cada par. Al final, cada persona queda en el grupo con cuyos miembros coincidió en más repeticiones. Se quitan días y no votaciones sueltas porque las de un mismo día se parecen. El azar tiene semilla fija: con los mismos datos, el resultado es siempre el mismo.
- **Cantidad de grupos.** La mayor, hasta 6, en la que todos los grupos tienen al menos 3 personas y se mantienen en las repeticiones (parecido de Jaccard promedio de al menos 0,85, el valor que suele tomarse como grupo muy estable). Si ninguna cumple, la cámara se muestra sin grupos y la página lo dice. No hay que fijar nada a mano: al cambiar los datos, la cantidad puede cambiar.
- **Entre dos grupos.** Borde punteado para quien quedó con su grupo en menos del 90 % de las repeticiones, o cuya silueta (cuánto más cerca está de su grupo que del otro más próximo, de −1 a 1) es menor que 0,15.
- **Nombres neutrales.** Grupo 1, 2, 3…, de mayor a menor. No son bancadas ni alianzas. Votar igual no implica un acuerdo.
- **Mapa.** Escalamiento multidimensional de las distancias, con las fotos separadas para que no se tapen. Hay un dibujo para computadora y otro para celular. Es una aproximación: la cifra exacta de cada par está en el comparador.
- **Fotos.** Una versión de 128 píxeles generada en la compilación, que se carga solo al llegar a ella.

Valores de referencia al 21/12/2026: 155 votaciones con desacuerdo en la Cámara de Senadores y 94 en la de Diputados; 46 y 73 personas; grupos de 34 y 12, y de 42, 27 y 4.

Comprobación. Las pruebas verifican que el resultado no cambia con el orden de las personas ni con otras semillas, y recalculan a mano pares a partir de `votos.csv`. Las cifras se comprobaron además con un segundo cálculo independiente, en otro lenguaje.

## Quiénes apoyaron al Ejecutivo

Decisión de alcance (#163). La sección `#apoyo-al-ejecutivo` de `/quienes-votan-parecido/` agrupa las fotos de los legisladores según la parte de sus votos emitidos que fue a favor de lo que pidió el Poder Ejecutivo, con botones para elegir el gobierno y la cámara. El cálculo está en `sitio/src/lib/apoyo.js` y se rehace en cada compilación, sin lista de votaciones hecha a mano. La portada solo lleva una tarjeta de enlace. La página de legisladores lleva una vista previa con el consolidado y las mismas cifras, sin la lista de votaciones (#249).

- **Votaciones.** Solo nominales, sobre expedientes con `proyecto.iniciativa` = `PODER EJECUTIVO`, de cualquier tipo, ingresados desde el 15/08/2023. Las decisiones a mano alzada no registran el voto de cada persona y no entran.
- **Solo donde SI acepta el pedido.** Primer o segundo trámite, y un texto oficial reconocido: "(Si) Aprobación…" en Diputados; en el Senado, una descripción que termina en el proyecto de ley, el acuerdo o un capítulo. Lo que no se reconoce queda fuera, así que una redacción nueva se omite en vez de contarse mal. Quedan fuera vetos, tercer trámite, mociones, dictámenes, postergaciones, montos sueltos del presupuesto y la destitución posterior a una intervención.
- **Solo las divididas.** Al menos el 10 % de los votos emitidos fuera de la opción más votada, contando las abstenciones. Es más amplio que el desacuerdo de "Quiénes votan parecido", que compara solo `SI` y `NO`.
- **Una por pedido.** Si el mismo expediente tuvo varias votaciones en un día y una cámara, cuenta la primera que cumple.
- **Gobierno.** El que estaba en funciones el día del ingreso: Santiago Peña desde el 15/08/2023, Pedro Alliana desde el 06/11/2026. Son datos propios (`GOBIERNOS`), porque la API no los trae. "Consolidado" reúne a los dos.

> parte a favor = votos `SI` ÷ votos emitidos (todo menos `AUSENTE` y `NO VOTA`)

- **Grupos.** 3/4 o más, "casi siempre a favor"; 1/4 o menos, "casi nunca a favor"; el resto, "a veces a favor". La abstención es voto emitido, pero no a favor. El partido no interviene. No hay porcentajes: se escribe "7 de 8".
- **Mínimos.** Votos emitidos en un tercio de las votaciones de la vista y nunca menos de 4; quienes no llegan se muestran aparte, con su foto y sus cifras. En la sección, `AUSENTE` y `NO VOTA` se escriben "sin voto emitido": en las dos no hay un voto, y ninguna indica si la persona estaba en la sesión. Una vista con menos de 5 votaciones no muestra grupos y lo explica.
- **Títulos cortos.** Son propios (`sitio/src/contenido/apoyo.json`). Un pedido sin título corto lleva el oficial, recortado. Cada uno enlaza a su votación o a su expediente.
- **Lectura.** Votar a favor no dice por qué se votó así. No se usan "oficialismo" ni "oposición".

Valores de referencia al 21/12/2026: 24 votaciones en el Senado (16 de Peña y 8 de Alliana), con grupos de 38, 3 y 8 personas en el consolidado; 14 en Diputados, todas de Peña, con grupos de 51, 16 y 12. Alliana todavía no tiene ninguna en Diputados.

## Qué votaciones usa cada cálculo

De las 1.209 votaciones nominales del período, 1.031 son sobre proyectos de ley y 178 sobre otros expedientes (resoluciones, declaraciones, acuerdos, designaciones, intervenciones y demás).

| Cálculo | Votaciones |
| --- | --- |
| Votos en la ficha de cada legislador | Solo proyectos de ley |
| Página de votaciones y posición de cada partido | Solo proyectos de ley |
| Coincidencia entre partidos y bancadas | Solo proyectos de ley |
| Votos por tema y perfil de cada partido | Solo proyectos de ley |
| Test de afinidad | Solo proyectos de ley que llegaron a ser ley |
| Avisos del bot de Telegram | Solo proyectos de ley |
| Ausencias, `NO VOTA` y abstenciones | Todas |
| Votos distintos a la mayoría | Todas |
| Rankings | Todas |
| Quiénes votan parecido | Todas, con desacuerdo |
| Quiénes apoyaron al Ejecutivo | Pedidos del Poder Ejecutivo de cualquier tipo |

## Votaciones y posición de cada partido

Decisión de alcance (#44). La página `/votaciones/` reúne las votaciones nominales del período con su resultado oficial y lo que votó la mayoría de cada partido. Hay una página por año (`/votaciones/{año}/`) para que ninguna pese demasiado.

- **Votaciones.** Las nominales del período sobre un proyecto de ley, las mismas del historial de votos (#28) y de la coincidencia (#43): 211 en la Cámara de Senadores y 793 en la de Diputados en 2023-2028. Quedan fuera resoluciones, declaraciones, designaciones y demás tipos de expediente.
- **Año.** El de la fecha del trámite votado (`tramitacion._propio.fechaTramite`). Dentro de cada año, de la más reciente a la más antigua (a igual fecha, la de mayor `idVotacion`).
- **Cada votación.** Fecha, cámara, etapa, proyecto (enlace a la ficha de la ley si llegó a ser ley; si no, al expediente oficial en SILpy), estado oficial del proyecto (`estadoProyecto`, el de la última actualización), resultado oficial (`resultadoTramite`), totales oficiales de las categorías con votos sobre los legisladores registrados en la lista, la barra y un enlace a la página propia de la votación (ver [Página de cada votación](#página-de-cada-votación)), que enlaza a SILpy. Las categorías sin total publicado (mociones) se cuentan desde los votos individuales, como en la ficha de ley.
- **Autores por partido.** Debajo del título oficial (completo, sin cambios), "Presentado por" con una etiqueta gris por partido unificado, su sigla y la cantidad de autores legisladores del proyecto según `autores.json` (cada legislador una vez; el nombre oficial del partido en el título de la etiqueta). El importador guarda los autores de los proyectos con ley y también los de los proyectos de ley con votaciones en el período que no llegaron a ser ley (de `proyecto/{idProyecto}/tramitaciones`; de estos últimos no se guardan las tramitaciones). Si la API no publica los autores de un proyecto de ley de iniciativa parlamentaria con votaciones, queda la nota `proyecto_sin_autores` y la votación se muestra sin "Presentado por". Sin autores, si la iniciativa oficial no es parlamentaria se muestra "Iniciativa del" y el texto oficial (Poder Ejecutivo, Corte Suprema de Justicia). Los autores de períodos anteriores llevan el partido que la API les registra en su período; si ese texto no está en `propios/partidos.json`, se muestra completo, sin sigla.
- **Posición de cada partido.** La categoría con más votos entre los votos emitidos de sus legisladores registrados en la votación (`mayoriaDe`, en `lib/mayoria.js`, el mismo criterio que la coincidencia). `AUSENTE` y `NO VOTA` no son votos emitidos. Si dos o más categorías empatan en el primer lugar, la etiqueta dice "empate". Si ningún legislador del partido emitió voto, dice "sin votos emitidos". Un partido con un solo votante tiene como posición su voto.
- **Partido.** El texto oficial de `partidoPolitico` dentro de la cámara de la votación, que dentro de una cámara equivale al partido unificado (#42). Los legisladores sin partido registrado no forman parte de ninguna etiqueta. Partido es el que la API registra para el período, sin fecha. No se muestran bancadas en la lista; la ficha de ley mantiene el desglose por bancada.
- **Siglas.** Dato propio en `datos/propios/partidos.json` (campo `sigla`), para que las etiquetas entren en poco espacio. Salen del texto oficial cuando lo incluye (ANR, PLRA, PPQ, PEN, PDP, PPS); si no, de la bancada oficial (CN, de PARTIDO CRUZADA NACIONAL "CN"), del nombre conocido (Yo Creo) o de las iniciales (PPC, IND, IND A). Los textos del mismo partido unificado comparten sigla. El nombre oficial va en el título de cada etiqueta, con los votos de la categoría sobre los votos emitidos del partido.
- **Presentación.** Cada etiqueta lleva la sigla, un cuadro del color de la categoría (los mismos colores de la barra, en `tokens.css`) y la categoría escrita, para que no dependa solo del color. Las posiciones sin categoría llevan un cuadro sin relleno. Etiquetas de más a menos legisladores del partido en la lista de la votación.
- **Filtros.** En cada año, por cámara, estado oficial del proyecto y resultado oficial (`?camara=…&estado=…&resultado=…`, con el slug del texto oficial), y por tema según la clasificación propia (`?tema=…`, ver [Temas de las leyes](#temas-de-las-leyes)). Sin JavaScript se ven todas las votaciones del año.
- **Ficha de ley.** Junto a los totales de cada votación, los partidos agrupados por su posición (qué partidos tuvieron `SI` como categoría más votada, cuáles `NO`, cuáles otra categoría, los empates y los que no emitieron voto), cada uno con sus votos de esa categoría sobre sus votos emitidos. El desglose por partido y por bancada sigue igual.
- **Menú y portada.** Entrada "Votaciones" en el menú. La portada muestra, a lo ancho y debajo de las demás tarjetas de análisis, las 3 votaciones más recientes de las dos cámaras (5 hasta #92) (`portadaAlFinal` en `vistasDeAnalisis`).

### Votaciones más ajustadas

En `/votaciones/`, las **5** votaciones de cada cámara con menor diferencia entre los totales oficiales de `SI` y de `NO`. No están en la portada.

> diferencia = | total oficial de SI − total oficial de NO |

- **Orden.** De menor a mayor diferencia; a igual diferencia, la más reciente primero.
- **Fuera.** Las votaciones sin votos `SI` ni `NO`. Las abstenciones, `NO VOTA` y `AUSENTE` no cambian la diferencia.
- La diferencia no dice si la votación alcanzó la mayoría que exigía el reglamento; el resultado que vale es el oficial.

### Página de cada votación

Decisión de alcance (#45). Cada votación de `/votaciones/` tiene su página en `/votacion/{idVotacion}/`, con el número oficial de la votación, para compartirla.

- **Contenido.** La referencia del proyecto (número de ley si llegó a ser ley; si no, el expediente oficial), el título oficial completo, los temas, los autores por partido, el estado oficial del proyecto y el mismo detalle de la ficha de la ley (resultado, totales, posición de cada partido, desglose por partido y bancada y voto de cada legislador), con enlaces a la ficha de la ley y a SILpy.
- **Título.** `Ley N` o `Expediente X`, el número oficial de la votación y la fecha. Un mismo proyecto puede votarse varias veces el mismo día, por eso va el número.
- **Imágenes para compartir.** Dos por votación, generadas al compilar con `scripts/imagenes-votaciones.js`. La horizontal (1200 × 630) es la vista previa al pegar el enlace; la vertical (1080 × 1920) se descarga para estados e historias. Muestran la cámara, la fecha, la etapa, la referencia, el tema (el texto entre comillas del título oficial, recortado), el resultado oficial, los totales oficiales con su barra y, por categoría, las siglas de los partidos que la tuvieron como categoría con más votos. Al pie, la cita de la fuente y la fecha de la última comprobación de los datos. Textos neutrales, sin calificar el resultado.
- **Compartir.** Copiar el enlace, WhatsApp y X con enlaces simples (`wa.me` y `x.com/intent/post`), sin scripts de esos servicios ni cookies.
- **Enlaces.** Desde cada votación de las listas de votaciones (por año, más ajustadas, portada y temas) y de la ficha de la ley ("Compartir esta votación"). Todas van en el mapa del sitio.

Comprobación. Las pruebas recalculan los totales con `votaciones.json` y las posiciones de cada partido con un recuento aparte de `votos.csv` y `legisladores.json`, y verifican que cada votación del período figure una sola vez en la página de su año.

## Temas de las leyes

Decisión de alcance (#36). Cada proyecto de ley del período lleva uno o más temas de una lista propia de 16. Es una clasificación de este proyecto, no un dato oficial: el Congreso no publica temas. Se clasifican los 556 proyectos con ley sancionada y los 238 proyectos de ley votados en el período sin ley (rechazados, archivados o en trámite), 794 en total en 2023-2028.

| Tema | Identificador | Qué incluye |
|---|---|---|
| Presupuesto y finanzas públicas | `presupuesto` | Presupuesto General de la Nación y sus cambios, impuestos y exoneraciones, préstamos, deuda y uso de los fondos públicos. |
| Economía y producción | `economia` | Empresas, comercio, inversión, mercado financiero, turismo, industria, producción agropecuaria y ganadera. |
| Trabajo y jubilaciones | `trabajo` | Trabajo, salarios, ejercicio de profesiones, función pública y carrera del servicio civil, jubilaciones y seguridad social. |
| Pensiones graciables | `pensiones-graciables` | Leyes que conceden o aumentan una pensión graciable a una persona determinada. |
| Inmuebles del Estado | `inmuebles` | Desafectaciones, transferencias, permutas y expropiaciones de inmuebles determinados, y los cambios a leyes anteriores de ese tipo. |
| Relaciones exteriores | `relaciones-exteriores` | Tratados, convenios, acuerdos y memorandos con otros países y organismos internacionales. |
| Salud | `salud` | Salud pública, hospitales, profesiones de la salud, enfermedades, medicamentos y vacunas. |
| Educación | `educacion` | Escuelas, colegios, universidades e institutos superiores, docentes, planes de estudio y alimentación escolar. |
| Cultura, símbolos y fechas conmemorativas | `cultura` | Cultura, música, literatura, patrimonio histórico, símbolos nacionales, homenajes, nombres de lugares, días nacionales y feriados. |
| Deporte | `deporte` | Deporte y deportistas, entidades y eventos deportivos, y la seguridad en los espectáculos deportivos. |
| Justicia | `justicia` | Juzgados y tribunales, Ministerio Público, Defensoría Pública, códigos y leyes penales, civiles y procesales, y procesos judiciales. |
| Seguridad y defensa | `seguridad` | Policía, Fuerzas Armadas, defensa nacional, armas, cárceles, prevención del delito y personas desaparecidas. |
| Ambiente | `ambiente` | Áreas protegidas, bosques, incendios forestales, biodiversidad, fauna y protección animal, ríos y cambio climático. |
| Obras, transporte y energía | `obras` | Rutas, puentes, trenes y transporte, tránsito, obras e infraestructura pública, energía eléctrica y telecomunicaciones. |
| Estado, municipios y elecciones | `estado` | Organización y control del Estado, ministerios y entes públicos, municipios y límites de distritos, elecciones, transparencia, trámites y registros públicos. |
| Derechos y protección social | `derechos` | Niñez, mujeres, personas mayores, personas con discapacidad, pueblos indígenas, víctimas, vivienda social, programas sociales y protección de datos personales. |
| Otros asuntos | `otros-asuntos` | Proyectos que no encajan en ninguno de los temas anteriores según las palabras clave. Se asigna automáticamente cuando ninguna regla encaja. |

La lista, las definiciones y las palabras clave están en `datos/propios/temas.json`, que manda sobre esta tabla.

- **Reglas.** `importador/temas.py` busca las palabras clave de cada tema en el acápite oficial del proyecto, sin mayúsculas ni tildes. Antes quita el encabezado de los mensajes del Poder Ejecutivo ("Mensaje N° …, Ministerio de …, por el cual remite"), porque el ministerio que envía el proyecto no es su tema, y la parte final "presentado por …". Cada palabra clave es el comienzo de una palabra (`tributari` encuentra "tributaria" y "tributario"). Un tema puede tener frases que no cuentan (`excepto`): "centros educativos" junto a "establecimientos penitenciarios" no es educación.
- **Más de un tema.** Un proyecto toma todos los temas cuyas reglas se cumplen (una ampliación del presupuesto del Ministerio de Salud es presupuesto y salud). Pensiones graciables e inmuebles son exclusivos: dejan fuera a los demás, porque el oficio de quien recibe la pensión o el organismo que recibe el inmueble no es el tema de la ley.
- **Alcance (#111).** Se clasifican las leyes y todos los proyectos de ley del período que lista el sitio: los del listado general (`proyectos.json`), los votados, los de los expedientes de cada legislador, los recientes y los de las decisiones del plenario.
- **Tema de reserva (#111).** Si ninguna regla se cumple, el proyecto recibe "Otros asuntos" (`reserva: true` en `temas.json`, sin palabras clave) con origen `reserva`. Así ningún proyecto queda pendiente de clasificación y la sincronización nunca publica uno sin tema. El campo `pendiente` se conserva por compatibilidad y es siempre `false`. "Otros asuntos" solo aparece en los cuadros, filtros y páginas por tema cuando tiene proyectos o votaciones.
- **Proyectos sin votación.** No se revisan a mano: se clasifican solo con las reglas en cada sincronización. En #111 se agregaron palabras clave para los casos frecuentes que quedaban sin tema (distritos y municipios, cárceles, adicciones, ciberseguridad, jubilaciones, entre otros).
- **Revisión manual.** Las 794 clasificaciones se revisaron a mano una por una. La revisión ajustó las reglas y corrigió 20 proyectos (temas que sobraban o faltaban, y los 2 que ninguna regla clasificaba). Después se separó Deporte de Cultura, y los 12 proyectos que alcanza su regla se reclasificaron con las reglas nuevas. Las entradas revisadas llevan `revisado: true` y no se recalculan. Cada tema guarda cómo se asignó: `regla`, con la palabra clave, o `revision`. Los proyectos nuevos de la actualización diaria toman tema por las reglas y quedan sin revisar (`revisado: false`) hasta la próxima revisión. En #92 se revisó el proyecto 160291 (garantía de depósitos), que ninguna regla clasificaba: se agregaron a Economía las palabras clave "intermediacion financiera", "garantia de deposito" y "ley general de bancos", que no alcanzan a ningún otro proyecto del período. En #154 se revisaron todas las leyes del período, las de la API y las tomadas de SILpy, y la única sin tema propio era la 7757 (proyecto 162151, emergencia en todo el territorio por los temporales). Como las emergencias por lluvias, tormentas o sequía ya revisadas están en Derechos y protección social, se agregó a ese tema la frase clave "consecuencia de los temporales", que no alcanza a ningún otro proyecto del período. Se usó una regla y no una revisión manual porque la ley todavía no figuraba en los datos.
- **Ley y votación.** Una ley toma los temas de su proyecto; una ley con más de un registro, los de todos sus proyectos. Una votación toma los del proyecto votado. Las votaciones que no son de un proyecto de ley (resoluciones, declaraciones, etc.) no se clasifican.
- **Dónde se ve.** Cada ley y cada votación lleva sus temas como etiquetas de color, con un nombre corto (`nombreCorto` en `temas.json`; colores en `tokens.css`): en el catálogo, debajo del título; en la ficha, como "Tema según Congreso Abierto", con enlace al catálogo filtrado; en cada votación de `/votaciones/`. El catálogo tiene el filtro "Tema" (`/leyes/?tema={identificador}`, o `tema=pendiente`) y cada año de `/votaciones/` el mismo filtro (`?tema=…`), que incluye los proyectos rechazados y los que siguen en trámite.
- **Leyes por tema.** En la portada y arriba del catálogo, un cuadro por tema con el fondo y el borde superior de su color, la cantidad de leyes sancionadas y la de proyectos de ley votados en el período sin ley. En el catálogo, esos proyectos van por su estado oficial (`estadoProyecto` de su votación más reciente: archivados, en trámite y otros); en la portada, solo el total. "Pendiente de clasificación" nunca aparece en la portada (#92), pero sigue en el catálogo si tiene alguno. Una ley con dos temas cuenta en los dos. De más a menos leyes. Cada tarjeta lleva al catálogo filtrado. Cómo votó cada partido en cada tema está en [Votos de partidos y bancadas por tema](#votos-de-partidos-y-bancadas-por-tema).
- **Descarga.** `datos/propios/clasificacion-temas.json` y `.csv` (un registro por proyecto, con `idProyecto`, `periodoLegislativo`, `temas`, `pendiente` y `revisado`) y `datos/propios/temas.json`, descritos en el diccionario de datos.

Comprobación. Las pruebas del importador revisan las reglas (tildes, comienzo de palabra, varios temas, exclusivos, excepciones, encabezado de mensaje y "presentado por"), que lo revisado no se recalcule y que cada proyecto del período tenga tema o figure como pendiente. La compilación del sitio falla si una ley o una votación sobre un proyecto de ley no figura en la clasificación.

### En qué temas se concentra cada partido

Decisión de alcance (#178). La sección "¿En qué temas se concentra cada partido?" de `/partidos/` muestra, por cámara, qué parte de los proyectos de ley que firmó cada partido trata de cada tema. Son proyectos presentados, no votos. El cálculo está en `sitio/src/lib/proyectosPorPartido.js`.

> porcentaje = proyectos del tema con al menos un legislador del partido, en esa cámara, como autor ÷ todos los proyectos del partido en esa cámara × 100

- **Por qué porcentajes.** Con cantidades, los partidos con más legisladores encabezan casi todos los temas y no se ve en qué se concentra cada uno.
- **Referencia.** La línea de cada barra es la misma cuenta con todos los proyectos firmados por legisladores de la cámara, incluidos los del partido.
- **Proyectos.** Los `PROYECTO DE LEY` de `expedientes.json` (#27), ingresados en el período. No entran los que no tienen un legislador como autor.
- **Varios autores y varios temas.** Un proyecto cuenta una vez por partido y, si firman varios partidos, una vez en cada uno, porque la API no distingue autor principal. Con dos temas, cuenta en los dos: los porcentajes pueden sumar más de 100.
- **Cámara.** La del legislador, no la de ingreso. Nunca se suman las dos.
- **Quiénes hay detrás.** Cada tarjeta lleva la cantidad de proyectos y de firmantes, los legisladores distintos del partido, estén o no en ejercicio. Si más de la mitad de los proyectos de un tema la firmó una misma persona, sin otro legislador de su partido en esa cámara, se dice cuántos son.
- **Sin mínimo.** Las cantidades van siempre a la vista y la página avisa que con pocos proyectos uno solo mueve mucho el porcentaje.
- **Sin calificar.** Los partidos van de más a menos legisladores en ejercicio en la cámara, no por cantidad de proyectos (#27), y no se habla de preferencias ni de motivos.
- **A la vista.** Los tres temas de mayor porcentaje, sin "Otros asuntos", con la misma escala en todas las tarjetas. El desplegable tiene todos.
- **Partido y tema.** El partido es el actual, con los cambios conocidos (#180). El tema es la clasificación propia.

Comprobación. Las pruebas recalculan todas las cifras desde `expedientes.json`, `legisladores.json` y `clasificacion-temas.json`.

## Votos de partidos y bancadas por tema

Decisión de alcance (#37). La sección "Cómo votó cada partido en cada tema", al final de la página `/partidos/` (antes la página `/votos-por-tema/`, que redirige ahí desde #124), tiene un enlace por partido y otro por tema (#178), y cada tema tiene su página (`/votos-por-tema/{identificador}/`) con el reparto de los votos de cada partido y de cada bancada.

- **Votaciones de un tema.** Las nominales del período sobre un proyecto de ley (las mismas de `/votaciones/`) cuyo proyecto tiene ese tema en la clasificación propia ([Temas de las leyes](#temas-de-las-leyes)). Una votación con dos temas cuenta en los dos. Incluye los proyectos que no llegaron a ser ley.
- **Reparto.** Los votos individuales de la lista oficial de cada votación (`votos.csv`), sumados por grupo en todas las votaciones del tema de esa cámara, en las categorías oficiales sin fusionar (`SI`, `NO`, `ABSTENCIÓN/BLANCO`, las mociones, `NO VOTA` y `AUSENTE`). Cada cantidad lleva su denominador, que es la cantidad de votos registrados del grupo en esas votaciones, incluidos `AUSENTE` y `NO VOTA`. Es un recuento propio; el Congreso no publica totales por partido.

> porcentaje de una categoría = votos del grupo en esa categoría ÷ votos registrados del grupo en las votaciones del tema × 100

- **Sin cifra única.** No hay un índice de "apoyo" por partido. El reparto muestra todas las categorías con votos, con una barra de colores (los de `tokens.css`) y cada cantidad escrita.
- **Cámaras.** Cada votación es de una sola cámara, así que todo va por cámara y nunca se suman senadores y diputados. Partido = partido unificado (#42), que dentro de una cámara tiene un solo texto oficial; se muestra con su sigla, el texto oficial y el nombre conocido entre paréntesis. Bancada = texto oficial, dentro de su cámara. Los votos sin partido o sin bancada registrados quedan fuera de ese grupo. Partido y bancada son los que la API registra para el período, sin fecha, y la página lo avisa.
- **Pocas votaciones.** Sin umbral. El reparto se muestra siempre, con la cantidad de votaciones del tema en esa cámara a la vista (en 2023-2028, Deporte y Pensiones graciables tienen 3 votaciones en el Senado).
- **Etapa.** Un `NO` puede ser a una modificación o a una objeción del Poder Ejecutivo y no a la ley. Por eso cada página lo avisa y lista, por cámara, las votaciones del tema con fecha, etapa (`descripcionEtapa`), resultado oficial y proyecto (enlace a la votación en la ficha de la ley o, sin ley, al expediente y a la votación en SILpy), de la más reciente a la más antigua.
- **Orden.** Grupos de más a menos votos registrados y, a igualdad, por texto. Temas en el orden de `temas.json`. "Pendiente de clasificación" solo aparece si tiene votaciones.
- **Menú y portada.** Es una sección de la página de partidos, sin entrada propia en el menú (#124) ni vista previa en la portada (#218).

**Descarga.** `/datos/calculados/{período}/votos-por-tema.csv` y `.json`, generados en cada compilación. Una fila por tema, cámara, grupo y categoría con votos, con las columnas `periodo`, `tema`, `camara`, `votaciones` (del tema en esa cámara), `tipoGrupo` (`partido` o `bancada`), `grupo` (partido unificado o texto oficial de la bancada), `textoOficial`, `votosRegistrados` (el denominador), `categoria` y `votos`. Es un cálculo propio, no un dato oficial.

Comprobación. Las pruebas recalculan a mano, con un recuento aparte de `votaciones.json`, `votos.csv`, `legisladores.json` y `clasificacion-temas.json`, el reparto de ANR y PLRA en Salud, Educación y Ambiente en las dos cámaras, y revisan con casos sintéticos el denominador, el orden y los votos sin grupo.

### Perfil de cada partido

Decisión de alcance (#93). Las mismas cifras de los votos por tema, ordenadas por partido en lugar de por tema. Se calculan en `sitio/src/lib/perfilPartidos.js` tomando, para cada tema y cámara, la fila del partido en `votosPorTema`, sin otro cálculo.

- **Índice `/partidos/`.** Empieza con la composición actual de cada cámara (la misma de la portada) y su división en bancadas (#183), sigue con la coincidencia de votos, la unidad de voto y los temas en que se concentra cada partido, y termina con un enlace al perfil de cada partido y a la página de cada tema (#178). Orden de los partidos: de más a menos legisladores en ejercicio en el Congreso y, a igualdad, por nombre; es solo un orden.
- **Perfil `/partidos/{partidoUnificado}/`.** Uno por cada partido unificado con al menos un legislador registrado en el período (11 en 2023-2028). Muestra los legisladores en ejercicio por cámara (los de la composición, sin vitalicios), el texto oficial del partido en cada cámara y una tabla compacta por cámara (#99), con una fila por tema en el orden de `temas.json`: una mini barra con el reparto, el porcentaje y la cantidad de `SI`, `NO`, `ABSTENCIÓN/BLANCO`, `NO VOTA` (solo si el partido tiene alguno en esa cámara) y `AUSENTE` sobre todos sus votos registrados en el tema, los votos registrados y las votaciones, y el nombre del tema enlazado a `/votos-por-tema/{tema}/`. Las mociones y otras opciones van juntas en la columna "Otras opciones", cuya cifra es su suma; el detalle de la celda nombra cada una con su cifra. Un tema sin votos del partido en esa cámara queda con la fila sin cifras.
- **Sin repetir la página del tema.** El perfil no lista las votaciones; la lista con la etapa de cada una está en la página del tema, que enlaza a cada perfil desde el nombre del partido.
- **Reglas.** Las de los votos por tema: cámaras por separado, sin cifra única de apoyo, sin umbral y con la cantidad de votaciones a la vista, partido según el registro del período. Si el partido no tuvo votos en un tema en una cámara, esa cámara no aparece; si no tuvo en ninguna, el tema lo dice. "Pendiente de clasificación" va al final si tiene votaciones.
- **Enlaces.** El nombre de cada partido enlaza a su perfil en la composición (portada e índice), en la ficha de cada legislador del período vigente, en la coincidencia de votos y en la página de cada tema. Al pie del perfil: el listado de legisladores filtrado por el partido, la coincidencia de votos con el partido elegido y la descarga de `votos-por-tema.csv`.
- **Menú.** La entrada "Partidos" lleva a `/partidos/`; sin entradas nuevas.

Comprobación. `sitio/pruebas/unidad/perfilPartidos.test.js` comprueba que haya un perfil por partido con legisladores en el período, que cada cifra sea la misma de `votosPorTema` y que los legisladores por cámara coincidan con la composición.

## Perfil temático de cada legislador

Decisión de alcance (#253). La ficha (`lib/perfilLegislador.js`, `components/PerfilTematico.astro`) muestra dos gráficos con la clasificación temática propia.

- **Proyectos.** Los de ley del período en que figura entre los autores, los mismos de su ficha (`lib/expedientes.js`). El porcentaje es sobre el total de sus proyectos; uno con dos temas cuenta en los dos, así que pueden sumar más de 100. La barra gris, "promedio de su cámara", es la misma cuenta con todos los proyectos de los legisladores de su cámara (`lib/proyectosPorPartido.js`).
- **Votos.** Los de votaciones nominales sobre proyectos de ley, los mismos del resumen de su ficha, en las categorías oficiales y con AUSENTE y NO VOTA en el denominador. Sin cifra única de apoyo.
- **Orden.** De más a menos proyectos o votaciones, con el tema de reserva al final. No hay ranking de personas.

## Test de afinidad

Decisión de alcance (#63). La página `/test-de-afinidad/` tiene 12 preguntas basadas en votaciones nominales reales, una por vez, y al final compara las respuestas del visitante con la posición de cada partido.

- **Preguntas.** En `datos/propios/test-afinidad.json`, un archivo propio que se edita a mano. Cada pregunta indica la ley (`numeroLey`), su tema (de `temas.json`), el texto de la pregunta, una explicación breve opcional, las fuentes de esa explicación, una votación nominal por cámara como máximo (`votaciones`) y qué voto oficial equivale a responder "A favor" (`votoAFavor`, `SI` o `NO`). La compilación falla si una votación no existe, no está enlazada a esa ley o repite cámara. Mientras `estado` sea `preliminar`, la página lleva `noindex`, no está en el sitemap ni en el menú y muestra un aviso; desde #64 el estado es `publicado` y el test está en el menú y en la portada.
- **Selección (#64).** Leyes del período con temas variados, como máximo 3 preguntas por tema, y votaciones en general que dividieron a los partidos. No se usa una votación con más del 90 % de los votos SI y NO en un mismo sentido, salvo con el campo `justificacion` (hoy solo la reforma del IPS, 51 a 5, su única votación nominal). Si una cámara votó casi por unanimidad y la otra no, se usa solo la dividida. No se usan las votaciones entre dos versiones de un proyecto (por ejemplo "SI = versión de una comisión, NO = versión de otra"), en las que SI no equivale a apoyar la ley; por eso la Ley 7239 se reemplazó por la 7443. En la Ley 7714 la versión del Senado quedó sancionada sin votación final en Diputados (artículo 211 de la Constitución), y la explicación lo dice.
- **Textos.** La pregunta y la explicación son textos propios, cortos y sin valoraciones, escritos a partir del texto oficial y de información pública (campo `fuentes`). Cada pregunta muestra el número de la ley y enlaza al expediente oficial del proyecto en SILpy (`proyecto.appURL` de la primera votación).
- **Respuestas.** A favor, En contra y Sin posición. Sin posición no cuenta como coincidencia ni como diferencia. Durante el test no se muestran autores ni votos, ni enlaces a la ficha de la ley o a las votaciones de este sitio, que los muestran.
- **Partidos.** La posición de un partido en una votación es su mayoría (`mayoriaDe`, la misma regla de la coincidencia de votos), con el partido unificado. Si no es `SI` ni `NO`, hay empate o ningún miembro emitió voto, la pregunta queda sin comparar en esa votación. Con votaciones en las dos cámaras, si tuvo posición en una sola, vale esa; si tuvo posiciones distintas, la pregunta no se compara. El partido es el que la API registra para el período, sin fecha.

> coincidencia = preguntas en que la posición del partido fue igual a la respuesta ÷ preguntas comparadas × 100

- **Umbral.** Con menos de 4 preguntas comparadas se muestran las cantidades sin porcentaje, al final de la lista.
- **Orden.** De mayor a menor coincidencia; a igualdad, de más a menos preguntas comparadas y por nombre.
- **Privacidad.** El cálculo corre en el navegador con los datos incluidos en la página al compilarla (`lib/testAfinidad.js` los prepara y `lib/afinidad.js` calcula). Sin inteligencia artificial, sin cookies, sin almacenamiento local y sin pedidos a ningún servidor. Las respuestas no se guardan ni se envían.
- **Pregúntale a un partido (#100).** Sección de `/partidos/` con las mismas propuestas, votaciones y regla de posición (`lib/preguntaPartidoDatos.js` y `lib/preguntaPartido.js`). Cada cámara va por separado, no se combinan. Suma cuatro votaciones casi unánimes de Diputados que el test no usa (`CASI_UNANIMES`). Los porcentajes son sobre todos los legisladores del partido que figuran en la votación. Sin votación nominal en los datos, dice que no se puede saber. Los independientes no entran.
- **Al terminar.** Una lista desplegable muestra, para cada pregunta, la respuesta, la ficha de la ley, la página de cada votación y la mayoría de cada partido.

Comprobación. Las pruebas cubren las letras de cada mayoría, la combinación de cámaras, Sin posición, las preguntas sin comparar, el umbral y el orden, el largo de los textos, el enlace al proyecto, los criterios de selección (temas, votaciones en general con el 90 % como máximo o justificación, fuentes de cada explicación), y recalculan a mano la mayoría de cada partido en una pregunta desde `votos.csv`.

## Mapa de diputados por departamento

La página `/legisladores/mapa/` (#65) agrupa a los diputados en ejercicio por el `departamento` oficial de cada uno, sin cambiarlo. Los senadores (`NACIONAL`) y los diputados que ya no ejercen quedan fuera del mapa y se mencionan en la página.

- Correspondencia. `CORRESPONDENCIA` en `sitio/src/lib/mapa.js` es un dato propio que relaciona cada texto oficial, normalizado (sin tildes ni signos), con el código ISO 3166-2 de su zona. Por ejemplo, `CAPITAL` corresponde a Asunción (`PY-ASU`) y `PTE. HAYES` a Presidente Hayes (`PY-15`). Un texto sin correspondencia se muestra aparte, sin zona.
- Contorno. `sitio/src/mapa/departamentos.json` es una copia propia y simplificada de Natural Earth, "Admin 1 – States, Provinces", escala 1:10m, versión 5.1.2 (dominio público). La genera a mano `sitio/scripts/mapa-departamentos.js`. El sitio no consulta servicios de mapas externos.
- Colores. Cinco tramos según la cantidad de diputados (1, 2 a 3, 4 a 5, 6 a 8, 9 o más), nunca según el partido.
- Comprobación. Las pruebas revisan que cada departamento de los diputados en ejercicio tenga su zona, que la suma del mapa sea el total de diputados en ejercicio y que los valores desconocidos queden aparte.

## Avisos del bot de Telegram

El bot de Telegram del proyecto avisa de la actividad del Congreso. Al empezar, todos los avisos están activados, y cada persona desactiva en un menú los que no quiera. Ningún aviso se envía si no hay novedades.

- **Leyes nuevas sancionadas.** Un mensaje por número de ley, con su título oficial, fecha de sanción y enlace a su ficha. Si la ley tiene votaciones nominales publicadas, incluye el resultado oficial y los totales de las últimas seis. Si en un día aparecen más de cinco leyes, un solo mensaje las reúne.
- **Votaciones nominales de proyectos de ley.** Un mensaje por día con las votaciones nuevas, cada una con su cámara, fecha, resultado oficial, totales, enlaces al sitio y a la votación y al proyecto en SILpy, autores con su partido y el voto por partido, en cifras y en una barra de cuadros de colores. La barra es proporcional y se redondea, con al menos un cuadro por cada categoría con votos; las cifras son las exactas. "Sin voto" reúne `AUSENTE` y `NO VOTA`. Si `autores.json` tiene los autores del proyecto, se omite del título la parte final "presentado por..."; si no, el título se muestra entero. Las votaciones sobre otros tipos de expediente no se avisan.
- **Otras decisiones del plenario sobre proyectos de ley.** Van junto con la opción anterior, en un mensaje propio, para lo que no tiene votación nominal publicada. Cada decisión lleva el título, los autores con su partido, la cámara, la fecha, el resultado oficial tal como lo publica el Congreso y el enlace al proyecto en SILpy. No hay votos por legislador ni por partido, porque el Congreso no los publica. Cuenta como decisión un trámite cuya subetapa empieza con "Discusión Plenario" y que tiene resultado oficial, salvo `POSTERGADO` y `SE ENVÍA A COMISIÓN...`, que dejan el proyecto sin decidir. Las tramitaciones no dicen de qué forma se votó, así que el aviso no afirma cómo fue la votación, solo que no hay una nominal publicada. Se consultan los proyectos de ley en trámite ingresados desde el 01/01/2023, además de los que acaban de dejar de estar en trámite. Una decisión sobre un proyecto más viejo no se avisa si no tiene votación nominal. Si su votación nominal se publica después del aviso, se avisa además como nominal.
- **Proyectos de ley presentados.** Un mensaje por día con los proyectos nuevos de cualquier iniciativa (consulta `proyecto`). Si la API publica autores, los nombra con la sigla de su partido actual y una marca de color por partido, elegida para este proyecto y sin carácter oficial: ANR 🔴, PLRA 🔵, CN ⚫, Yo Creo 🟠, PEN 🟡, PDP 🟢, PPQ 🔷, PPS 🟣, PPC 🟤, independientes ⚪. Del título se omite la parte final "presentado por...", que repetiría a los autores, y el enlace lleva al texto oficial completo. Si no, como en los proyectos del Poder Ejecutivo, indica la iniciativa oficial y los ministerios. Si otro autor figura más tarde, el aviso ya enviado no cambia.

"Nuevo" significa que apareció en los datos desde la sincronización anterior, no que ocurrió ese día. Como la API publica con demora, la fecha oficial puede ser anterior a la del aviso. Por eso los encabezados dicen "nuevas en los datos abiertos" y cada votación, decisión del plenario y ley lleva en una línea propia su fecha oficial ("📅 Votada el 13/10/2026", "Tratada en el plenario el...", "Sancionada el..."). Si esa fecha es anterior a la del aviso por más de 3 días (`DIAS_DEMORA` en `importador/avisos.py`), la línea agrega "apareció en los datos abiertos el" y la fecha del aviso: es el día en que el dato apareció en la API, según la sincronización diaria. No es la fecha en que el Congreso lo publicó, que puede ser anterior en otros medios, como SILpy; la API no informa cuándo incluyó cada dato. La fecha del aviso es la de Paraguay (UTC-3). Las votaciones que acompañan el aviso de una ley no llevan esa aclaración, porque son anteriores a la sanción y pudieron aparecer en los datos antes. Lo que ya estaba en los datos cuando empezó el servicio no se avisa. En las listas, los títulos largos se acortan y el enlace lleva al texto completo.

**Privacidad.** El bot guarda en Cloudflare solo el número de chat de Telegram y los avisos elegidos, sin nombre, usuario ni teléfono. Ese dato no está en el repositorio ni en los datos abiertos. El comando `/baja`, o bloquear el bot, lo borra. El registro público `datos/propios/avisos-telegram.json` solo dice qué leyes, votaciones y proyectos ya se procesaron.

## Chat con IA

La página `/chat/` y la burbuja de todas las páginas (#245) usan el servicio de [`consultas/`](../consultas/README.md). Está a prueba, y así se indica en cada lugar donde aparece.

- El modelo `glm-4.7-flash`, en Cloudflare Workers AI, elige el tipo de consulta de una lista cerrada. El programa reconoce personas, leyes, partidos y fechas, busca en los datos publicados y arma las cifras.
- El modelo redacta con esos datos y el programa comprueba que cada cifra y cada nombre estén en ellos. No detecta todos los errores de sentido.
- `calculos.json` (rankings, totales y textos) se vuelve a generar y desplegar después de cada sincronización de datos, con las mismas funciones que usa el sitio.
- Una pregunta se guarda solo si la persona elige enviarla. Se conserva la pregunta, lo que se entendió y el día, sin plazo fijo, mientras sirva para mejorar el chat. El modelo no se entrena con ellas.

## Presentación de nombres, composición y estadísticas

- **Nombres.** Los partidos, bancadas y legisladores que la API publica todo en mayúsculas se muestran con mayúscula inicial (`legible` en `lib/texto.js`), sin cambiar letras ni agregar acentos. Las descargas conservan el texto oficial.
- **Composición.** Los hemiciclos de composición muestran a los legisladores en ejercicio según la API, sin los senadores vitalicios, que no ocupan ninguna de las 45 bancas. Los puntos no están en la ubicación real de las bancas.
- **Colores de partidos.** Identifican a cada partido y siempre van junto a su sigla o nombre. No implican valoración. Los partidos sin color propio llevan un color neutro.
- **Votos por tema.** La página muestra solo el reparto por partido. La tabla descargable conserva también el de bancadas.
- **Estadísticas.** Son recuentos propios sobre los datos abiertos. Una ley cuenta una vez por número. En "Por partido de sus autores", una ley que reúne varios proyectos cuenta una vez para cada partido con algún autor en cualquiera de ellos (#191). En "Por iniciativa", si esos proyectos tienen iniciativas distintas, la ley cuenta una sola vez, en una fila con las dos. La API no publica el género de los legisladores, por lo que no hay cifras por género.

## Listado de proyectos de ley

`/proyectos/` (`lib/proyectos.js`) parte de `proyectos.json`, con todos los proyectos de ley ingresados en el período según el listado general de la API, de cualquier iniciativa y estado. Suma los ingresados antes que figuran en `expedientes.json`, `votaciones.json`, `leyes.json`, `proyectos-recientes.json` y `decisiones-plenario.json`. Los textos son los oficiales. Los que no tienen votación nominal no entran en los cálculos de votos por partido.

La página empieza con el cuadro de temas de la portada, que aquí cuenta los proyectos de la lista en lugar de las leyes (`proyectosPorTema` en `lib/resumenTemas.js`, #178). Cada tema filtra la lista (`/proyectos/?tema=…`). La página de leyes termina con ese mismo cuadro y los cinco proyectos más recientes, y desde ahí se llega a la lista completa (#243).

### Búsqueda

Decisión de alcance (#104). `/buscar/` usa Pagefind con un índice estático que se genera al compilar (`sitio/scripts/indice-busqueda.js`). Incluye las fichas de las leyes sancionadas del período, las fichas de los legisladores y, como registros propios del índice, los proyectos de ley de `/proyectos/` que no son leyes sancionadas, porque no tienen página en el sitio.

- **Proyectos.** Se indexan el título completo y el expediente oficiales. Cada resultado muestra el título, el expediente y el estado oficial tal como lo publica la API, y enlaza a su expediente en SILpy, igual que `/proyectos/`.
- **Filtro.** "Todos", "Leyes" o "Proyectos de ley", con el filtro `tipo` del índice (`ley`, `proyecto`, `legislador`; `sitio/src/lib/busqueda.js`). Los legisladores aparecen con "Todos".
- **Peso.** El navegador descarga solo las partes del índice que necesita cada búsqueda.

## Decisiones sin votación nominal

Trámites de discusión en el plenario sobre proyectos de ley, con un resultado oficial que decide sobre el proyecto, sin votación nominal publicada (`lib/decisiones.js`). Salen de `tramitaciones.json` y `decisiones-plenario.json`, sin repetir trámites, con el mismo criterio de los avisos de Telegram. No hay votos individuales, por lo que no entran en gráficos ni cálculos. La lista cubre las leyes, los proyectos con votaciones nominales y los proyectos en trámite, así que puede no ser completa.

## Números de ley

El número de ley se usa como URL (`/leyes/{número}/`). El importador verifica en cada ejecución que ningún número del período figure en otra legislatura, comparando con el listado histórico completo de la API. El resultado se informa en el resumen de cada ejecución.

## Limitaciones conocidas

- La API no informa cuándo se modificó un registro: los cambios se detectan comparando descargas.
- El partido y la bancada de un legislador son un único valor por período, sin fecha. Los votos no reflejan cambios de bancada.
- El tema de cada proyecto sale solo de su acápite oficial, no del texto completo de la ley.
- "AUSENTE" en una votación no equivale a ausencia en la sesión: la métrica se llama "ausencias en votaciones nominales".
