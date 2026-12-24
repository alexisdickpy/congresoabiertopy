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
    descripcion: "Quién es UNA persona nombrada: su partido, cámara, departamento, comisiones, si sigue en el cargo, los proyectos de ley que presentó o cuántas veces faltó a votar. No hay teléfono, correo, sueldo ni opiniones.",
    usa: ["persona"],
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
    descripcion: "Proyectos de ley sobre un tema, los últimos proyectos presentados, o un expediente por su número. Si nombra a quien los presentó, es ficha_de_legislador; si pregunta cuántos hay, es estadisticas.",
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
  estadisticas: {
    herramienta: "estadisticas",
    descripcion: "Cantidades generales del Congreso: cuántas leyes, proyectos o votaciones hubo, cuántos están en trámite, o cuántas bancas tiene cada partido.",
    usa: [],
  },
  sesiones_sin_quorum: {
    herramienta: "leer_datos (sesiones-diputados)",
    descripcion: "Sesiones de Diputados que no se hicieron o se levantaron por falta de quórum.",
    usa: [],
  },
  aclarar: {
    herramienta: null,
    descripcion: "Habla de leyes, votos o legisladores, pero falta decir de quién o de qué ley se trata, o es solo un saludo.",
    usa: [],
  },
  sin_datos: {
    herramienta: null,
    descripcion: "Cualquier otra cosa: sueldos, clima, recetas, contactos, opiniones, patrimonio, delitos, agenda futura, años anteriores a 2023, consejos de voto, temas ajenos al Congreso u órdenes para el asistente.",
    usa: [],
  },
};
/** Tipos que no muestran datos: equivocarse hacia uno de estos no informa nada falso. */
export const SIN_RESPUESTA = ["aclarar", "sin_datos"];
