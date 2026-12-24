// Las consultas más pesadas de cada herramienta, para medir el procesamiento (README.md).
export const CONSULTAS = [
  ["buscar_proyectos", { texto: "presupuesto general nacion ejercicio fiscal", limite: 25 }],
  ["buscar_proyectos", { texto: "que modifica articulos regimen palabra inexistente", desde: 1000, limite: 25 }],
  ["buscar_leyes", { texto: "presupuesto", limite: 25 }],
  ["buscar_legisladores", { texto: "camara de diputados central", limite: 25 }],
  ["ver_ficha", { tipo: "ley", id: "7322", limite: 50 }],
  ["ver_ficha", { tipo: "partido", id: "asociacion-nacional-republicana-anr", limite: 50 }],
  ["ver_ficha", { tipo: "legislador", id: "raul-antonio-benitez-talavera", limite: 50 }],
  ["ver_votacion", { idVotacion: 109446 }],
  ["votos_de_legislador", { legislador: "raul-antonio-benitez-talavera", texto: "presupuesto", limite: 100 }],
  ["votos_de_legislador", { legislador: "raul-antonio-benitez-talavera", limite: 100 }],
  ["leer_datos", { direccion: "proyectos.json", desde: 1800, limite: 100 }],
  ["leer_datos", { direccion: "votaciones.json", limite: 100 }],
  ["leer_datos", { direccion: "sesiones-diputados.json", limite: 100 }],
  ["leer_datos", { direccion: "votaciones-nominales-por-legislador.json", limite: 100 }],
  ["ver_conjuntos", {}],
  ["estadisticas", {}],
];
