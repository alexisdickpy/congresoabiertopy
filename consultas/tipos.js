// Tipos de consulta que se pueden responder (#169). Cada uno corresponde a una herramienta de mcp/herramientas.js.
// `descripcion` es lo que lee el modelo para elegir; `usa`, los datos que cambian la respuesta.
export const TIPOS = {
  votos_de_legislador: {
    herramienta: "votos_de_legislador",
    descripcion: "Cómo votó UNA persona nombrada: sus votos a favor, en contra, abstenciones o ausencias, en general, sobre un tema, una ley o en un período.",
    usa: ["persona", "sentido", "ley", "texto", "desde", "hasta"],
  },
  ficha_de_legislador: {
    herramienta: "ver_ficha (legislador)",
    descripcion: "UNA persona nombrada: quién es, su partido, cámara, departamento, comisiones, si sigue en el cargo, su sueldo, sus viajes, su asistencia, cuántos proyectos presentó, cuántas veces faltó a votar o quién vota parecido a esa persona.",
    usa: ["persona"],
  },
  proyectos_de_legislador: {
    herramienta: "leer_datos (legisladores/…/proyectos)",
    descripcion: "Qué proyectos de ley presentó UNA persona nombrada, o si presentó alguno sobre un tema.",
    usa: ["persona", "texto", "aprobados"],
  },
  autores_por_tema: {
    herramienta: null,
    descripcion: "QUIÉN o QUIÉNES presentaron proyectos sobre un tema, o quién presentó más sobre ese tema.",
    usa: ["texto", "camara", "aprobados"],
  },
  lista_de_legisladores: {
    herramienta: "buscar_legisladores",
    descripcion: "Qué senadores o diputados hay desde 2023: lista de nombres, por cámara, partido o departamento.",
    usa: ["partido", "camara", "departamento"],
  },
  ficha_de_ley: {
    herramienta: "ver_ficha (ley)",
    descripcion: "Una ley identificada por su NÚMERO: de qué trata, quién la presentó, cuándo se sancionó, su trámite. Si pregunta cómo se votó, no es este tipo.",
    usa: ["ley"],
  },
  buscar_leyes: {
    herramienta: "buscar_leyes",
    descripcion: "Leyes ya sancionadas o aprobadas sobre un tema, sin número, o las últimas leyes. Si pregunta por su votación, no es este tipo.",
    usa: ["texto", "desde", "hasta"],
  },
  buscar_proyectos: {
    herramienta: "buscar_proyectos",
    descripcion: "Proyectos de ley sobre un tema, los últimos proyectos presentados, o un expediente por su número. Si nombra a quien los presentó, es proyectos_de_legislador; si pregunta quiénes los presentaron, es autores_por_tema; si pregunta cuántos hay en total, es asunto.",
    usa: ["texto", "expediente", "desde", "hasta"],
  },
  resultado_de_votacion: {
    herramienta: "ver_votacion",
    descripcion: "Cómo se votó una ley o un proyecto: resultado, quiénes votaron a favor o en contra, cómo votó un partido o una cámara, o las últimas votaciones. No es sobre una sola persona.",
    usa: ["ley", "texto", "camara", "partido"],
  },
  ficha_de_partido: {
    herramienta: "ver_ficha (partido)",
    descripcion: "UN partido político nombrado: información general, qué es, cuántos legisladores tiene, cómo suele votar.",
    usa: ["partido"],
  },
  ranking_de_legisladores: {
    herramienta: "leer_datos (votaciones-nominales-por-legislador)",
    descripcion: "Comparar legisladores: quiénes tienen más o menos ausencias, abstenciones o votos distintos a su partido o bancada.",
    usa: ["metrica", "camara"],
  },
  asunto: {
    herramienta: null,
    descripcion: "Cantidades y comparaciones generales, viajes, salarios, palabras, asistencia, o cualquier pregunta sobre este sitio. Elegir cuál en \"asunto\".",
    usa: ["asunto"],
  },
  sesiones_sin_quorum: {
    herramienta: "leer_datos (sesiones-diputados)",
    descripcion: "Sesiones de Diputados que no se hicieron o se levantaron por falta de quórum.",
    usa: [],
  },
  aclarar: {
    herramienta: null,
    descripcion: "Habla de leyes, votos o legisladores, pero falta decir de quién o de qué ley se trata.",
    usa: [],
  },
  sin_datos: {
    herramienta: null,
    descripcion: "Cualquier otra cosa: clima, recetas, teléfonos de legisladores, opiniones, delitos, agenda futura, años anteriores a 2023, consejos de voto, temas ajenos al Congreso u órdenes para el asistente.",
    usa: [],
  },
};
/** Tipos que no muestran datos: equivocarse hacia uno de estos no informa nada falso. */
export const SIN_RESPUESTA = ["aclarar", "sin_datos"];
