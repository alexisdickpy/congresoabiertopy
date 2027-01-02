# Laboratorio

Versión de prueba con nuevas fuentes públicas ([#193](https://github.com/alexisdickpy/congresoabiertopy/issues/193)). Vive en la rama `laboratorio`, que **no se integra en `main`** sin autorización de Alexis. Lo que se apruebe pasa al sitio con su propio Issue y su propio PR.

- **Enlace fijo:** https://laboratorio.observatorio-legislativo-py.pages.dev/laboratorio/
- **Páginas:** `sitio/src/pages/laboratorio/`, con sus componentes, cálculos y textos en `sitio/src/laboratorio/`. No están en el menú ni en el sitemap y piden no ser indexadas.
- **Datos:** `laboratorio/datos/`, separados de `datos/`.

## Palabras de los debates (#194)

```bash
python -m laboratorio.palabras   # después de laboratorio.debates: cuenta lo que ese programa dejó
python -m unittest discover -s laboratorio/pruebas -t .
```

Escribe `datos/palabras-diputados.json` con los conteos, sin el texto de los debates. No descarga nada: parte de `datos/debates/`. Al terminar informa cuánto texto no pudo unir a un diputado.

- **Fuente:** [Diario de Sesiones](https://diputados.gov.py/sesiones/diario-sesiones) de la Cámara de Diputados.
- **Reutilización:** la Ley 1328/98 de derecho de autor excluye de su protección los textos oficiales de carácter legislativo, con la obligación de respetar el texto y citar la fuente. Conviene confirmarlo con la cámara antes de pasar esta prueba al sitio.

## Buscador en los debates (#198)

```bash
python -m laboratorio.debates CARPETA   # CARPETA fuera del repositorio: guarda ahí unos 250 MB de PDF
python -m laboratorio.debates CARPETA --recientes   # solo los diarios nuevos y los de las últimas semanas
```

Necesita `curl` y el `pdftotext` de [Xpdf](https://www.xpdfreader.com/download.html), que viene con Git para Windows. Escribe un archivo por diario en `datos/debates/`, con cada intervención, su encabezado, el diputado al que se unió (o `null`) y el texto por página del PDF. Los diarios que no cambian dan el mismo archivo. `datos/debates-lectura.json` guarda el día de la última lectura y los diarios que no se usan. Después hay que correr `laboratorio.palabras`: una prueba exige que los dos cubran las mismas sesiones.

- **No sirve el `pdftotext` de Poppler**, el de casi todos los Linux: en estos PDF pega palabras y nombres. El programa se niega a usarlo.
- **`pdftotext -raw`** es necesario: sin esa opción, en las páginas de dos columnas se mezclan los oradores.

- **Reglas** compartidas con las palabras para separar oradores y unirlos a un diputado. No entran la conducción ni la lectura de Secretaría.
- **Texto:** el del PDF, sin corregir. Solo se quitan los encabezados de página, y las decisiones intercaladas ("-APROBADO-") se reemplazan por […].
- **Índice:** se arma al compilar (`sitio/src/laboratorio/debates.js`), sin servidor ni servicios externos. Son unos 2.150 archivos chicos y el navegador descarga solo los que necesita: unos 55 KB la primera vez, unos 40 KB por palabra (hasta 130 KB) y 5 KB por fragmento, ya comprimidos.
- **Reutilización:** el artículo 8 de la [Ley 1328/98](https://www.bacn.gov.py/leyes-paraguayas/908/ley-n-1328-de-derecho-de-autor-y-derechos-conexos) deja fuera de protección "los textos oficiales de carácter legislativo", con "la obligación de respetar los textos y citar la fuente". Por eso los fragmentos son literales y cada uno enlaza a su página.
- **Antes de pasarla al sitio:** confirmar la reutilización con la cámara y decidir qué hacer con las personas particulares que se nombran en los debates, porque un buscador las hace más fáciles de encontrar.

## Actualización automática (#217)

| Prueba | Quién la renueva | Cuándo |
|---|---|---|
| Debates, palabras, votaciones, audios, asistencia y salarios de Diputados; debates, palabras y asistencia del Senado; videos de las dos cámaras (#255) | `.github/workflows/laboratorio-diputados.yml` | Lunes |
| Datos oficiales y resto de la rama principal (#222) | `.github/workflows/laboratorio-datos.yml` | Lunes, antes que las demás |
| Viajes de Diputados | `.github/workflows/viajes.yml` | Lunes |
| Viajes y salarios del Senado; declaraciones juradas de las dos cámaras (#46) | `laboratorio.tarea_senado`, desde una computadora | Domingos |

La tarea de los datos oficiales une `main` a `laboratorio` y sube la unión solo si pasan todas las pruebas. Ante un conflicto o una prueba que falla no cambia nada y GitHub avisa por correo: la unión se hace a mano. También avisa si en `main` cambió alguna tarea de `.github/workflows`, porque GitHub no deja que otra tarea suba esos archivos: conviene unir `main` a mano al integrar un PR así.

Debates, votaciones, audios y asistencia comparten `laboratorio/renovacion.py`. Con `--recientes` se lee lo nuevo y las sesiones de los 60 días anteriores a la última lectura; un cambio en una más vieja no se ve hasta la próxima lectura completa (a mano en GitHub, con la opción "completa"). Si la Cámara no contesta, si una sesión que tenía material aparece vacía o si falta más del 5 %, el programa termina con error y queda la última copia. Las líneas `REVISAR` señalan una sola vez cada nombre sin unir, planilla que dejó de servir, audio que no contesta o diario ilegible o retirado.

Un diario que la Cámara quita de su lista se conserva, con `retirado`, mientras su PDF siga publicado y la lista no traiga otra versión (#251).

## Más votaciones de Diputados (#195)

```bash
python -m laboratorio.votaciones CARPETA   # CARPETA fuera del repositorio: guarda ahí las páginas y planillas
python -m laboratorio.votaciones CARPETA --recientes   # con una carpeta vacía: solo las últimas sesiones
```

Necesita `curl`. Descarga solo lo que falte y escribe `datos/votaciones-diputados.json`.

- **Fuente:** las planillas de votación de [Sesión Digital](https://diputados.gov.py/sesiones/sesion-digital), desde enero de 2025. La lista de sesiones sale de `datos/fuente/2023-2028/sesiones-diputados.json`.
- **Qué se usa:** la planilla cuya cantidad de nombres coincide con el total que declara y cuyos nombres corresponden, cada uno, a un único diputado. Las demás quedan en `excluidas`, con su motivo.
- **Nombres:** se unen por nombres y apellidos, con las iniciales. Los que no alcanzan están en `EQUIVALENCIAS`, en el módulo, cada uno con su explicación.
- **Ausentes:** la planilla no los nombra y no se deducen.
- **Tipo** (proyecto, moción, control de quórum): clasificación propia, según el rótulo del enlace y el texto de la planilla.
- **Comparación con los datos abiertos:** misma fecha, y votos idénticos o el mismo asunto con hasta un 25 % de votos distintos. Mandan los votos, porque la API asocia alguna votación a otro proyecto. Las que ya están llevan `enApi`; los votos distintos, en `diferencias`.
- Los votos no se mezclan con los oficiales de `datos/`: son otra fuente y se muestran aparte.

## Audios de las sesiones (#196)

```bash
python -m laboratorio.audios CARPETA   # la misma CARPETA que las votaciones: reutiliza las páginas de sesión
python -m laboratorio.audios CARPETA --recientes
```

Escribe `datos/audios-diputados.json`. No descarga los audios: pide los primeros 8 KB de cada uno para saber si el enlace funciona y cuánto dura. Conviene correrlo después de `laboratorio.debates` y `laboratorio.palabras`, de donde toma la lista de transcripciones.

- **Fuente:** las páginas de [Sesión Digital](https://diputados.gov.py/sesiones/sesion-digital), desde enero de 2025, con un MP3 por orador y otro por tema.
- **Alcance:** los oradores con audio propio son casi siempre los del espacio de oradores. Quien habla en el debate de un proyecto está dentro del audio del tema. No sirve para medir cuánto habló o trabajó alguien.
- **Nombres:** se unen a un diputado si hay una sola opción. Una errata se acepta solo si las iniciales del nombre del archivo la confirman. Si las iniciales contradicen al orador anunciado, el audio lleva `dudoso`, queda sin unir y la página lo avisa.
- **Reproducción:** desde el servidor de la Cámara y solo cuando alguien toca un audio.

## Asistencia a las sesiones de Diputados (#200)

```bash
python -m laboratorio.asistencia CARPETA   # la misma CARPETA que las votaciones, y después de ellas
python -m laboratorio.asistencia CARPETA --recientes
```

Necesita el `pdftotext` de Xpdf. Escribe `datos/asistencia-diputados.json`: presentes y ausentes de cada sesión, y en `excluidas` las sesiones que no se cuentan, con su motivo.

- **Fuente:** la planilla de asistencia que enlaza cada página de [Sesión Digital](https://diputados.gov.py/sesiones/sesion-digital), desde marzo de 2025. Hay dos formatos: una con casillas y el registro electrónico.
- **Qué se usa:** la planilla de esa sesión que nombra a los 80 diputados, con totales que coinciden y nombres que corresponden, cada uno, a un único diputado. Si da por ausente a alguien que votó ese día en esa sesión, no se usa.
- **Límites:** no hay motivos ni permisos. "Presente" es quien se registró, aunque se haya retirado. No es lo mismo que las ausencias en votaciones nominales.
- **La página** separa las sesiones que comenzaron de las que no, por falta de quórum.

## Videos del Senado (#197)

```bash
python -m laboratorio.videos CARPETA   # con la clave de la API de YouTube en la variable de entorno YOUTUBE_CLAVE
```

Escribe `datos/videos-senado.json`. La clave es gratuita, no se guarda en el repositorio y solo hace falta para leer la lista de videos.

- **Fuentes:** el [canal del Diario de Sesiones de la Cámara de Senadores](https://www.youtube.com/channel/UC2jP0uAygswKIUPqxG6Rw3A) y, para saber qué sesiones existen, el [listado de SILpy](https://silpy.congreso.gov.py/web/sesiones) (desde el año parlamentario en curso) y las votaciones nominales y decisiones del plenario de `datos/`.
- **Unión:** fecha, tipo y número del título tienen que coincidir. Los demás videos se listan aparte, con su motivo.
- **Tipo de sesión:** si ninguna de esas fuentes trae la sesión, alcanza con que las tramitaciones de `datos/` confirmen la fecha y el número. El tipo es entonces el del título (`tipoDelTitulo`) y la página lo avisa.
- **No se usa el aviso RSS** del canal: el `robots.txt` de YouTube pide que los programas no lo lean.
- **Renovación (#217):** las [políticas de la API](https://developers.google.com/youtube/terms/developer-policies) piden renovar o borrar a los 30 días lo que se guarda de ella. La lista se renueva cada lunes con `.github/workflows/laboratorio-diputados.yml`, que tiene la clave en un secreto. Si pasan más de 15 días sin leerla, la misma tarea avisa. Si llega a 30, hay que renovarla a mano o borrar `datos/videos-senado.json` y su página.
- **Si una lectura falla** o trae menos del 95 % de los videos que había, se conserva la última copia.

## Videos de Diputados (#236)

```bash
python -m laboratorio.videos_diputados CARPETA   # con la misma clave YOUTUBE_CLAVE
python -m laboratorio.videos_diputados --horas CARPETA_DE_DIARIOS   # una sola vez: horas de las sesiones anteriores a 2025
```

Escribe `datos/videos-diputados.json`. El [canal TV Cámara](https://www.youtube.com/channel/UCRVeQhiqhUAxRRUod7F-K3A) no dice en el título qué sesión es, así que cada transmisión se une a la sesión con la que coincide en el horario. Las reglas están al comienzo del módulo.

- **Horario de las sesiones:** desde 2025, `datos/fuente/2023-2028/sesiones-diputados.json`; antes, `datos/horas-diputados.json`, leído de los Diarios de Sesiones.
- **Comprobación del 26/12/2026:** 201 de 226 sesiones con video. En una muestra de 20 se miró la miniatura: en las que muestran la fecha en pantalla, coincide.
- **Renovación:** en la misma tarea y con el mismo plazo de 30 días que los del Senado.

## Viajes oficiales (#199)

```bash
python -m laboratorio.viajes CARPETA   # CARPETA fuera del repositorio: guarda ahí las listas ya leídas
python -m laboratorio.viajes CARPETA --camara senado --recientes   # con una carpeta vacía: solo lo nuevo y los últimos 4 meses
```

Escribe `datos/viajes.json`. El sitio del Senado falla a ratos: si se detiene, volver a correrlo sigue donde quedó.

- **Actualización (#215):** `.github/workflows/viajes.yml` lee Diputados cada lunes y confirma en esta rama. El Senado rechaza los pedidos de GitHub (403, comprobado el 24/12/2026) y no se intenta evitarlo: lo lee cada domingo `laboratorio.tarea_senado`, desde una computadora, con su propia copia del repositorio. Si una cámara lleva más de 15 días sin leerse, la tarea del lunes falla y GitHub avisa por correo. Con `--recientes`, un cambio en un mes más viejo no se ve hasta la próxima lectura completa.
- **Si una cámara falla** o trae menos del 95 % de los viajes que había, se conserva su última copia y el programa termina con error.

- **Fuentes:** las listas de transparencia de [Diputados](https://diputados.gov.py/transparencia/viajes-parlamentarios) y del [Senado](https://www.senado.gov.py/index.php/enlaces-adicionales/menu-transparencia-activa/sub-menu-detalles-de-viajes-nacionales-e-internacionales.html), esta desde julio de 2023. Van por separado: no se suman ni se comparan.
- **Gráficos:** las cuentas salen de `sitio/src/laboratorio/viajesGraficos.js`. La unidad es un legislador en un viaje. No cuentan los no realizados, los repetidos ni los que no nombran a los legisladores. Un país nuevo en las listas hay que agregarlo a `PAISES`: una prueba avisa.
- **Alcance:** solo legisladores del período. De las demás filas queda la cantidad, sin nombres. La lista del Senado no dice el cargo: se exige el primer apellido, y las erratas y los homónimos conocidos están en el módulo.
- **Fechas:** la de Diputados es a veces la del viaje y a veces la de entrada del informe. Las que no pueden ser se conservan y llevan `fechaDudosa`.
- **Viáticos:** solo los publica el Senado. Devolver todo no prueba que el viaje no se hizo: eso se muestra únicamente si la lista lo dice.

## Salarios de los legisladores (#52)

```bash
python -m laboratorio.salarios CARPETA   # CARPETA fuera del repositorio: guarda ahí las listas y los PDF ya leídos
python -m laboratorio.salarios CARPETA --camara senado --recientes   # con una carpeta vacía: solo lo nuevo y los últimos 2 meses
```

Escribe `datos/salarios.json`. Necesita el `pdftotext` de Xpdf, que en Windows viene con Git.

- **Actualización (#225):** las tareas semanales leen las nóminas nuevas, las que cambiaron de enlace y las de los últimos 2 meses. Los PDF van a una carpeta temporal y no se guardan. Si los salarios del Senado llevan más de 15 días sin leerse, falla la tarea del lunes de los viajes y GitHub avisa por correo.

- **Fuentes:** las nóminas mensuales de la Ley 5189/2014 de [Diputados](https://diputados.gov.py/transparencia/ley-5189) y del [Senado](https://www.senado.gov.py/index.php/enlaces-adicionales/menu-transparencia-activa/sub-menu-nominas-y-listados.html), desde julio de 2023. Van por separado: no se suman ni se comparan.
- **Datos personales:** los PDF traen a todo el personal, con su cédula. Quedan fuera del repositorio y solo se guarda, de cada legislador, el mes, el concepto y los montos. No copiar filas de los PDF en commits, Issues ni pruebas.
- **No es el sueldo neto.** Se muestra lo presupuestado y lo devengado, como los llama la nómina. En Diputados, lo devengado es menor en un porcentaje igual para todos; en el Senado casi siempre es igual.
- **Meses que faltan (comprobado el 24/12/2026):** Diputados no publicó marzo, mayo ni julio de 2024, y la nómina de julio de 2026 nombra a 38 de los 80 (`INCOMPLETAS`). No se completan.
- **Pagos de otro mes:** quedan con el mes que indica la nómina y no cuentan para el monto general.
- **Nombres:** si uno no se reconoce, no se guarda nada de esa cámara. Las erratas conocidas están en `EQUIVALENCIAS` y `MEZCLADOS`.
- **Si una cámara falla**, se conserva su última copia y el programa termina con error.


## Asistencia del Senado (#223)

```bash
python -m laboratorio.asistencia_senado CARPETA   # CARPETA fuera del repositorio: guarda ahí las actas
python -m laboratorio.asistencia_senado CARPETA --recientes   # las sesiones nuevas y las de los últimos 120 días sin acta
```

Escribe `datos/asistencia-senado.json` con las actas que publica SILPY, en Word o, si no hay, en PDF (necesita el `pdftotext` de Xpdf). Se pide una página a la vez, con pausa. No deduce la asistencia de nadie: los criterios están al comienzo de `asistencia_senado.py`. Corre cada lunes con los datos de Diputados y se publica en `/asistencia-senado/`. También anota la hora de las sesiones que el acta dice levantadas por falta de quórum (#201). Las que no llegaron a comenzar no están en SILPY: solo figuran las que un acta o un diario menciona, revisadas a mano. El programa avisa con "REVISAR" cuando un acta nueva parece mencionar otra.

## Diario de Sesiones y actas del Senado (#204 y #201)

```bash
python -m laboratorio.debates_senado CARPETA   # CARPETA fuera del repositorio: guarda ahí los Word
python -m laboratorio.debates_senado CARPETA --recientes   # solo las sesiones sin diario de los últimos 180 días
```

Escribe un archivo por sesión en `datos/debates-senado/`, las sesiones sin diario en `datos/debates-senado-lectura.json` y los conteos en `datos/palabras-senado.json`, con el formato de los de Diputados. No necesita nada instalado. La página es `/laboratorio/palabras-senado/`. La primera lectura tarda unos 40 minutos por la pausa entre pedidos.

- **Fuente:** la página de cada sesión en SILPY (`https://silpy.congreso.gov.py/web/sesion/ID`), que enlaza el acta y el Diario de Sesiones en Word.
- **El acta es un resumen:** nombra a los presentes, a los "ausentes con aviso" y a quienes opinaron, sin lo que dijeron. No sirve para contar palabras.
- **El Diario de Sesiones trae lo que dijo cada senador**, con su nombre antes de cada intervención. Se publica con demora.
- **Formatos:** casi todos son .docx; unos pocos son del Word viejo (.doc), que lee `word_viejo.py`.
- **Dos documentos en una sesión:** si son partes distintas se suman; si es el mismo cargado dos veces, cuenta una.
- **Sin unir:** los diputados e invitados que hablan en el Senado, y quien habla como presidente de una comisión, porque el diario no da su nombre.
- **Actualización (pendiente):** SILPY contesta a GitHub, que ya lee de ahí votaciones y leyes, así que va en `.github/workflows/laboratorio-diputados.yml`. Se suma al pasar la prueba al sitio, porque esa tarea corre desde `main`.
- **Falta de quórum:** solo se cuenta si el acta o el diario dice en la misma frase que la sesión se levantó por eso.
- **Lectura:** de a una página, con pausa y guardando copia. Si el sitio bloquea los pedidos, no se intenta evitarlo.

## Declaraciones juradas de bienes (#46)

```bash
python -m laboratorio.declaraciones            # abre solo las declaraciones nuevas
python -m laboratorio.declaraciones --completa # vuelve a abrir todas
```

No necesita nada instalado. La primera lectura tarda unos 15 minutos. El portal no contesta a los servidores de GitHub (comprobado el 31/12/2026), así que la corre `laboratorio.tarea_senado`. Escribe `datos/declaraciones.json`: de cada declaración, su número en el portal, el día, el motivo, el cargo y la institución.

- **Fuente:** el [Portal de Declaraciones Juradas](https://portaldjbr.contraloria.gov.py/portaldjbr/) de la Contraloría General de la República, sin cuenta ni captcha.
- **Reutilización:** el portal aplica la licencia de uso de la información pública (Ley 5282/2014, Decreto 4064): hay que citar la fuente y la fecha, y no sugerir respaldo oficial. Su aviso legal prohíbe además el uso comercial (Ley 5189/2014, artículo 5).
- **Datos personales:** los documentos traen la cédula de quien declara y datos de su familia. Se leen en memoria y no se guardan. No hay montos ni comparaciones de patrimonio.
- **Escaneados:** no se enlazan. Son de años anteriores y se vio uno con la fecha de nacimiento y la firma a la vista.
- **Los números de los documentos** ya cambiaron una vez en el portal. Cada lectura los vuelve a tomar de la lista, así que los enlaces se corrigen solos.
