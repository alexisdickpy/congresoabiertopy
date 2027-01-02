// Único lugar donde se definen las URLs del sitio. Los componentes y páginas piden la
// dirección a este módulo y nunca la escriben a mano (ver docs/decisiones/0001-arquitectura.md).
// Si una URL publicada cambia, agregar una redirección permanente en public/_redirects.

/** Dirección pública del sitio. Es el único lugar que cambia al mudarlo a otro dominio (docs/seo.md). */
export const sitio = "https://congresoabiertopy.com";
/** Dirección completa de una ruta del sitio, para etiquetas de buscadores y redes sociales. */
export const absoluta = (ruta) => new URL(ruta, sitio).href;

export const inicio = () => "/";
export const leyes = () => "/leyes/";
/** Catálogo de leyes filtrado por un tema de la clasificación propia (#36). */
export const leyesPorTema = (tema) => `${leyes()}?${parametrosCatalogo.tema}=${encodeURIComponent(tema)}`;
export const ley = (numeroLey) => `/leyes/${encodeURIComponent(numeroLey)}/`;
/** Ancla (id) de cada votación dentro de la ficha de su ley. */
export const anclaVotacion = (idVotacion) => `votacion-${idVotacion}`;
export const votacionEnLey = (numeroLey, idVotacion) => `${ley(numeroLey)}#${anclaVotacion(idVotacion)}`;
export const legisladores = () => "/legisladores/";
/** Ancla de la lista en la página de legisladores, debajo de las vistas previas (#249). */
export const anclaListaLegisladores = "lista-de-legisladores";
/** Mapa de diputados por departamento (#65). */
export const mapaDiputados = () => "/legisladores/mapa/";
/** Ficha de una persona, con el slug de datos/propios/personas.json. */
export const legislador = (slug) => `/legisladores/${encodeURIComponent(slug)}/`;
/** Proyectos de ley presentados por un legislador (#27). */
export const expedientesLegislador = (slug) => `${legislador(slug)}expedientes/`;
/** La misma lista, filtrada por un estado oficial (en slug). */
export const expedientesPorEstado = (slug, estado) => `${expedientesLegislador(slug)}?${parametroEstadoVotos}=${encodeURIComponent(estado)}`;
export const buscar = () => "/buscar/";
export const datosAbiertos = () => "/datos/";
/** Editor de textos, Sveltia CMS (#231), y su configuración. No es una página para el público: nada la enlaza. */
export const editor = () => "/admin/";
export const editorConfiguracion = () => `${editor()}config.json`;
export const privacidad = () => "/privacidad/";
export const estadisticas = () => "/estadisticas/";
/** Sesiones de Diputados sin quórum o levantadas por falta de quórum (#185), y el ancla (id) de qué cubre. */
export const sesionesSinQuorum = () => "/sesiones-sin-quorum/";
/** Asistencia a las sesiones, una página por cámara ("diputados", #200, o "senadores", #223), y los datos que descarga. Persona elegida: ?quien=… */
export const asistencia = (camara = "diputados") => (camara === "senadores" ? "/asistencia-senado/" : "/asistencia-diputados/");
export const asistenciaDatos = (camara) => `${asistencia(camara)}datos.json`;
export const parametroQuien = "quien";
export const asistenciaDe = (idLegislador, camara) => `${asistencia(camara)}?${parametroQuien}=${idLegislador}`;
export const anclaSesionesEnEstadisticas = "sesiones-sin-quorum";
/** Sesiones del Senado levantadas o sin comenzar por falta de quórum, en su página de asistencia (#201). */
export const anclaQuorumSenado = "quorum";
export const quorumSenado = () => `${asistencia("senadores")}#${anclaQuorumSenado}`;
export const anclaAsistenciaEnEstadisticas = "asistencia-diputados";
export const anclaCoberturaSesiones = "que-cubre";
/** Listado oficial de sesiones de la Cámara de Diputados, fuente de esa página. */
export const sesionDigital = () => "https://diputados.gov.py/sesiones/sesion-digital";
export const proyectos = () => "/proyectos/";
/** Ancla (id) de los filtros y la lista en la página de proyectos, debajo del cuadro de temas (#178). */
export const anclaListaProyectos = "lista-de-proyectos";
/** Parámetro de la dirección de la lista de proyectos (?tema=…). */
export const anclaProyectosEnLeyes = "proyectos-de-ley";
/** Lista completa de proyectos, sin pasar por el cuadro de temas. */
export const listaDeProyectos = () => `${proyectos()}#${anclaListaProyectos}`;
export const parametroTemaProyectos = "tema";
/** Lista de proyectos filtrada por un tema de la clasificación propia. */
export const proyectosPorTema = (tema) => `${proyectos()}?${parametroTemaProyectos}=${encodeURIComponent(tema)}#${anclaListaProyectos}`;
/** Páginas del proyecto (#133): qué es, cómo colaborar y cómo escribir. */
export const sobreElProyecto = () => "/sobre-el-proyecto/";
export const colabora = () => "/colabora/";
export const contacto = () => "/contacto/";
/** Correo del proyecto (#130), visible en Contacto y Colabora con un botón para copiarlo (#140). */
export const correoContacto = "contacto@congresoabiertopy.com";
/** Enlace que abre un correo al proyecto en el programa de correo del visitante, con asunto si se pasa. */
export const correo = (asunto) => `mailto:${correoContacto}${asunto ? `?subject=${encodeURIComponent(asunto)}` : ""}`;
/** Parámetros de la dirección del formulario de contacto (?pagina=…&asunto=…) y ancla (id) del formulario. */
export const parametrosContacto = { pagina: "pagina", asunto: "asunto" };
export const anclaFormulario = "formulario";
/**
 * Formulario de contacto (#140), en la página de contacto. Con página o asunto, la dirección los lleva
 * y el formulario los completa solo; "Reportar un error" pasa la página desde la que se escribe.
 */
export const formularioContacto = ({ pagina, asunto } = {}) => {
  const partes = [
    pagina && `${parametrosContacto.pagina}=${encodeURIComponent(pagina)}`,
    asunto && `${parametrosContacto.asunto}=${encodeURIComponent(asunto)}`,
  ].filter(Boolean);
  return `${contacto()}${partes.length ? `?${partes.join("&")}` : ""}#${anclaFormulario}`;
};
/** Dirección que recibe el formulario: el Worker de contacto/ (contacto/wrangler.toml), en el mismo dominio. */
export const apiContacto = () => "/api/contacto";
export const sitemap = () => "/sitemap.xml";
/** Archivos internos del buscador (Pagefind), que los rastreadores no necesitan leer. */
export const archivosBuscador = () => "/pagefind/";
/** Imagen general de la vista previa al compartir (scripts/imagen-compartir.js). */
export const imagenCompartir = () => "/compartir.png";
/** Chat con IA (#245): página, servicio que responde (consultas/) y servicio local para probarla. */
export const chat = () => "/chat/";
/** Con este parámetro la página muestra solo el chat: es lo que abre la burbuja. */
export const parametroVentana = "ventana";
export const apiConsultas = () => "https://congresoabiertopy.com/api/consultas";
export const apiConsultasLocal = () => "http://localhost:8790/api/consultas";
/** Metodología; con sección, el ancla de esa parte (anclasMetodologia). */
export const metodologia = (seccion) => (seccion ? `/metodologia/#${seccion}` : "/metodologia/");
/** Secciones de la metodología a las que enlazan las fichas. */
/** Viajes oficiales (#199). Lo elegido: ?camara=…&buscar=…&anio=… */
export const viajesOficiales = () => "/viajes/";
export const parametrosViajes = { camara: "camara", buscar: "buscar", anio: "anio" };
export const viajesDeCamara = (camara, texto) =>
  `${viajesOficiales()}?${new URLSearchParams({ ...(camara === "senado" ? {} : { [parametrosViajes.camara]: camara }), [parametrosViajes.buscar]: texto })}#lista`;
export const anclaViajes = "viajes";
/** Declaraciones juradas de bienes (#46), con la cámara elegida: ?camara=… */
export const declaracionesJuradas = () => "/declaraciones-juradas/";
export const parametroCamaraDeclaraciones = "camara";
export const declaracionesDeCamara = (camara) => `${declaracionesJuradas()}${camara === "senado" ? "" : `?${parametroCamaraDeclaraciones}=${camara}`}`;
/** Bloques de la ficha de un legislador. */
export const anclaDeclaraciones = "declaraciones-juradas";
export const anclaPerfilTematico = "perfil-tematico";
/** Debate (#194, #198, #204), una página por cámara ("diputados" o "senadores"): palabras de los debates y buscador de lo que dijo cada uno (?buscar=…&quien=…), con los archivos que descarga. */
export const debate = (camara = "diputados") => (camara === "senadores" ? "/debate/senado/" : "/debate/");
export const debateGuia = (camara) => `${debate(camara)}guia.json`;
export const debateIndice = (n, camara) => `${debate(camara)}indice/${n}.json`;
export const debateTextos = (n, camara) => `${debate(camara)}textos/${n}.json`;
export const parametrosDebate = { buscar: "buscar", quien: "quien" };
export const anclaBuscadorDebate = "buscador";
/** Lo que se dijo con una palabra; con `quien`, solo un legislador (idLegislador). */
export const dichoEnDebate = (texto, quien, camara) =>
  `${debate(camara)}?${new URLSearchParams({ [parametrosDebate.buscar]: texto, ...(quien ? { [parametrosDebate.quien]: quien } : {}) })}#${anclaBuscadorDebate}`;
/** Audios y videos de las sesiones (#196, #197, #236), al final de /debate/, con los datos que descargan. */
export const anclaAudios = "escuchar";
export const anclaVideos = "ver";
export const debateAudiosDatos = () => `${debate()}audios.json`;
export const debateVideosDatos = () => `${debate()}videos.json`;
export const parametrosAudios = { sesion: "sesion", quien: "escuchar" };
export const debateAudios = (sesion) => `${debate()}?${parametrosAudios.sesion}=${encodeURIComponent(sesion)}#${anclaAudios}`;
/** Un video, desde el segundo en que empieza la sesión. */
export const youtube = (id, desde) => `https://www.youtube.com/watch?v=${id}${desde ? `&t=${desde}s` : ""}`;
/** Sección de la portada con lo que más se repite en los debates. */
export const anclaPalabras = "palabras";
/** Sección de /partidos/ y de /debate/ con las palabras de cada partido. */
export const anclaPalabrasPartidos = "palabras-de-cada-partido";
/** Bloque del salario en la ficha de un legislador. */
export const anclaSalario = "salario";
export const anclasMetodologia = {
  categorias: "categorias-de-voto",
  decisiones: "decisiones-sin-votacion-nominal",
  proyectos: "proyectos-de-ley",
  votosLegislador: "votos-de-cada-legislador",
  ausencias: "ausencias-en-votaciones-nominales",
  noVotaAbstencion: "no-vota-y-abstenciones",
  mayoria: "votos-distintos-a-la-mayoria",
  cuadroVotosDistintos: "cuadro-de-votos-distintos",
  unidadDeVoto: "unidad-de-voto-en-cada-partido",
  proyectosPorPartido: "proyectos-por-tema-y-partido",
  cuadroAusencias: "cuadro-de-ausencias",
  afiliacion: "partido-y-bancada",
  partidoUnificado: "partido-unificado",
  bancadas: "composicion-por-bancada",
  coincidencia: "coincidencia-de-votos",
  parecidos: "quienes-votan-parecido",
  apoyo: "quienes-apoyaron-al-ejecutivo",
  tiposDeVotacion: "que-votaciones-usa-cada-calculo",
  posicionPartidos: "posicion-de-cada-partido",
  masAjustadas: "votaciones-mas-ajustadas",
  observaciones: "observaciones-sobre-los-datos",
  temas: "temas-de-las-leyes",
  votosPorTema: "votos-de-partidos-y-bancadas-por-tema",
  perfilPartidos: "perfil-de-cada-partido",
  perfilTematico: "perfil-tematico-de-cada-legislador",
  testAfinidad: "test-de-afinidad",
  chat: "chat-con-ia",
  mapa: "mapa-de-diputados-por-departamento",
  expedientes: "expedientes-presentados",
  proyectosPorLegislador: "proyectos-por-legislador",
  comisiones: "comisiones",
  sesiones: "sesiones-y-quorum",
  asistencia: "asistencia-a-las-sesiones",
  salarios: "salarios",
  viajes: "viajes-oficiales",
  declaraciones: "declaraciones-juradas",
  debate: "palabras-de-los-debates",
  grabaciones: "audios-y-videos-de-las-sesiones",
  masVotaciones: "mas-votaciones-de-diputados",
  avisos: "avisos-del-bot-de-telegram",
  glosario: "glosario",
};

/** Laboratorio (#193): versión de prueba, solo en la rama `laboratorio`. Sin enlaces desde el sitio ni sitemap. */
export const laboratorio = () => "/laboratorio/";
/** Palabras de los debates de Diputados (#194), y los conteos que descarga su buscador. */
export const palabras = () => `${laboratorio()}palabras/`;
export const palabrasDatos = () => `${palabras()}datos.json`;
export const palabrasSenado = () => `${laboratorio()}palabras-senado/`;
export const palabrasSenadoDatos = () => `${palabrasSenado()}datos.json`;
/** Palabra elegida en el buscador (?palabra=…). */
export const parametroPalabra = "palabra";
/** Más votaciones de Diputados (#195), los datos de su explorador y la votación abierta (?votacion=…). */
export const votacionesLaboratorio = () => `${laboratorio()}votaciones/`;
export const votacionesLaboratorioDatos = () => `${votacionesLaboratorio()}datos.json`;
/** Buscador en los debates de Diputados (#198), que descarga los archivos de /debate/, y lo buscado (?buscar=…&quien=…). */
export const debates = () => `${laboratorio()}debates/`;
export const parametroBuscar = "buscar";
/** Audios de las sesiones de Diputados (#196), sus datos y lo elegido (?sesion=… o ?quien=…). */
export const audios = () => `${laboratorio()}audios/`;
export const audiosDatos = () => `${audios()}datos.json`;
export const parametroSesion = "sesion";
/** Videos de las sesiones del Senado (#197). */
export const videos = () => `${laboratorio()}videos/`;
/** Año elegido (?anio=…); lo buscado va en parametroBuscar. */
export const parametroAnio = "anio";
/** Viajes oficiales de los legisladores (#199). Cámara elegida: ?camara=senado o ?camara=diputados. */
export const viajes = () => `${laboratorio()}viajes/`;
export const parametroCamaraViajes = "camara";
/** Salarios de los legisladores (#52) y sus datos. Cámara: ?camara=…; legislador elegido: ?quien=… */
export const salarios = () => `${laboratorio()}salarios/`;
export const salariosDatos = () => `${salarios()}datos.json`;
/** Declaraciones juradas de bienes (#46). Cámara: ?camara=… */
export const declaraciones = () => `${laboratorio()}declaraciones/`;
/** Asistencia a las sesiones de Diputados (#200) y sus datos. Diputado elegido: ?quien=… */
export const asistenciaLaboratorio = () => `${laboratorio()}asistencia/`;
export const asistenciaLaboratorioDatos = () => `${asistenciaLaboratorio()}datos.json`;
/** Consultas en lenguaje natural (#169): página, servicio que responde y servicio local para probarla. */
export const consultas = () => `${laboratorio()}consultas/`;
/** Preguntale a un partido (#100). Lo elegido: ?partido=…&propuesta=… */
export const preguntale = () => `${laboratorio()}preguntale/`;
export const issue = (numero) => `${repositorio}/issues/${numero}`;

/** Repositorio público del proyecto: código, datos y licencias. */
const repositorio = "https://github.com/alexisdickpy/congresoabiertopy";
export const codigoFuente = () => repositorio;
export const licenciaCodigo = () => `${repositorio}/blob/main/LICENSE`;
export const licenciaDatos = () => `${repositorio}/blob/main/LICENSE-DATOS.md`;
export const metodologiaTecnica = () => `${repositorio}/blob/main/docs/metodologia.md`;

/** Bot de Telegram con los avisos de actividad del Congreso (bot/README.md). */
export const botTelegram = () => "https://t.me/CongresoAbiertoPyBot";

/** Archivo de datos/ servido en /datos/… con la misma ruta que en el repositorio. */
export const archivoDatos = (ruta) => `/datos/${ruta}`;
/** Archivo calculado por este proyecto en la compilación (lib/calculados.js), no guardado en datos/. */
export const archivoCalculado = (periodo, nombre, extension) => `/datos/calculados/${periodo}/${nombre}.${extension}`;

/** Documentación de la API pública (#205). Los archivos están en /api/v1/ (lib/api.js, docs/api.md). */
export const documentacionApi = () => "/datos/api/";
export const documentacionTecnicaApi = () => `${repositorio}/blob/main/docs/api.md`;
/** Cómo conectar un asistente de IA (#206), y la dirección del servidor: el Worker de mcp/ (mcp/wrangler.toml), en el mismo dominio. */
export const documentacionMcp = () => "/datos/mcp/";
export const documentacionTecnicaMcp = () => `${repositorio}/blob/main/mcp/README.md`;
export const servidorMcp = () => "/mcp";
/** Carpeta de la versión 1 de la API. Las direcciones publicadas no cambian; un cambio incompatible va en otra versión. */
export const carpetaApi = () => "/api/v1/";
/** Archivo de la API, con su ruta dentro de la versión ("leyes/7158.json"). */
export const archivoApi = (ruta) => `${carpetaApi()}${ruta}`;

/** Vista comparativa de votaciones nominales por legislador (ausencias, NO VOTA, abstenciones y votos distintos a la mayoría). */
export const votacionesNominales = () => "/legisladores/votaciones-nominales/";
/** Parámetro de la dirección de la vista comparativa (?orden=…). */
export const parametroOrdenComparativa = "orden";
/** Vista comparativa ordenada por una cifra (lib/ordenComparativa.js, ORDENES). */
export const votacionesNominalesOrdenadas = (orden) => `${votacionesNominales()}?${parametroOrdenComparativa}=${encodeURIComponent(orden)}`;

/** Proyectos de ley presentados por cada legislador: sección de la página de legisladores (#184). */
export const anclaProyectosPresentados = "proyectos-presentados";
export const proyectosPresentados = () => `${legisladores()}#${anclaProyectosPresentados}`;
/** Parámetro de la dirección de esa tabla (?orden=…, lib/ordenProyectos.js). */
export const parametroOrdenProyectos = "orden";

/** Rankings de más "rebeldes", más "presentes" y más "ausentes" (#57, #160); con sección, el ancla de esa lista (anclasRankings). */
export const rankings = (seccion) => (seccion ? `/rankings/#${seccion}` : "/rankings/");
/** Anclas (id) de cada lista de la página de rankings. */
export const anclasRankings = { rebeldes: "mas-rebeldes", presentes: "mas-presentes", ausentes: "mas-ausentes" };

/**
 * Direcciones publicadas que cambiaron, cada una con su redirección permanente en public/_redirects (la
 * compilación comprueba que estén). El cuadro de más "rebeldes" (#54) pasó a la página de rankings (#57) y
 * el índice de votos por tema pasó al final de la página de partidos (#124).
 */
export const redireccionesPermanentes = () => [
  { desde: "/legisladores/votos-distintos-al-partido/", hacia: rankings() },
  { desde: carpetaVotosPorTema(), hacia: votosPorTema() },
];

/** Votaciones con la posición de cada partido (#44); con año, la página de ese año. */
export const votaciones = (anio) => (anio ? `/votaciones/${encodeURIComponent(anio)}/` : "/votaciones/");
/** Página propia de una votación nominal (#45), con el número oficial de la votación. */
export const votacion = (idVotacion) => `${carpetaVotaciones()}${encodeURIComponent(idVotacion)}/`;
/** Carpeta de las páginas propias de las votaciones, que marcan "Votaciones" en el menú. */
export const carpetaVotaciones = () => "/votacion/";
/** Sección de /votaciones/ con las votaciones que publica solo la Cámara de Diputados (#195), una abierta con ?votacion=…, y lo que descarga. */
export const anclaMasVotaciones = "mas-votaciones-de-diputados";
export const parametroVotacion = "votacion";
export const masVotaciones = (id) => `${votaciones()}${id ? `?${parametroVotacion}=${encodeURIComponent(id)}` : ""}#${anclaMasVotaciones}`;
export const masVotacionesDatos = () => `${votaciones()}diputados.json`;
/** Decisiones del plenario sobre proyectos de ley sin votación nominal publicada. */
export const decisionesSinNominal = () => "/votaciones/sin-votacion-nominal/";
/**
 * Imágenes para compartir una votación (scripts/imagenes-votaciones.js), junto a su página. "horizontal"
 * para la vista previa del enlace; "vertical" para estados e historias.
 */
export const imagenVotacion = (idVotacion, formato) => `${votacion(idVotacion)}compartir-${formato}.png`;
/** Enlaces para compartir en WhatsApp y en X, sin scripts de esos servicios. */
export const compartirWhatsapp = (texto, url) => `https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`;
export const compartirX = (texto, url) => `https://x.com/intent/post?text=${encodeURIComponent(texto)}&url=${encodeURIComponent(url)}`;
/** Parámetros de la dirección de la página de un año de votaciones (?camara=…&estado=…&resultado=…&tema=…). */
export const parametrosVotaciones = { camara: "camara", estado: "estado", resultado: "resultado", tema: "tema" };

/** Coincidencia de votos entre partidos y entre bancadas; con grupo, la dirección que lo muestra (?grupo=…). */
export const coincidencia = (grupo) => (grupo ? `/coincidencia-de-votos/?grupo=${encodeURIComponent(grupo)}` : "/coincidencia-de-votos/");
/** Parámetro de la dirección de la coincidencia de votos (?grupo=…). */
export const parametroGrupoCoincidencia = "grupo";

/** Quiénes votan parecido (#159): mapa de coincidencias entre legisladores y comparador; con slug, el comparador en esa persona. */
export const parecidos = (slug) => (slug ? `/quienes-votan-parecido/?${parametroParecidos}=${encodeURIComponent(slug)}` : "/quienes-votan-parecido/");
/** Parámetro de la dirección del comparador (?legislador=…). */
export const parametroParecidos = "legislador";

/** Ancla de "Quiénes apoyaron al Ejecutivo" (#163), sección de la página de quiénes votan parecido. */
export const anclaApoyo = "apoyo-al-ejecutivo";
export const apoyo = () => `${parecidos()}#${anclaApoyo}`;

/**
 * Votos de partidos y bancadas por tema (#37); con tema (identificador de temas.json), la página de ese tema.
 * Sin tema, la sección de la página de partidos que reemplazó al índice /votos-por-tema/ (#124).
 */
export const votosPorTema = (tema) => (tema ? `${carpetaVotosPorTema()}${encodeURIComponent(tema)}/` : `/partidos/#${anclaVotosPorTema}`);
/** Carpeta de las páginas de cada tema, que marcan "Partidos" en el menú. Sin página propia desde #124. */
export const carpetaVotosPorTema = () => "/votos-por-tema/";
/** Ancla (id) de la sección de votos por tema en la página de partidos. */
export const anclaVotosPorTema = "votos-por-tema";
/** Sección de /partidos/ con la composición de cada cámara por bancada (#183). */
export const anclaBancadas = "bancadas";
/** Sección de /partidos/ "Pregúntale a un partido" (#100). Lo elegido: ?partido=…&propuesta=… */
export const anclaPreguntaPartido = "preguntale-a-un-partido";
export const parametroPartidoPregunta = "partido";
export const parametroPropuesta = "propuesta";
/** Sección de /partidos/ con la unidad de voto en cada partido (#176). */
export const anclaUnidadDeVoto = "unidad-de-voto";
/** Sección de /partidos/ con los temas en que se concentran los proyectos de cada partido (#178). */
export const anclaProyectosPorPartido = "proyectos-por-tema";

/** Partidos (#93): índice con la composición actual; con identificador (partido unificado, #42), el perfil temático de ese partido. */
export const partidos = (id) => (id ? `/partidos/${encodeURIComponent(id)}/` : "/partidos/");
/** Listado de legisladores filtrado por un partido unificado. */
export const legisladoresDePartido = (id) => `${legisladores()}?${parametrosLegisladores.partido}=${encodeURIComponent(id)}#${anclaListaLegisladores}`;

/** Test de afinidad (#63): preguntas basadas en votaciones nominales y coincidencia con partidos, bancadas y legisladores. */
export const testAfinidad = () => "/test-de-afinidad/";

/** Parámetros de la dirección del catálogo de leyes (?q=…&anio=…&camara=…&tema=…&orden=…). */
export const parametrosCatalogo = { texto: "q", anio: "anio", camara: "camara", tema: "tema", orden: "orden" };

/** Foto de un legislador reducida para su ficha (scripts/reducir-fotos.js). La original está en archivoDatos. */
export const fotoLegislador = (periodo, idLegislador) => `/fotos/${periodo}/${idLegislador}.jpg`;

/** La misma foto en tamaño chico, para las páginas con muchas fotos (quiénes votan parecido, #159). */
export const fotoChica = (periodo, idLegislador) => `/fotos/${periodo}/chicas/${idLegislador}.jpg`;

/** Parámetros de la dirección del listado de legisladores (?q=…&camara=…&partido=……). */
export const parametrosLegisladores = {
  texto: "q",
  camara: "camara",
  partido: "partido",
  bancada: "bancada",
  departamento: "departamento",
};

/** Parámetro de la dirección del historial de votos de una ficha de legislador (?estado=…). */
export const parametroEstadoVotos = "estado";

/** Parámetro de la dirección de la búsqueda (?q=…). */
export const parametroBusqueda = "q";

/** Votación en SILpy, para las que no están en datos/ (otra legislatura o enlace no resuelto). */
export const silpyExpediente = (idProyecto) => `https://silpy.congreso.gov.py/expediente/${idProyecto}`;
export const expedienteSilpy = (idProyecto) => `https://silpy.congreso.gov.py/expediente/${idProyecto}`;
export const votacionSilpy = (idVotacion) => `https://silpy.congreso.gov.py/votacion/${idVotacion}`;
