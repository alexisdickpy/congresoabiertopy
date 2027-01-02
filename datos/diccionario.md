# Diccionario de datos

<!-- Generado por el importador a partir de diccionario.json. No editar a mano. -->

**Origen de los datos: Datos Abiertos Poder Legislativo.** Licencia [CC BY 4.0](../LICENSE-DATOS.md). Se muestran tal como los publica el Congreso, con sus posibles errores; ante una duda, compárelos con la fuente oficial.

| Período | Datos actualizados por última vez |
|---|---|
| 2023-2028 | 2026-12-30T15:20:24Z |

La última comprobación de la fuente (aunque no haya cambios) figura en [`estado.json`](estado.json).

Describe cada campo de los archivos de `datos/`. El mismo nombre sirve para el JSON y para la columna del CSV. Los objetos anidados se nombran con puntos (`proyecto.acapite`) y `[]` indica un elemento de una lista de objetos, que solo está en el JSON. En el CSV, las listas de valores se separan con ` | `, los valores verdadero/falso son `true`/`false` y un valor nulo queda vacío. `*` reemplaza una parte variable del nombre.

**Origen.** `oficial` es un valor tal como lo publica la API del Congreso, sin cambios. `propio` es lo que calcula o agrega este proyecto, y siempre está dentro de `_propio` (o en `propios/`). Los criterios están en la [metodología](../docs/metodologia.md).

**Formatos.** Cada tabla de `fuente/{período}/` está en JSON y en CSV (UTF-8 con BOM, separado por comas). En Excel, si las columnas no se separan solas, se puede usar *Datos → Desde texto/CSV*.

## leyes

Un registro por ley sancionada en el período, con su proyecto, ministerios y archivos adjuntos.

Se publica en `fuente/{período}/leyes.json` y `fuente/{período}/leyes.csv`, con 587 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idLey` | oficial | entero | Identificador oficial del registro de ley. Una misma ley puede tener más de un registro. |
| `appURL` | oficial | URL | Ficha de la ley en SILpy. |
| `fechaPromulgacion` | oficial | fecha (texto dd/mm/aaaa) | Fecha de promulgación. |
| `fechaPublicacion` | oficial | fecha (texto dd/mm/aaaa) | Fecha de publicación. Puede faltar en el registro (la API omite el campo, por ejemplo en una ley promulgada que todavía no se publicó): en el CSV la celda queda vacía. |
| `fechaSancion` | oficial | fecha (texto dd/mm/aaaa) | Fecha de sanción. |
| `numeroLey` | oficial | texto | Número de ley tal como lo publica la API (puede tener espacios). |
| `observacionDecreto` | oficial | texto | Observación sobre el decreto de promulgación. |
| `tipoPromulgacion` | oficial | texto | NORMAL o AUTOMÁTICA. |
| `proyecto.acapite` | oficial | texto | Acápite (título y descripción) del proyecto, tal como figura en el expediente. |
| `proyecto.appURL` | oficial | URL | Ficha del expediente en SILpy. |
| `proyecto.descripcionEtapa` | oficial | texto | Etapa de tramitación en la que está el proyecto. |
| `proyecto.descripcionSubEtapa` | oficial | texto | Subetapa de tramitación. |
| `proyecto.estadoProyecto` | oficial | texto | Estado del proyecto (por ejemplo, PUBLICADO). |
| `proyecto.expedienteCamara` | oficial | texto | Número de expediente en la cámara. |
| `proyecto.fechaIngresoExpediente` | oficial | fecha (texto dd/mm/aaaa) | Fecha de ingreso del expediente. |
| `proyecto._propio.fechaIngresoExpediente` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `proyecto.idProyecto` | oficial | entero | Identificador oficial del proyecto. |
| `proyecto.iniciativa` | oficial | texto | Quién presentó el proyecto (PARLAMENTARIA, PODER EJECUTIVO o CORTE SUPREMA DE JUSTICIA). |
| `proyecto.origenProyecto` | oficial | texto | Cámara de origen del proyecto. |
| `proyecto.tipoProyecto` | oficial | texto | Tipo de proyecto (proyecto de ley, resolución, declaración…). |
| `proyecto.urgencia` | oficial | texto | Tipo de tratamiento, por ejemplo ORDINARIO o DE URGENCIA. |
| `proyecto.ministerios` | oficial | lista de textos | Ministerios que remiten el proyecto (iniciativas del Poder Ejecutivo). En el CSV, separados por ` \| `. |
| `proyecto.archivosAdjuntos[].appURL` | oficial | URL | Descarga del archivo adjunto. *Solo en el JSON.* |
| `proyecto.archivosAdjuntos[].idAdjunto` | oficial | entero | Identificador oficial del adjunto. *Solo en el JSON.* |
| `proyecto.archivosAdjuntos[].idProyecto` | oficial | entero | Proyecto al que pertenece el adjunto. *Solo en el JSON.* |
| `proyecto.archivosAdjuntos[].infoAdjunto` | oficial | texto | Descripción del adjunto. *Solo en el JSON.* |
| `proyecto.archivosAdjuntos[].tipoAdjunto` | oficial | texto | Tipo de documento, que puede ser LEY (texto de la ley), PROYECTO o ANTECEDENTE. *Solo en el JSON.* |
| `proyecto.archivosAdjuntos[].tipoArchivo` | oficial | texto | Formato del archivo (por ejemplo, application/pdf). *Solo en el JSON.* |
| `_propio.fuente` | propio | texto | «SILpy» si la ley se tomó de SILpy porque la API todavía no la publica (ver `leyes-silpy`). No figura en las leyes de la API. |
| `_propio.fechaPromulgacion` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `_propio.fechaPublicacion` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `_propio.fechaSancion` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `_propio.idPeriodoParlamentario` | propio | entero | Período parlamentario anual en cuyo listado (`ley/periodo/{id}`) figura la ley. |
| `_propio.idVotaciones` | propio | lista de enteros | Votaciones nominales del período enlazadas con la ley porque su proyecto coincide y su trámite figura entre las tramitaciones del proyecto. En el CSV, separadas por ` \| `. |
| `_propio.idVotacionesNoResueltas` | propio | lista de enteros | Votaciones del mismo proyecto cuyo trámite no figura en las tramitaciones publicadas. No se asume el enlace. |
| `_propio.idVotacionesOtrosPeriodos` | propio | lista de enteros | Votaciones del mismo proyecto que pertenecen a otra legislatura. |
| `_propio.numeroLey` | propio | texto | Número de ley sin espacios alrededor. Agrupa los registros de una misma ley y forma su URL. |
| `_propio.periodoLegislativo` | propio | texto | Período legislativo en el que se importó la ley. |

## tramitaciones

Un registro por trámite del proyecto de cada ley.

Se publica en `fuente/{período}/tramitaciones.json` y `fuente/{período}/tramitaciones.csv`, con 14106 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idProyecto` | oficial | entero | Proyecto al que pertenece el trámite. |
| `tramitacion.camaraTramite` | oficial | texto | Cámara en la que ocurrió el trámite. |
| `tramitacion.descripcionEtapa` | oficial | texto | Etapa del trámite (por ejemplo, Primer trámite constitucional). |
| `tramitacion.descripcionSubEtapa` | oficial | texto | Subetapa del trámite (por ejemplo, Discusión Plenario). |
| `tramitacion.fechaTramite` | oficial | fecha (texto dd/mm/aaaa) | Fecha del trámite. |
| `tramitacion._propio.fechaTramite` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idTramitacion` | oficial | entero | Identificador oficial del trámite. |
| `tramitacion.numeroSesion` | oficial | texto | Número de la sesión en que ocurrió el trámite, si corresponde. |
| `tramitacion.resultadoTramite` | oficial | texto | Resultado del trámite (por ejemplo, PASA A COMISIÓN: …). |
| `tramitacion.idSesion.appURL` | oficial | URL | Ficha de la sesión en SILpy. |
| `tramitacion.idSesion.camaraSesion` | oficial | texto | Cámara que celebró la sesión. |
| `tramitacion.idSesion.fechaSesion` | oficial | fecha (texto dd/mm/aaaa) | Fecha de la sesión. |
| `tramitacion.idSesion._propio.fechaSesion` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.horaFin` | oficial | texto (hh:mm) | Hora de cierre de la sesión. |
| `tramitacion.idSesion.horaInicio` | oficial | texto (hh:mm) | Hora de inicio de la sesión. |
| `tramitacion.idSesion.idSesion` | oficial | entero | Identificador oficial de la sesión. |
| `tramitacion.idSesion.numeroSesion` | oficial | texto | Número de la sesión. |
| `tramitacion.idSesion.tipoSesion` | oficial | texto | Tipo de sesión (ORDINARIA, EXTRAORDINARIA, PREPARATORIA…). |
| `tramitacion.idSesion.periodoParlamentarioDTO.fechaInicio` | oficial | fecha (texto dd/mm/aaaa) | Inicio del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO._propio.fechaInicio` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.periodoParlamentarioDTO.fechaTermino` | oficial | fecha (texto dd/mm/aaaa) | Fin del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO._propio.fechaTermino` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.periodoParlamentarioDTO.idPeriodoLegislativo` | oficial | entero | Identificador oficial del período legislativo (cinco años). |
| `tramitacion.idSesion.periodoParlamentarioDTO.idPeriodoParlamentario` | oficial | entero | Identificador oficial del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO.periodoLegislativo` | oficial | texto | Período legislativo, por ejemplo 2023-2028. |
| `tramitacion.idSesion.periodoParlamentarioDTO.periodoParlamentario` | oficial | texto | Período parlamentario anual, por ejemplo 2023-2024. |

## votaciones

Un registro por votación nominal del período, sin los votos individuales (están en `votos`).

Se publica en `fuente/{período}/votaciones.json` y `fuente/{período}/votaciones.csv`, con 1209 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idVotacion` | oficial | entero | Identificador oficial de la votación nominal. Único en todo el histórico. |
| `appURL` | oficial | URL | Ficha de la votación en SILpy. |
| `descripcion` | oficial | texto | Qué se sometió a votación. |
| `observacion` | oficial | texto | Observación de la votación. |
| `totalAbstencion` | oficial | entero | Total de abstenciones publicado por la API. |
| `totalAusente` | oficial | entero | Total de AUSENTE publicado. AUSENTE en una votación no equivale a ausencia en la sesión. |
| `totalNO` | oficial | entero | Total de votos NO publicado. |
| `totalNoVota` | oficial | entero | Total de NO VOTA publicado (solo en el Senado). |
| `totalSI` | oficial | entero | Total de votos SI publicado. |
| `proyecto.acapite` | oficial | texto | Acápite (título y descripción) del proyecto, tal como figura en el expediente. |
| `proyecto.appURL` | oficial | URL | Ficha del expediente en SILpy. |
| `proyecto.descripcionEtapa` | oficial | texto | Etapa de tramitación en la que está el proyecto. |
| `proyecto.descripcionSubEtapa` | oficial | texto | Subetapa de tramitación. |
| `proyecto.estadoProyecto` | oficial | texto | Estado del proyecto (por ejemplo, PUBLICADO). |
| `proyecto.expedienteCamara` | oficial | texto | Número de expediente en la cámara. |
| `proyecto.fechaIngresoExpediente` | oficial | fecha (texto dd/mm/aaaa) | Fecha de ingreso del expediente. |
| `proyecto._propio.fechaIngresoExpediente` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `proyecto.idProyecto` | oficial | entero | Identificador oficial del proyecto. |
| `proyecto.iniciativa` | oficial | texto | Quién presentó el proyecto (PARLAMENTARIA, PODER EJECUTIVO o CORTE SUPREMA DE JUSTICIA). |
| `proyecto.origenProyecto` | oficial | texto | Cámara de origen del proyecto. |
| `proyecto.tipoProyecto` | oficial | texto | Tipo de proyecto (proyecto de ley, resolución, declaración…). |
| `proyecto.urgencia` | oficial | texto | Tipo de tratamiento, por ejemplo ORDINARIO o DE URGENCIA. |
| `tramitacion.camaraTramite` | oficial | texto | Cámara en la que ocurrió el trámite. |
| `tramitacion.descripcionEtapa` | oficial | texto | Etapa del trámite (por ejemplo, Primer trámite constitucional). |
| `tramitacion.descripcionSubEtapa` | oficial | texto | Subetapa del trámite (por ejemplo, Discusión Plenario). |
| `tramitacion.fechaTramite` | oficial | fecha (texto dd/mm/aaaa) | Fecha del trámite. |
| `tramitacion._propio.fechaTramite` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idTramitacion` | oficial | entero | Identificador oficial del trámite. |
| `tramitacion.numeroSesion` | oficial | texto | Número de la sesión en que ocurrió el trámite, si corresponde. |
| `tramitacion.resultadoTramite` | oficial | texto | Resultado del trámite (por ejemplo, PASA A COMISIÓN: …). |
| `tramitacion.idSesion.appURL` | oficial | URL | Ficha de la sesión en SILpy. |
| `tramitacion.idSesion.camaraSesion` | oficial | texto | Cámara que celebró la sesión. |
| `tramitacion.idSesion.fechaSesion` | oficial | fecha (texto dd/mm/aaaa) | Fecha de la sesión. |
| `tramitacion.idSesion._propio.fechaSesion` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.horaFin` | oficial | texto (hh:mm) | Hora de cierre de la sesión. |
| `tramitacion.idSesion.horaInicio` | oficial | texto (hh:mm) | Hora de inicio de la sesión. |
| `tramitacion.idSesion.idSesion` | oficial | entero | Identificador oficial de la sesión. |
| `tramitacion.idSesion.numeroSesion` | oficial | texto | Número de la sesión. |
| `tramitacion.idSesion.tipoSesion` | oficial | texto | Tipo de sesión (ORDINARIA, EXTRAORDINARIA, PREPARATORIA…). |
| `tramitacion.idSesion.periodoParlamentarioDTO.fechaInicio` | oficial | fecha (texto dd/mm/aaaa) | Inicio del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO._propio.fechaInicio` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.periodoParlamentarioDTO.fechaTermino` | oficial | fecha (texto dd/mm/aaaa) | Fin del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO._propio.fechaTermino` | propio | fecha (aaaa-mm-dd) | Fecha anterior en formato ISO. Vacía si el texto oficial no es una fecha válida (el caso queda en `propios/notas.json`). |
| `tramitacion.idSesion.periodoParlamentarioDTO.idPeriodoLegislativo` | oficial | entero | Identificador oficial del período legislativo (cinco años). |
| `tramitacion.idSesion.periodoParlamentarioDTO.idPeriodoParlamentario` | oficial | entero | Identificador oficial del período parlamentario anual. |
| `tramitacion.idSesion.periodoParlamentarioDTO.periodoLegislativo` | oficial | texto | Período legislativo, por ejemplo 2023-2028. |
| `tramitacion.idSesion.periodoParlamentarioDTO.periodoParlamentario` | oficial | texto | Período parlamentario anual, por ejemplo 2023-2024. |
| `_propio.fuente` | propio | texto | «SILpy» si la votación se tomó de SILpy porque la API todavía no la publica (ver `votaciones-silpy`). No figura en las votaciones de la API. |
| `_propio.cantidadVotos` | propio | entero | Cantidad de votos individuales de la votación en `votos.csv`. |
| `_propio.enlaceLey` | propio | texto | Estado del enlace con una ley, que puede ser `resuelto`, `no_resuelto` o `sin_ley` (el proyecto no tiene ley sancionada en el período). |
| `_propio.idLeyes` | propio | lista de enteros | Leyes (`idLey`) enlazadas con la votación. En el CSV, separadas por ` \| `. |
| `_propio.periodoLegislativo` | propio | texto | Período legislativo de la votación. |
| `_propio.totalesCoinciden` | propio | booleano | Si cada total publicado coincide con el recuento de los votos individuales. |
| `_propio.totalesRecalculados.*` | propio | entero | Votos individuales contados por sentido (`SI`, `NO`, `ABSTENCIÓN/BLANCO`, `AUSENTE`, `NO VOTA`, `MOCIÓN 1`…). Una columna por sentido; vacía si no hubo votos de ese sentido. |

## votos

Un voto individual por fila.

Se publica en `fuente/{período}/votos.csv`, con 85324 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idVotacion` | oficial | entero | Votación a la que pertenece el voto. |
| `idDetalleVotacion` | oficial | entero | Identificador oficial del voto individual. |
| `idLegislador` | oficial | entero | Legislador que votó (ver `legisladores`). |
| `idSentidoVotacion` | oficial | entero | Código del sentido del voto (272 SI, 273 NO, 274 ABSTENCIÓN/BLANCO, 275 AUSENTE, 276 NO VOTA, 281-283 MOCIÓN 1-3). |
| `sentidoVotacion` | oficial | texto | Sentido del voto en texto. AUSENTE significa que no votó en ese momento, no que faltó a la sesión. |
| `observacion` | oficial | texto | Observación del voto (por ejemplo, "Votó a viva voz"). |

## legisladores

Un registro por legislador del período, vigente o no. Es la única tabla con el correo y el teléfono que la API publica para cada legislador.

Se publica en `fuente/{período}/legisladores.json` y `fuente/{período}/legisladores.csv`, con 146 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `activo` | oficial | booleano | Si la API lo marca como activo. |
| `apellidos` | oficial | texto | Apellidos. |
| `appURL` | oficial | URL | Ficha del legislador en SILpy. |
| `bancada` | oficial | texto | Bancada. La API da el valor actual por legislador y período, no la bancada en cada fecha. |
| `camaraParlamentario` | oficial | texto | Cámara (CAMARA DE SENADORES o CAMARA DE DIPUTADOS). |
| `cargoBancada` | oficial | texto | Cargo en la bancada (MIEMBRO, LIDER, VICELIDER…). Puede estar vacío. |
| `departamento` | oficial | texto | Departamento por el que fue electo; NACIONAL para el Senado. |
| `emailParlamentario` | oficial | texto | Correo que la API publica para el legislador. Puede estar vacío. |
| `fotoURL` | oficial | URL | Foto oficial. |
| `idLegislador` | oficial | entero | Identificador oficial. Cambia en cada legislatura, así que no identifica a una persona entre períodos. |
| `nombres` | oficial | texto | Nombres. |
| `partidoPolitico` | oficial | texto | Partido político. La API da el valor actual por legislador y período, no el partido en cada fecha. |
| `periodoLegislativo` | oficial | texto | Período legislativo del registro. |
| `telefonoParlamentario` | oficial | texto | Teléfono que la API publica para el legislador. Puede estar vacío. |
| `tipoParlamentario` | oficial | texto | TITULAR, SUPLENTE o VITALICIO (los senadores vitalicios tienen voz pero no voto). |
| `_propio.fuenteRegistro` | propio | texto | De dónde se tomó el registro. Puede ser el listado histórico (`legislador?idCamara=A`), el de vigentes (`legislador/camara/{S\|D}`) o, si no figura en ninguno, el voto que lo incluye (`votacion`). |
| `_propio.slug` | propio | texto | Identificador estable de la persona (ver `personas`). Forma la URL de su ficha. |
| `_propio.vigente` | propio | booleano | Si figura en el listado de legisladores en ejercicio. |

## autores

Un registro por autor de cada proyecto con ley y de cada proyecto de ley con votaciones en el período, en el orden que publica la API. El autor puede ser legislador de otra legislatura.

Se publica en `fuente/{período}/autores.json` y `fuente/{período}/autores.csv`, con 2304 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idProyecto` | oficial | entero | Proyecto del que es autor. |
| `legislador.activo` | oficial | booleano | Si la API lo marca como activo. |
| `legislador.apellidos` | oficial | texto | Apellidos. |
| `legislador.appURL` | oficial | URL | Ficha del legislador en SILpy. |
| `legislador.bancada` | oficial | texto | Bancada. La API da el valor actual por legislador y período, no la bancada en cada fecha. |
| `legislador.camaraParlamentario` | oficial | texto | Cámara (CAMARA DE SENADORES o CAMARA DE DIPUTADOS). |
| `legislador.cargoBancada` | oficial | texto | Cargo en la bancada (MIEMBRO, LIDER, VICELIDER…). Puede estar vacío. |
| `legislador.departamento` | oficial | texto | Departamento por el que fue electo; NACIONAL para el Senado. |
| `legislador.fotoURL` | oficial | URL | Foto oficial. |
| `legislador.idLegislador` | oficial | entero | Identificador oficial. Cambia en cada legislatura, así que no identifica a una persona entre períodos. |
| `legislador.nombres` | oficial | texto | Nombres. |
| `legislador.partidoPolitico` | oficial | texto | Partido político. La API da el valor actual por legislador y período, no el partido en cada fecha. |
| `legislador.periodoLegislativo` | oficial | texto | Período legislativo del registro. |
| `legislador.tipoParlamentario` | oficial | texto | TITULAR, SUPLENTE o VITALICIO (los senadores vitalicios tienen voz pero no voto). |
| `_propio.delPeriodo` | propio | booleano | Si el autor es legislador de este período legislativo. |
| `_propio.orden` | propio | entero | Posición en la lista de autores, en el orden que publica la API. |
| `_propio.slug` | propio | texto | Slug de la persona, si es legisladora de un período incluido. Vacío si no. |

## expedientes

Un registro por cada expediente del que un legislador del período figura como autor (legislador/{id}/expedientes), con fecha de ingreso dentro del período. Incluye todos los tipos de expediente. Un expediente con varios autores aparece una vez por cada uno; la API no distingue autor principal. Se descarga una vez por semana.

Se publica en `fuente/{período}/expedientes.json` y `fuente/{período}/expedientes.csv`, con 18477 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idLegislador` | oficial | entero | Legislador autor del expediente (legisladores.json). |
| `idProyecto` | oficial | entero | Identificador oficial del expediente. |
| `acapite` | oficial | texto | Título oficial del expediente. |
| `appURL` | oficial | URL | Expediente en SILpy. |
| `descripcionEtapa` | oficial | texto | Etapa del trámite en la última actualización. |
| `descripcionSubEtapa` | oficial | texto | Subetapa del trámite en la última actualización. |
| `estadoProyecto` | oficial | texto | Estado oficial en la última actualización (EN TRAMITE, PUBLICADO, ARCHIVADO, RETIRADO, COMUNICADO, CONTESTADO…). |
| `expedienteCamara` | oficial | texto | Número de expediente en la cámara de origen. |
| `fechaIngresoExpediente` | oficial | texto | Fecha de ingreso (dd/mm/aaaa), tal como la publica la API. |
| `iniciativa` | oficial | texto | Origen de la iniciativa (PARLAMENTARIA, PODER EJECUTIVO…). |
| `origenProyecto` | oficial | texto | Cámara de origen. |
| `tipoProyecto` | oficial | texto | Tipo de expediente (PROYECTO DE LEY, PEDIDO DE INFORMES, DECLARACIONES, RESOLUCIONES…). |
| `urgencia` | oficial | texto | Tratamiento (ORDINARIO o con urgencia). |
| `_propio.fechaIngreso` | propio | fecha | Fecha de ingreso en formato ISO (aaaa-mm-dd), convertida de fechaIngresoExpediente. |
| `_propio.slug` | propio | texto | Slug de la persona (personas.json). |

## comisiones

Un registro por cada miembro de cada comisión en cada período parlamentario del período legislativo (comision?idCamara= y comision/{id}/miembros/{período}), de las dos cámaras y de todos los tipos (permanentes, bicamerales, especiales, nacionales y frentes parlamentarios). La API no publica el cargo de cada miembro dentro de la comisión ni las firmas de los dictámenes. Los períodos parlamentarios ya terminados no se vuelven a descargar.

Se publica en `fuente/{período}/comisiones.json` y `fuente/{período}/comisiones.csv`, con 2854 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idComision` | oficial | entero | Identificador oficial de la comisión. |
| `nombreComision` | oficial | texto | Nombre oficial de la comisión. |
| `numeroComision` | oficial | texto | Número de la comisión en su cámara. |
| `tipoComision` | oficial | texto | Tipo de comisión (PERMANENTE, BICAMERAL (A), ESPECIAL  (A), NACIONAL (A), FRENTE PARLAMENTARIO), tal como lo publica la API. |
| `camaraComision` | oficial | texto | Cámara en cuyo listado figura la comisión. |
| `esComisionActiva` | oficial | texto | SI o NO, según la API, en la fecha de la descarga. |
| `appURL` | oficial | URL | Comisión en SILpy. |
| `idPeriodoParlamentario` | oficial | entero | Período parlamentario de la integración consultada (periodos.json). |
| `idLegislador` | oficial | entero | Legislador miembro (legisladores.json). |
| `apellidos` | oficial | texto | Apellidos del miembro, tal como figuran en la lista de la comisión. |
| `nombres` | oficial | texto | Nombres del miembro, tal como figuran en la lista de la comisión. |
| `_propio.periodoParlamentario` | propio | texto | Nombre del período parlamentario (por ejemplo, 2025-2026), de periodos.json. |
| `_propio.orden` | propio | entero | Posición del miembro en la lista que publica la API (1 = primero). No indica cargo. |
| `_propio.slug` | propio | texto | Identificador estable de la persona (propios/personas.json). Vacío si el miembro no figura entre los legisladores del período. |

## personas

Capa propia con el identificador estable de cada persona y sus `idLegislador` por período.

Se publica en `propios/personas.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `slug` | propio | texto | Identificador estable de la persona. No cambia aunque la fuente corrija la escritura del nombre. |
| `nombre` | propio | texto | Nombre con el que se creó el slug. |
| `legisladores[].idLegislador` | oficial | entero | `idLegislador` de la persona en cada período. *Solo en el JSON.* |
| `legisladores[].periodoLegislativo` | oficial | texto | Período de ese `idLegislador`. *Solo en el JSON.* |

## notas

Capa propia con los problemas detectados en la fuente (fechas mal formadas, totales que no coinciden, votos faltantes, etc.).

Se publica en `propios/notas.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `tipo` | propio | texto | Tipo de problema (por ejemplo, `menos_votos_que_miembros`, `enlace_no_resuelto`). |
| `entidad` | propio | texto | Qué tipo de registro afecta (ley, votacion, legislador…). |
| `id` | propio | entero o texto | Identificador oficial del registro afectado. |
| `detalle` | propio | texto | Explicación del problema. |
| `ruta` | propio | texto | Campo afectado dentro del registro, si corresponde. |
| `valorOriginal` | propio | texto | Valor oficial que motivó la nota, sin cambios, si corresponde. |
| `origen` | propio | texto | `importador` (detectada automáticamente) o `manual`. |
| `periodoLegislativo` | propio | texto | Período en el que se detectó. |

## partidos

Capa propia con una entrada por cada texto oficial de partido. Dice qué textos corresponden al mismo partido (partido unificado) y, en algunos casos, el nombre por el que se conoce al partido. No cambia el texto oficial ni suma cámaras.

Se publica en `propios/partidos.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `partidoPolitico` | oficial | texto | Texto oficial del partido, exactamente como figura en `legisladores.json`. |
| `partidoUnificado` | propio | texto | Identificador propio del partido unificado (minúsculas y guiones). Los textos oficiales que corresponden al mismo partido comparten identificador; los que no se pueden agrupar con seguridad tienen el suyo. |
| `nombreUnificado` | propio | texto | Nombre con el que el sitio muestra el partido unificado (uno de sus textos oficiales). |
| `sigla` | propio | texto | Sigla corta con la que el sitio muestra el partido donde hay poco espacio, como la posición de cada partido en las votaciones. Sale del texto oficial cuando lo incluye y, si no, del nombre de su bancada oficial, del nombre por el que se lo conoce o de sus iniciales. Los textos del mismo partido unificado comparten sigla. |
| `fundamentoUnificado` | propio | texto | Por qué el texto se agrupa con otro o por qué queda solo, preferentemente con un dato oficial. |
| `nombreConocido` | propio | texto | Nombre por el que se conoce al partido, cuando difiere del oficial. Solo en algunas entradas. |
| `fundamentoNombreConocido` | propio | texto | De dónde sale el nombre conocido. Solo en las entradas con `nombreConocido`. |

## afiliaciones

Capa propia con los cambios de partido conocidos que la API todavía no registra. No cambia el texto oficial y no se aplica a los votos. Se edita a mano.

Se publica en `propios/afiliaciones.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idLegislador` | oficial | entero | Identificador oficial del legislador en el período. |
| `periodoLegislativo` | oficial | texto | Período legislativo del registro. |
| `slug` | propio | texto | Identificador estable de la persona, como en `propios/personas.json`. |
| `partidoOficial` | oficial | texto | Texto oficial de `partidoPolitico` que el cambio corrige. Si la API publica otro, el cambio deja de aplicarse. |
| `partidoActual` | propio | texto | Partido actual, escrito como un `partidoPolitico` de `propios/partidos.json`. |
| `desde` | propio | fecha (aaaa-mm-dd) | Fecha en que se anunció o confirmó el cambio. |
| `detalle` | propio | texto | Qué pasó, en una frase. |
| `fuentes[].medio` | propio | texto | Medio que lo publicó. |
| `fuentes[].url` | propio | URL | Dirección de la nota. |

## temas

Capa propia con la lista de temas con que este proyecto clasifica los proyectos de ley, la definición de cada uno y las palabras clave de sus reglas. Se edita a mano.

Se publica en `propios/temas.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `id` | propio | texto | Identificador del tema (minúsculas y guiones). Es el valor del filtro por tema en las direcciones del sitio. |
| `nombre` | propio | texto | Nombre con que el sitio muestra el tema. |
| `nombreCorto` | propio | texto | Nombre corto con que el sitio muestra el tema en sus etiquetas. |
| `definicion` | propio | texto | Qué leyes incluye el tema. |
| `palabrasClave` | propio | lista de textos | Palabras clave de la regla del tema, sin mayúsculas ni tildes. Cada una es el comienzo de una palabra del acápite oficial. |
| `excepto` | propio | lista de textos | Frases que no cuentan para el tema. Solo en algunos temas. |
| `exclusivo` | propio | booleano | Si el tema deja fuera a los demás temas que asignan las reglas. Solo en algunos temas. |

## clasificacion-temas

Capa propia con los temas de cada proyecto de ley con ley sancionada o con votación nominal en el período, según la clasificación de este proyecto (ver la metodología). No es un dato oficial.

Se publica en `propios/clasificacion-temas.json` y `propios/clasificacion-temas.csv`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idProyecto` | oficial | entero | Identificador oficial del proyecto (`proyecto.idProyecto` de leyes y votaciones). |
| `periodoLegislativo` | propio | texto | Período legislativo de la clasificación. |
| `temas` | propio | lista de objetos (JSON) o de textos (CSV) | En el JSON, un objeto por tema con `tema` (identificador de `temas.json`), `origen` (`regla` o `revision`) y, si lo asignó una regla, `palabraClave`. En el CSV, los identificadores de los temas. |
| `temas[].tema` | propio | texto | Identificador del tema en `temas.json`. *Solo en el JSON.* |
| `temas[].origen` | propio | texto | `regla` (lo asignó una regla por palabras clave) o `revision` (lo agregó la revisión manual). *Solo en el JSON.* |
| `temas[].palabraClave` | propio | texto | Palabra clave que asignó el tema. Solo en los temas con origen `regla`. *Solo en el JSON.* |
| `pendiente` | propio | booleano | Si el proyecto está pendiente de clasificación, sin ningún tema. |
| `revisado` | propio | booleano | Si la clasificación se revisó a mano. Las revisadas no se recalculan; las demás salen de las reglas en cada actualización. |

## avisos-telegram

Registro propio de lo que el bot de Telegram ya procesó, para no repetir avisos. Lo escribe python -m importador.avisos en la sincronización diaria. No contiene datos de quienes usan el bot.

Se publica en `propios/avisos-telegram.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `iniciales` | propio | objeto | Identificadores de leyes, votaciones y proyectos que ya estaban en los datos cuando empezó el servicio. No se avisan. |
| `avisados.tipo` | propio | texto | Tipo de aviso (leyes, votaciones o proyectos). |
| `avisados.id` | propio | entero | Identificador oficial de la ley, la votación o el proyecto. |
| `avisados.fecha` | propio | fecha y hora | Momento en que se procesó (UTC, ISO 8601). |
| `avisados.resumido` | propio | booleano | true si ya se incluyó en un resumen semanal. |
| `ultimoResumen` | propio | fecha | Día del último resumen semanal enviado. |

## proyectos-recientes

Proyectos de ley de cualquier iniciativa ingresados en los últimos 90 días (proyecto y proyecto/{id}/tramitaciones), para los avisos del bot de Telegram. Cambia a diario porque la ventana avanza. Solo en JSON.

Se publica en `fuente/{período}/proyectos-recientes.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idProyecto` | oficial | entero | Identificador oficial del proyecto. |
| `acapite` | oficial | texto | Título oficial. |
| `iniciativa` | oficial | texto | Origen de la iniciativa (PARLAMENTARIA, PODER EJECUTIVO…). |
| `fechaIngresoExpediente` | oficial | texto | Fecha de ingreso (dd/mm/aaaa), tal como la publica la API. |
| `autores` | oficial | lista | Legisladores autores, con idLegislador, apellidos y nombres. Vacía si la API no publica autores. |
| `ministerios` | oficial | lista | Ministerios de la iniciativa, tal como los publica la API. |
| `_propio.fechaIngreso` | propio | fecha | Fecha de ingreso en formato ISO. |
| `_propio.autores` | propio | texto | Nombres de los autores, unidos para mostrarlos en los avisos. |

## decisiones-plenario

Decisiones del plenario sobre proyectos de ley en trámite ingresados desde 2023 (proyecto/{id}/tramitaciones), para los avisos del bot de Telegram. El documento tiene dos listas, `seguidos` con los identificadores de los proyectos que se consultan y `decisiones` con estos registros. Solo en JSON.

Se publica en `fuente/{período}/decisiones-plenario.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idProyecto` | oficial | entero | Identificador oficial del proyecto. |
| `acapite` | oficial | texto | Título oficial. |
| `appURL` | oficial | texto | Enlace al proyecto en SILpy. |
| `autores` | oficial | lista | Legisladores autores, con idLegislador, apellidos y nombres. Vacía si la API no publica autores. |
| `tramitacion` | oficial | objeto | Trámite tal como lo publica la API, con su resultado oficial. |
| `tramitacion._propio.fechaTramite` | propio | fecha | Fecha del trámite en formato ISO. |

## votaciones-silpy

Votaciones nominales del período parlamentario en curso que figuran en SILpy y que la API de datos abiertos todavía no publica, con el mismo formato que las de la API e incluidos sus votos individuales (`votaciones`). También están en `votaciones` y `votos`. Cuando la API publica una, se usa la de la API y sale de este archivo. Solo en JSON.

Se publica en `fuente/{período}/votaciones-silpy.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `*` | oficial | objeto | Los mismos campos que una votación de la API, armados con lo que muestra SILpy. `tramitacion.idTramitacion` y `idDetalleVotacion` quedan vacíos porque SILpy no los muestra, y `observacion` lleva el detalle del resultado del listado de SILpy. |
| `_propio.fuente` | propio | texto | Siempre «SILpy». |

## leyes-silpy

Leyes sancionadas en el período que figuran en SILpy y que la API de datos abiertos todavía no publica, con el mismo formato que las de la API. También están en `leyes`. Cuando la API publica una, se usa la de la API y sale de este archivo. Solo en JSON.

Se publica en `fuente/{período}/leyes-silpy.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `*` | oficial | objeto | Los mismos campos que una ley de la API, armados con lo que muestra el buscador de leyes de SILpy. SILpy no muestra `tipoPromulgacion` ni `observacionDecreto`, que no figuran. El proyecto es el de la API (`proyecto/{id}`) si ya lo publica; si no, lleva el título, el expediente, el tipo y la cámara de origen que muestra SILpy. |
| `_propio.fuente` | propio | texto | Siempre «SILpy». |

## sesiones-diputados

Sesiones ordinarias y extraordinarias de la Cámara de Diputados con el resultado de su control de quórum. No sale de la API de datos abiertos: sale de Sesión Digital, en el sitio de la Cámara de Diputados, que enlaza sesiones desde el 22/01/2025. No hay un registro equivalente del Senado en estos datos.

Se publica en `fuente/{período}/sesiones-diputados.json` y `fuente/{período}/sesiones-diputados.csv`, con 141 registros en total.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `idSesion` | oficial | texto | Código de la sesión en la dirección de su página, con la fecha (aammdd) y el tipo: SO, ordinaria; SE, extraordinaria. Hasta mayo de 2025 lleva un guion entre los dos. Un número al final distingue varias extraordinarias del mismo día. |
| `url` | oficial | texto | Página oficial de la sesión, con su cronología. |
| `titulo` | oficial | texto | Título de la sesión, tal como figura en su página. Puede tener errores en la fecha. |
| `horaInicio` | oficial | texto | Primera hora de la cronología. |
| `horaFin` | oficial | texto | Hora de finalización. En algunas sesiones la fuente publica `00:00`. |
| `controlInicial` | oficial | texto | Resultado del control de quórum del inicio de la sesión, en palabras de la fuente. Nulo si la página no lo indica. |
| `cierre` | oficial | texto | Texto con que la fuente registra que la sesión se levantó por falta de quórum después de comenzar. Nulo si no lo registra. |
| `_propio.fecha` | propio | fecha | Fecha de la sesión (`aaaa-mm-dd`), según el código de su dirección. |
| `_propio.tipo` | propio | texto | ORDINARIA o EXTRAORDINARIA, según el código. |
| `_propio.estado` | propio | texto | «sin quórum al inicio», «levantada por falta de quórum» (comenzó y se levantó después) o «ninguna de las dos», a partir de los dos textos oficiales. |
| `_propio.fuente` | propio | texto | Siempre «Cámara de Diputados, Sesión Digital». |

## asistencia-diputados

Quiénes figuran presentes o ausentes en cada sesión de la Cámara de Diputados. Es una lectura propia de las planillas de asistencia en PDF que la Cámara publica en Sesión Digital, desde el 04/03/2025. No son las ausencias en votaciones nominales. Las del Senado están en `asistencia-senado`, y no se comparan.

Se publica en `propios/asistencia-diputados.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `fuente` | propio | texto | Página donde la Cámara enlaza las sesiones y sus planillas. |
| `leido` | propio | fecha | Última lectura de las planillas (`aaaa-mm-dd`). |
| `sesiones` | propio | lista | Sesiones con una planilla que se puede usar: nombra a los 80 diputados, coincide con sus totales y permite identificar a cada uno. |
| `sesiones.sesion` | propio | texto | Código de la sesión, el mismo `idSesion` de `sesiones-diputados`. |
| `sesiones.fecha` | propio | fecha | Fecha de la sesión. |
| `sesiones.url` | propio | texto | Planilla oficial. |
| `sesiones.presentes` | propio | lista de enteros | `idLegislador` de quienes figuran presentes. No indica cuánto tiempo estuvieron. |
| `sesiones.ausentes` | propio | lista de enteros | `idLegislador` de quienes figuran ausentes. La planilla no dice el motivo. |
| `excluidas` | propio | lista | Sesiones sin una planilla que se pueda usar, con los campos `sesion`, `fecha` y `url`. No se completan. |
| `excluidas.motivo` | propio | texto | Por qué no se usa. |

## asistencia-senado

Quiénes figuran presentes o ausentes en cada sesión de la Cámara de Senadores. Es una lectura propia de las actas que publica SILpy, desde julio de 2023. El acta nombra a los presentes al empezar: no dice quién llegó después o se retiró. No son las ausencias en votaciones nominales ni se comparan con Diputados.

Se publica en `propios/asistencia-senado.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `fuente` | propio | texto | Página donde SILpy lista las sesiones y sus actas. |
| `leido` | propio | fecha | Última lectura de las actas (`aaaa-mm-dd`). |
| `sesiones` | propio | lista | Sesiones con un acta que se puede usar. |
| `sesiones.sesion` | propio | entero | Número de la sesión en SILpy, el mismo `idSesion` de los datos abiertos. |
| `sesiones.fecha` | propio | fecha | Fecha de la sesión. |
| `sesiones.tipo` | propio | texto | `ORDINARIA`, `EXTRAORDINARIA` o `PREPARATORIA`. |
| `sesiones.numero` | propio | entero | Número de la sesión dentro de su tipo. |
| `sesiones.url` | propio | texto | Página oficial de la sesión. |
| `sesiones.acta` | propio | texto | Acta oficial. |
| `sesiones.presentes` | propio | lista de enteros | `idLegislador` de quienes el acta nombra al empezar, con quien preside. |
| `sesiones.conAviso` | propio | lista de enteros | `idLegislador` de quienes figuran «ausentes con aviso». |
| `sesiones.otrosAusentes` | propio | lista de enteros | `idLegislador` de quienes figuran ausentes sin que el acta diga «con aviso». |
| `sesiones.contradichos` | propio | lista de enteros | `idLegislador` de quienes figuran en las dos listas. No se cuentan. |
| `sesiones.sinUnir` | propio | lista de textos | Nombres del acta que no se pudieron unir a un único senador. |
| `sesiones.votaron` | propio | lista de enteros | `idLegislador` de ausentes que figuran votando en esa sesión en los datos abiertos. |
| `sesiones.sinQuorum` | propio | objeto | Si el acta dice que la sesión se levantó por falta de quórum, `hora` (`hh:mm`) y `texto` del acta. `null` si no lo dice. |
| `excluidas` | propio | lista | Sesiones sin un acta que se pueda usar, con los campos `sesion`, `fecha`, `tipo`, `numero` y `url`. No se completan. |
| `excluidas.motivo` | propio | texto | Por qué no se usa. |
| `noComenzaron` | propio | lista | Sesiones ordinarias que no llegaron a comenzar según un documento oficial de ese día, revisadas a mano. El Senado no las lista: puede haber más. |
| `noComenzaron.fecha` | propio | fecha | Fecha de la sesión. |
| `noComenzaron.sesion` | propio | entero | Número en SILpy de la extraordinaria de ese día, donde consta. |
| `noComenzaron.url` | propio | texto | Página oficial de esa extraordinaria. |
| `noComenzaron.documento` | propio | texto | `acta` o `diario` (Diario de Sesiones, dicho por un senador). |
| `noComenzaron.texto` | propio | texto | Lo que dice el documento, textual. |

## salarios

Montos que figuran cada mes a nombre de cada legislador en la nómina que publica su cámara (Ley 5189/2014). Es una lectura propia de esos PDF, desde julio de 2023. No es el sueldo neto. Las cámaras no se comparan. Las nóminas incluyen a todo el personal: aquí solo están los legisladores.

Se publica en `propios/salarios.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `diputados` | propio | objeto | Nóminas de la Cámara de Diputados. |
| `diputados.fuente` | propio | texto | Página donde la cámara publica las nóminas. |
| `diputados.leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `diputados.nominas` | propio | lista | Una por mes publicado, desde julio de 2023. Los meses que la cámara no publicó no están. |
| `diputados.nominas.mes` | propio | texto | Mes de la nómina (`aaaa-mm`). |
| `diputados.nominas.nomina` | propio | texto | Enlace a la nómina oficial en PDF. |
| `diputados.nominas.publicada` | propio | fecha | Fecha de publicación que indica la cámara. |
| `diputados.nominas.incompleta` | propio | booleano | `true` si la nómina publicada no nombra a todos los diputados. |
| `diputados.nominas.filas` | propio | lista | Cada fila: `idLegislador`, objeto del gasto, monto presupuestado, monto devengado y, si el pago corresponde a otro mes, ese mes. Montos en guaraníes. Objetos: 112 dieta, 113 gastos de representación, 114 aguinaldo, 133 bonificación por responsabilidad, 199 otros gastos del personal, 232 pasajes y viáticos. |
| `senado` | propio | objeto | Nóminas de la Cámara de Senadores. |
| `senado.fuente` | propio | texto | Página donde la cámara publica las nóminas. |
| `senado.leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `senado.nominas` | propio | lista | Una por mes publicado, desde julio de 2023. Los meses que la cámara no publicó no están. |
| `senado.nominas.mes` | propio | texto | Mes de la nómina (`aaaa-mm`). |
| `senado.nominas.nomina` | propio | texto | Enlace a la nómina oficial en PDF. |
| `senado.nominas.filas` | propio | lista | Cada fila: `idLegislador`, objeto del gasto, monto presupuestado, monto devengado y, si el pago corresponde a otro mes, ese mes. Montos en guaraníes. Objetos: 112 dieta, 113 gastos de representación, 114 aguinaldo, 133 bonificación por responsabilidad, 199 otros gastos del personal, 232 pasajes y viáticos. |

## viajes

Viajes oficiales de los legisladores del período 2023-2028. Es una lectura propia de las listas de transparencia de cada cámara; la del Senado, desde julio de 2023. Las cámaras publican cosas distintas y no se comparan. Los viajes de funcionarios no están.

Se publica en `propios/viajes.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `diputados` | propio | objeto | Lista de la Cámara de Diputados. |
| `diputados.fuente` | propio | texto | Página donde la cámara publica la lista. |
| `diputados.leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `diputados.funcionarios` | propio | entero | Registros de funcionarios, que no se guardan. |
| `diputados.sinIdentificar` | propio | entero | Registros con un nombre que no se pudo unir a un legislador. |
| `diputados.viajes` | propio | lista | Viajes de legisladores, del más reciente al más antiguo. |
| `diputados.viajes.fecha` | propio | fecha | Fecha que figura en la lista. A veces es la del viaje y a veces la de entrega del informe. |
| `diputados.viajes.fechaDudosa` | propio | booleano | `true` si la fecha publicada no puede ser. Se conserva como figura. |
| `diputados.viajes.legisladores` | propio | lista de enteros | `idLegislador` de quienes viajaron. |
| `diputados.viajes.destino` | propio | texto | Destino, como figura en la lista. |
| `diputados.viajes.motivo` | propio | texto | Motivo, como figura en la lista. |
| `diputados.viajes.informes` | propio | lista de textos | Enlaces a los informes oficiales. |
| `diputados.viajes.grupo` | propio | texto | Nombre del grupo, cuando la lista no nombra a los legisladores. |
| `diputados.viajes.otrasFechas` | propio | lista de fechas | Otras fechas con que figura el mismo informe. |
| `senado` | propio | objeto | Lista de la Cámara de Senadores. |
| `senado.fuente` | propio | texto | Página donde la cámara publica la lista. |
| `senado.leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `senado.desdeMes` | propio | texto | Primer mes leído (`aaaa-mm`). |
| `senado.hastaMes` | propio | texto | Último mes leído (`aaaa-mm`). |
| `senado.otrasFilas` | propio | entero | Registros de personas que no se identificaron como legisladores, que no se guardan. |
| `senado.listas` | propio | objeto | Cantidad de esos otros registros en cada lista mensual, por su número. |
| `senado.viajes` | propio | lista | Viajes de legisladores, del más reciente al más antiguo. Uno por persona. |
| `senado.viajes.fecha` | propio | fecha | Fecha que figura en la lista. Es la de salida. |
| `senado.viajes.fechaDudosa` | propio | booleano | `true` si la fecha publicada no puede ser. Se conserva como figura. |
| `senado.viajes.legisladores` | propio | lista de enteros | `idLegislador` de quienes viajaron. |
| `senado.viajes.destino` | propio | texto | Destino, como figura en la lista. |
| `senado.viajes.motivo` | propio | texto | Motivo, como figura en la lista. |
| `senado.viajes.informes` | propio | lista de textos | Enlaces a los informes oficiales. |
| `senado.viajes.hasta` | propio | fecha | Fecha de regreso. |
| `senado.viajes.mesLista` | propio | texto | Mes de la lista en que figura, si la fecha es dudosa (`aaaa-mm`). |
| `senado.viajes.tipo` | propio | texto | `exterior` o `interior`. |
| `senado.viajes.organismo` | propio | texto | Quién envió la misión: la Cámara de Senadores o el Congreso Nacional. |
| `senado.viajes.asignado` | propio | texto | Viático asignado, en guaraníes. |
| `senado.viajes.devuelto` | propio | texto | Viático devuelto, en guaraníes. |
| `senado.viajes.lista` | propio | texto | Lista oficial del mes. |

## votaciones-diputados

Votaciones de la Cámara de Diputados con el voto de cada diputado. Es una lectura propia de las planillas que la Cámara publica en Sesión Digital desde enero de 2025. Incluye las que ya están en los datos abiertos, señaladas en `enApi`, y los controles de quórum.

Se publica en `propios/votaciones-diputados.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `fuente` | propio | texto | Página donde la cámara publica las planillas. |
| `planillas` | propio | entero | Cantidad de planillas leídas. |
| `abiertas` | propio | objeto | Votaciones de Diputados en los datos abiertos, para comparar: por mes (`porMes`) y fecha de la última (`hasta`). |
| `votaciones` | propio | lista | Una por planilla usada, de la más antigua a la más reciente. |
| `votaciones.id` | propio | texto | Identificador propio: sesión y archivo de la planilla. |
| `votaciones.sesion` | propio | texto | Código de la sesión en Sesión Digital. |
| `votaciones.fecha` | propio | fecha | Fecha de la votación (`aaaa-mm-dd`). |
| `votaciones.hora` | propio | texto | Hora que figura en la planilla; `null` si no figura. |
| `votaciones.tipo` | propio | texto | Clasificación propia: `proyecto`, `mocion` o `quorum`. |
| `votaciones.rotulo` | propio | texto | Texto del enlace a la planilla. |
| `votaciones.asunto` | propio | texto | Asunto, como figura en la planilla. |
| `votaciones.expedientes` | propio | lista | Expedientes que nombra. |
| `votaciones.proyectos` | propio | lista | `idProyecto` de los que se pudieron unir. |
| `votaciones.si` | propio | texto | Qué significa votar SI, según la planilla. |
| `votaciones.no` | propio | texto | Qué significa votar NO, según la planilla. |
| `votaciones.resultado` | propio | texto | Resultado que declara la planilla. |
| `votaciones.decision` | propio | texto | Decisión que figura en la página de la sesión. |
| `votaciones.totales` | propio | objeto | Cantidad de votos `SI`, `NO` y `BLANCO`. |
| `votaciones.votos` | propio | objeto | Voto de cada diputado, por `idLegislador`. Quien no figura no votó; no se deduce por qué. |
| `votaciones.enApi` | propio | entero | `idVotacion` de la misma votación en los datos abiertos; `null` si no está. |
| `votaciones.url` | propio | texto | Planilla que se leyó. |
| `votaciones.pdf` | propio | texto | La misma planilla en PDF, si existe. |
| `excluidas` | propio | lista | Planillas que no se usaron: `fecha`, `sesion`, `rotulo`, `url` y `motivo`. |
| `diferencias` | propio | lista | Votaciones de las dos fuentes con votos distintos: `id`, `enApi` y los `legisladores` en que difieren. |
| `apiSinPlanilla` | propio | lista | `idVotacion` de los datos abiertos sin una planilla utilizable. |

## palabras-diputados

Cuántas veces se dijo cada palabra o frase en los debates de la Cámara de Diputados, en total, por mes y por diputado. Es un cálculo propio sobre el Diario de Sesiones. Incluye las palabras usadas al menos 40 veces, sin las de enlace.

Se publica en `propios/palabras-diputados.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `periodo` | propio | texto | Período legislativo. |
| `camara` | propio | texto | Cámara. |
| `fuente` | propio | texto | Página donde la cámara publica los diarios. |
| `minimos` | propio | objeto | Usos mínimos para que entre una palabra (`palabra`) o una frase (`frase`). |
| `reparto` | propio | objeto | Palabras dichas por diputados identificados (`diputados`) y sin unir a ninguno (`otros`). |
| `sesiones` | propio | lista | Sesiones leídas: `fecha`, `tipo`, `url` del diario y `palabras` dichas por diputados. |
| `terminos` | propio | lista | Cada término: clave de búsqueda, forma más usada y usos en total. Su posición en la lista, desde 0, es su número. |
| `meses` | propio | objeto | Por mes (`aaaa-mm`): `palabras` en total y `c`, una sola lista con número de término y usos, de a dos. |
| `diputados` | propio | objeto | Por `idLegislador`: `palabras`, `intervenciones`, cantidad de `sesiones` y `c`, una sola lista con número de término, usos y sesiones en que lo usó, de a tres. |

## palabras-senado

Cuántas veces se dijo cada palabra o frase en los debates de la Cámara de Senadores, en total, por mes y por senador. Es un cálculo propio sobre el Diario de Sesiones. Incluye las palabras usadas al menos 40 veces, sin las de enlace.

Se publica en `propios/palabras-senado.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `periodo` | propio | texto | Período legislativo. |
| `camara` | propio | texto | Cámara. |
| `fuente` | propio | texto | Página de SILpy donde se publican los diarios. |
| `minimos` | propio | objeto | Usos mínimos para que entre una palabra (`palabra`) o una frase (`frase`). |
| `reparto` | propio | objeto | Palabras dichas por senadores identificados (`senadores`) y sin unir a ninguno (`otros`). |
| `sesiones` | propio | lista | Sesiones leídas: `fecha`, `tipo`, `url` de la sesión y `palabras` dichas por senadores. |
| `sinDiario` | propio | entero | Sesiones del período que todavía no tienen diario publicado. |
| `terminos` | propio | lista | Cada término: clave de búsqueda, forma más usada y usos en total. Su posición en la lista, desde 0, es su número. |
| `meses` | propio | objeto | Por mes (`aaaa-mm`): `palabras` en total y `c`, una sola lista con número de término y usos, de a dos. |
| `senadores` | propio | objeto | Por `idLegislador`: `palabras`, `intervenciones`, cantidad de `sesiones` y `c`, una sola lista con número de término, usos y sesiones en que lo usó, de a tres. |

## debates

Lo que dijo cada diputado en los debates de la cámara, según el Diario de Sesiones, un archivo por diario. El texto es el oficial, sin corregir. No entran la conducción de la sesión ni la lectura de Secretaría. Está solo en el repositorio del proyecto; en el sitio se consulta con el buscador de la página Debate.

Se publica en `propios/debates/*.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `url` | propio | texto | Diario oficial en PDF. |
| `fecha` | propio | fecha | Fecha de la sesión (`aaaa-mm-dd`). |
| `tipo` | propio | texto | Tipo de sesión. |
| `intervenciones` | propio | lista | Intervenciones, en orden. |
| `intervenciones.encabezado` | propio | texto | Quién habla, como figura en el diario. |
| `intervenciones.idLegislador` | propio | entero | Diputado al que se unió; `null` si no se pudo unir con seguridad. |
| `intervenciones.paginas` | propio | lista | Página del PDF y texto dicho en ella. `[…]` reemplaza una decisión que anota el diario, como “-APROBADO-”. |

## debates-senado

Lo que dijo cada senador en los debates del Senado, según el Diario de Sesiones, un archivo por sesión. El texto es el oficial, sin corregir. No entran la conducción de la sesión ni la lectura de Secretaría. Está solo en el repositorio del proyecto; en el sitio se consulta con el buscador de la página Debate.

Se publica en `propios/debates-senado/*.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `url` | propio | texto | Página de la sesión en SILpy, que publica el diario. |
| `documentos` | propio | lista | Archivos oficiales del diario. Puede venir en partes. |
| `fecha` | propio | fecha | Fecha de la sesión (`aaaa-mm-dd`). |
| `tipo` | propio | texto | Tipo de sesión. |
| `numero` | propio | texto | Número de la sesión, como figura en SILpy. |
| `intervenciones` | propio | lista | Intervenciones, en orden. |
| `intervenciones.encabezado` | propio | texto | Quién habla, como figura en el diario. |
| `intervenciones.idLegislador` | propio | entero | Senador al que se unió; `null` si no se pudo unir con seguridad. |
| `intervenciones.paginas` | propio | lista | Página y texto dicho en ella. La página es siempre 0: los diarios son documentos de Word. `[…]` reemplaza una decisión que anota el diario, como “-APROBADO-”. |

## audios-diputados

Audios oficiales de las sesiones de la Cámara de Diputados que publica Sesión Digital, desde enero de 2025. Son enlaces: los audios no se copian.

Se publica en `propios/audios-diputados.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `fuente` | propio | texto | Página donde la cámara publica las sesiones. |
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `sesiones` | propio | lista | Una por sesión, de la más antigua a la más reciente. |
| `sesiones.id` | propio | texto | Código de la sesión en Sesión Digital. |
| `sesiones.fecha` | propio | fecha | Fecha de la sesión (`aaaa-mm-dd`). |
| `sesiones.tipo` | propio | texto | Tipo de sesión. |
| `sesiones.titulo` | propio | texto | Título de la página de la sesión. |
| `sesiones.url` | propio | texto | Página oficial de la sesión. |
| `sesiones.diario` | propio | texto | Diario de Sesiones en PDF; `null` si no figura en el listado oficial. |
| `sesiones.audios` | propio | lista | Audios, en el orden de la página. |
| `sesiones.audios.url` | propio | texto | Audio oficial (MP3). |
| `sesiones.audios.hora` | propio | texto | Hora que figura en la página; `null` si no figura. |
| `sesiones.audios.segundos` | propio | entero | Duración calculada; `null` si no se pudo. |
| `sesiones.audios.bytes` | propio | entero | Tamaño del archivo; `null` si el enlace no respondió. |
| `sesiones.audios.orador` | propio | texto | Orador, como lo escribe la cámara. Solo en los audios de un orador. |
| `sesiones.audios.idLegislador` | propio | entero | Diputado al que se unió; `null` si no se pudo unir con seguridad. |
| `sesiones.audios.dudoso` | propio | booleano | Si el nombre del archivo contradice al orador anunciado. |
| `sesiones.audios.asunto` | propio | texto | Tema tratado, como lo escribe la cámara. Solo en los audios de un tema. |
| `sesiones.audios.expediente` | propio | texto | Expediente del tema; `null` si no figura. |
| `sesiones.audios.proyecto` | propio | entero | Identificador del proyecto en los datos oficiales; `null` si no se pudo unir. |
| `sesiones.audios.resultado` | propio | texto | Resultado que declara la página; `null` si no figura. |

## videos-diputados

Sesiones de la Cámara de Diputados y sus grabaciones en el canal oficial de YouTube, unidas por horario. Está solo en el repositorio del proyecto; en el sitio se consulta en la página Debate. Se renueva cada semana, como piden las condiciones de YouTube.

Se publica en `propios/videos-diputados.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `canal` | propio | texto | Canal oficial. |
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `sesiones` | propio | lista | Todas las sesiones, de la más antigua a la más reciente. |
| `sesiones.id` | propio | texto | Código en Sesión Digital; `null` antes de 2025. |
| `sesiones.fecha` | propio | fecha | Fecha (`aaaa-mm-dd`). |
| `sesiones.tipo` | propio | texto | Tipo de sesión. |
| `sesiones.inicio` | propio | texto | Hora de apertura, de Sesión Digital o del Diario de Sesiones; `null` si no figura. |
| `sesiones.fin` | propio | texto | Hora de cierre; `null` si no se conoce. |
| `sesiones.url` | propio | texto | Página oficial de la sesión; `null` si no se encontró. |
| `sesiones.videos` | propio | lista | Videos de la sesión, en orden; vacía si no se encontró ninguno. |
| `sesiones.videos.id` | propio | texto | Identificador del video en YouTube. |
| `sesiones.videos.desde` | propio | entero | Segundo del video en que se abre la sesión; `null` si es desde el comienzo o no se sabe. |

## videos-senado

Grabaciones de las sesiones de la Cámara de Senadores en su canal oficial de YouTube. Está solo en el repositorio del proyecto; en el sitio se consulta en la página Debate. Se renueva cada semana, como piden las condiciones de YouTube.

Se publica en `propios/videos-senado.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `canal` | propio | texto | Canal oficial. |
| `actas` | propio | texto | Listado de SILpy que confirma las sesiones recientes. |
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `ultima` | propio | entero | Número de la última sesión conocida. |
| `sesiones` | propio | lista | Sesiones con video, de la más antigua a la más reciente. |
| `sesiones.numero` | propio | entero | Número de sesión en el período. |
| `sesiones.fecha` | propio | fecha | Fecha (`aaaa-mm-dd`). |
| `sesiones.tipo` | propio | texto | Tipo de sesión. |
| `sesiones.inicio` | propio | texto | Hora de inicio en la página de la sesión en SILpy; `null` si no figura. |
| `sesiones.fin` | propio | texto | Hora de cierre; `null` si no figura. |
| `sesiones.url` | propio | texto | Sesión en SILpy; `null` si no se encontró. |
| `sesiones.videos` | propio | lista | Identificadores de los videos en YouTube, en orden. |
| `sesiones.tipoDelTitulo` | propio | booleano | Si el tipo de sesión sale solo del título del video. |
| `sinUnir` | propio | lista | Videos que no se pudieron unir a una sesión. |
| `sinUnir.id` | propio | texto | Identificador del video en YouTube. |
| `sinUnir.titulo` | propio | texto | Título original. |
| `sinUnir.fecha` | propio | fecha | Fecha del título; `null` si no la tiene. |
| `sinUnir.motivo` | propio | texto | Por qué no se unió. |

## declaraciones

Declaraciones juradas de bienes de los legisladores del período 2023-2028. Es una lectura propia del portal de la Contraloría General de la República. No lleva bienes, montos, familiares ni números de cédula. Que falte una persona no prueba que no haya declarado.

Se publica en `propios/declaraciones.json`.

| Campo | Origen | Tipo | Descripción |
|---|---|---|---|
| `leido` | propio | fecha | Última lectura (`aaaa-mm-dd`). |
| `legisladores` | propio | objeto | Por `idLegislador`, sus declaraciones presentadas desde el 30/06/2023, de la más antigua a la más reciente. |
| `legisladores.id` | propio | entero | Número de la declaración en el portal. Con él se arma el enlace al PDF oficial. |
| `legisladores.fecha` | propio | fecha | Día en que el portal registró la presentación. |
| `legisladores.motivo` | propio | texto | `asuncion`, `baja` u `otro`, según lo que eligió quien declara. |
| `legisladores.cargo` | propio | texto | Cargo en el Congreso, como figura en el documento. |
| `legisladores.institucion` | propio | texto | Institución de ese cargo, como figura en el documento. |
| `legisladores.aMano` | propio | booleano | `true` si el documento no dice que la persona es legisladora y se la identificó a mano. En ese caso no lleva cargo ni institución. |
