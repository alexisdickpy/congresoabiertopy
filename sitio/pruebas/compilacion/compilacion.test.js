// Comprueba el sitio compilado (ejecutar después de npm run build).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { archivosDeLaApi, conjuntos, INDICE } from "../../src/lib/api.js";
import { leyes } from "../../src/lib/catalogo.js";
import { archivosDeDatos, estado, periodos } from "../../src/lib/datos.js";
import { detalleDeRegistro } from "../../src/lib/ficha.js";
import { archivosCalculados } from "../../src/lib/calculados.js";
import { MINIMO_EN_COMUN, porcentajeDe, TRAMOS } from "../../src/lib/comparador.js";
import { coincidencia, textoDeCoincidencia } from "../../src/lib/coincidencia.js";
import { comparativa, conProyectosDeLey, ficha, legisladores, listado } from "../../src/lib/legisladores.js";
import { mapaDeDiputados } from "../../src/lib/mapa.js";
import { observacionesDeLosDatos } from "../../src/lib/metodologia.js";
import { menuPrincipal, vistasDeAnalisis } from "../../src/lib/navegacion.js";
import { apoyo } from "../../src/lib/apoyo.js";
import { parecidos } from "../../src/lib/parecidos.js";
import { asistencia, asistenciaDe } from "../../src/lib/asistencia.js";
import { guaranies, salarioDe } from "../../src/lib/salarios.js";
import { viajes, viajesDe } from "../../src/lib/viajes.js";
import { declaracionesDe } from "../../src/lib/declaraciones.js";
import { perfilTematico } from "../../src/lib/perfilLegislador.js";
import { graficos } from "../../src/lib/viajesGraficos.js";
import { masVotaciones } from "../../src/lib/masVotaciones.js";
import { videos } from "../../src/lib/grabaciones.js";
import { palabras } from "../../src/lib/palabras.js";
import { sesionesDiputados } from "../../src/lib/sesiones.js";
import { composicionPorBancada } from "../../src/lib/bancadas.js";
import { ejemploDeUso } from "../../src/lib/ejemploPortada.js";
import { composicion, vistaPrevia } from "../../src/lib/portada.js";
import { siglasDePartidos } from "../../src/lib/partidos.js";
import { legible } from "../../src/lib/texto.js";
import * as rutas from "../../src/lib/rutas.js";
import { masAjustadas, votacionesDelAnio, votacionesDelPeriodo } from "../../src/lib/votaciones.js";
import { MINIMO_VOTACIONES_AUSENCIAS, masAusentes, masPresentes } from "../../src/lib/rankings.js";
import { votosDistintosAlPartido } from "../../src/lib/votosDistintos.js";
import { votosPorTema } from "../../src/lib/votosPorTema.js";
import { perfilesDePartidos } from "../../src/lib/perfilPartidos.js";
import { ORDENES as ORDENES_PROYECTOS } from "../../src/lib/ordenProyectos.js";
import { proyectosPorLegislador } from "../../src/lib/proyectosPorLegislador.js";
import { proyectosPorPartido } from "../../src/lib/proyectosPorPartido.js";
import { proyectosPorTema } from "../../src/lib/resumenTemas.js";
import { MINIMO_VOTANTES, unidadDeVoto } from "../../src/lib/unidadDeVoto.js";
import { escalaDelCuadro, nivelDe } from "../../src/lib/coincidencia.js";
import { compartirVotacion } from "../../src/lib/compartir.js";
import { CAMPOS, scriptTurnstile } from "../../src/lib/formulario.js";
import { datosDelTest, esPreliminar } from "../../src/lib/testAfinidad.js";
import { fijo, textos } from "../textos.js";
import { proyectosDeLey } from "../../src/lib/proyectos.js";
import { TIPOS_BUSQUEDA } from "../../src/lib/busqueda.js";

const dist = resolve(process.cwd(), "dist");
/** Archivo de una dirección del sitio; el ancla (#…) no cuenta. */
const pagina = (url) => join(dist, decodeURIComponent(url.split("#")[0]), "index.html");
const leer = (url) => readFileSync(pagina(url), "utf-8");
/** HTML con los espacios y saltos de línea seguidos reducidos a uno (compressHTML está desactivado). */
const texto = (url) => leer(url).replace(/\s+/g, " ");
/** Comillas y "&" tal como se leen en la página (el HTML las escribe como &quot;, &#39; o &amp;). */
const decodificar = (t) => t.replaceAll("&quot;", '"').replaceAll("&#34;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");
/** Sin el apodo "rebeldes" de los títulos, escrito con comillas angulares, rectas o tipográficas. */
const sinApodos = (t) => t.replace(/[«"“'‘]\s*(rebeldes)\s*[»"”'’]/gi, " ");
/** Todos los textos de un archivo de contenido, también los anidados. */
const todosLosTextos = (valor) =>
  typeof valor === "string" ? [valor] : valor && typeof valor === "object" ? Object.values(valor).flatMap(todosLosTextos) : [];

test("una ficha por número de ley", () => {
  for (const ley of leyes()) assert.ok(existsSync(pagina(ley.url)), `Falta la ficha ${ley.url}`);
});

test("cada ficha muestra autores, enlaces oficiales y todas sus votaciones", () => {
  for (const ley of leyes()) {
    const html = leer(ley.url);
    assert.ok(html.includes(fijo(textos.leyes.autores.iniciativaYAutores)), `Faltan los autores en ${ley.url}`);
    for (const registro of ley.registros) {
      if (registro.urlLey) assert.ok(html.includes(`href="${registro.urlLey}"`), `Falta el enlace a la ley en ${ley.url}`);
      if (registro.urlExpediente) assert.ok(html.includes(`href="${registro.urlExpediente}"`));
      const { votaciones } = detalleDeRegistro(registro);
      if (votaciones.cantidad === 0) assert.ok(html.includes(fijo(textos.leyes.votacionesDeLaLey.estaLeyNoTieneVotaciones)));
      else assert.ok(html.includes(fijo(textos.legisladores.ficha.partidoYBancadaSonLos)), `Falta el aviso de afiliación en ${ley.url}`);
      for (const v of votaciones.indice) {
        assert.ok(html.includes(`id="${v.ancla}"`) && html.includes(`href="#${v.ancla}"`), `Falta ${v.ancla} en ${ley.url}`);
      }
      for (const o of votaciones.otrosPeriodos) assert.ok(html.includes(`href="${o.url}"`));
    }
  }
});

test("tamaño razonable de las fichas", () => {
  for (const ley of leyes()) {
    const bytes = statSync(pagina(ley.url)).size;
    assert.ok(bytes < 1_000_000, `${ley.url} pesa ${bytes} bytes`);
  }
});

test("páginas fijas", () => {
  for (const url of [rutas.inicio(), rutas.leyes(), rutas.legisladores(), rutas.coincidencia(), rutas.votaciones(), rutas.buscar(), rutas.datosAbiertos(), rutas.metodologia(), rutas.privacidad(), rutas.sobreElProyecto(), rutas.colabora(), rutas.contacto()]) {
    assert.ok(existsSync(pagina(url)), `Falta ${url}`);
  }
});

test("el catálogo lista todas las leyes", () => {
  const html = leer(rutas.leyes());
  for (const ley of leyes()) assert.ok(html.includes(`data-numero="${ley.numero}"`), `Falta ${ley.numero}`);
});

test("cada página tiene la cita de la fuente y la fecha de actualización", () => {
  const { cita } = textos.general.sitio;
  const unLegislador = rutas.legislador(legisladores()[0].slug);
  for (const url of [rutas.inicio(), rutas.leyes(), rutas.ley(leyes()[0].numero), rutas.legisladores(), unLegislador, rutas.datosAbiertos()]) {
    const html = leer(url);
    assert.ok(html.includes(cita), `Falta la cita en ${url}`);
    assert.ok(html.includes(`datetime="${estado().ultimaComprobacion}"`), `Falta la fecha en ${url}`);
  }
});

test("índice de búsqueda generado, con leyes, legisladores y proyectos de ley (#104)", () => {
  assert.ok(existsSync(join(dist, "pagefind", "pagefind.js")));
  const entrada = JSON.parse(readFileSync(join(dist, "pagefind", "pagefind-entry.json"), "utf-8"));
  const proyectos = proyectosDeLey(periodos().find((p) => p.vigente).id).filter((p) => !p.ley && p.url);
  assert.ok(proyectos.length > 0);
  assert.equal(entrada.languages.es.page_count, leyes().length + legisladores().length + proyectos.length);
  const buscar = leer(rutas.buscar());
  for (const valor of [TIPOS_BUSQUEDA.todos, TIPOS_BUSQUEDA.ley, TIPOS_BUSQUEDA.proyecto]) assert.ok(buscar.includes(`name="tipo" value="${valor}"`), `Falta el filtro ${valor}`);
  assert.ok(buscar.includes(fijo(textos.buscar.pagina.queIncluye)));
  const ley = leer(leyes()[0].url);
  assert.ok(ley.includes(`data-pagefind-filter="tipo:${TIPOS_BUSQUEDA.ley}"`));
});

test("datos/ servido en /datos/ con las mismas rutas", () => {
  const html = leer(rutas.datosAbiertos());
  for (const { ruta } of archivosDeDatos()) {
    assert.ok(existsSync(join(dist, "datos", ruta)), `Falta ${ruta}`);
    assert.ok(html.includes(`href="${rutas.archivoDatos(ruta)}"`), `La página de descargas no enlaza ${ruta}`);
  }
});

test("una ficha por legislador, con su historial enlazado a las fichas de ley", () => {
  for (const persona of legisladores()) {
    const html = leer(persona.url);
    const cambio = persona.registros[0].cambioDePartido;
    assert.ok(html.includes(fijo(textos.legisladores.ficha[cambio ? "partidoActualizado" : "partidoYBancadaSonLos"])), `Falta el aviso de afiliación en ${persona.url}`);
    for (const f of cambio?.fuentes ?? []) assert.ok(html.includes(`href="${f.url}"`), `Falta la fuente en ${persona.url}`);
    for (const b of ficha(persona).bloques) {
      if (b.urlSilpy) assert.ok(html.includes(`href="${b.urlSilpy}"`));
      if (b.correo) assert.ok(html.includes(`href="mailto:${b.correo}"`), `Falta el correo en ${persona.url}`);
      if (b.foto) assert.ok(existsSync(join(dist, b.foto)), `Falta la foto ${b.foto}`);
      for (const l of b.autoria) assert.ok(html.includes(`href="${l.url}"`), `Falta la ley ${l.numero} en ${persona.url}`);
      for (const h of b.votos.historial) {
        for (const l of h.leyes) assert.ok(html.includes(`href="${l.url}"`), `Falta ${l.url} en ${persona.url}`);
        if (!h.leyes.length) assert.ok(html.includes(`href="${h.proyecto.url}"`), `Falta ${h.proyecto.url} en ${persona.url}`);
      }
      const filas = html.match(/<tr data-estado=/g)?.length ?? 0;
      assert.equal(filas, b.votos.historial.length, `Filas del historial en ${persona.url}`);
      if (b.votos.porEstado.length > 1) {
        assert.ok(html.includes("data-filtro-votos"), `Falta el filtro por estado en ${persona.url}`);
        for (const e of b.votos.porEstado) assert.ok(html.includes(`data-resumen-estado="${e.filtro}"`), `${persona.url} ${e.filtro}`);
      }
    }
    const bytes = statSync(pagina(persona.url)).size;
    // Con el salario mes a mes (#52), la ficha con más votos pasa de 500 kB (unos 48 kB comprimida).
    assert.ok(bytes < 550_000, `${persona.url} pesa ${bytes} bytes`);
  }
});

test("expedientes presentados: totales en la ficha y lista de proyectos de ley en su página, sin calificar", () => {
  const metodologia = `href="${rutas.metodologia(rutas.anclasMetodologia.expedientes)}"`;
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.expedientes}"`));
  const conLista = new Set(conProyectosDeLey().map((p) => p.slug));
  for (const persona of legisladores()) {
    const html = texto(persona.url);
    const b = ficha(persona).bloques[0];
    assert.ok(html.includes(fijo(textos.legisladores.ficha.expedientesPresentadosEnElPeriodo)), persona.url);
    assert.ok(html.includes(fijo(textos.legisladores.expedientes.expedientesIngresadosDesdeElInicio)), persona.url);
    assert.ok(html.includes(metodologia), persona.url);
    for (const t of b.expedientes.porTipo) assert.ok(html.includes(`<td>${t.tipo}</td><td class="numero">${t.cantidad}</td>`), `${persona.url} ${t.tipo}`);
    for (const e of b.expedientes.proyectosDeLey.porEstado) assert.ok(html.includes(e.texto), `${persona.url} ${e.estado}`);
    const lista = rutas.expedientesLegislador(persona.slug);
    assert.equal(html.includes(`href="${lista}"`), conLista.has(persona.slug), persona.url);
    assert.equal(existsSync(pagina(lista)), conLista.has(persona.slug), lista);
    if (!conLista.has(persona.slug)) continue;
    const sub = leer(lista);
    const filas = sub.match(/<tr data-estado=/g)?.length ?? 0;
    assert.equal(filas, ficha(persona).bloques.reduce((s, x) => s + x.expedientes.proyectosDeLey.total, 0), lista);
    for (const x of b.expedientes.proyectosDeLey.lista) assert.ok(sub.includes(`href="${x.url}"`), `${lista} ${x.id}`);
    assert.ok(sub.includes(`href="${persona.url}"`), lista);
    assert.ok(statSync(pagina(lista)).size < 300_000, `${lista} pesa ${statSync(pagina(lista)).size} bytes`);
  }
  const sitemap = readFileSync(join(dist, rutas.sitemap()), "utf-8");
  for (const persona of conProyectosDeLey()) {
    assert.ok(sitemap.includes(rutas.absoluta(rutas.expedientesLegislador(persona.slug))), persona.slug);
  }
});

test("comisiones en cada ficha, por período parlamentario, con enlace oficial y sin cargos", () => {
  const metodologia = `href="${rutas.metodologia(rutas.anclasMetodologia.comisiones)}"`;
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.comisiones}"`));
  for (const persona of legisladores()) {
    const html = texto(persona.url);
    const b = ficha(persona).bloques[0];
    assert.ok(html.includes(fijo(textos.legisladores.comisiones.segunLasListasDeMiembros)), persona.url);
    assert.ok(html.includes(metodologia), persona.url);
    assert.ok(html.indexOf("comisiones-legislador") < html.indexOf("data-votos"), `Las comisiones van en la cabecera: ${persona.url}`);
    for (const p of b.comisiones.periodos) {
      assert.ok(html.includes(fijo(textos.legisladores.comisiones.periodoParlamentario)), `${persona.url} ${p.nombre}`);
      for (const x of p.comisiones) assert.ok(html.includes(`href="${x.url}"`), `${persona.url} ${x.id}`);
    }
  }
});

test("ausencias en votaciones nominales en cada ficha, con su denominador y su lista", () => {
  const enlace = `href="${rutas.metodologia(rutas.anclasMetodologia.ausencias)}"`;
  for (const persona of legisladores()) {
    const html = leer(persona.url);
    const bloques = ficha(persona).bloques;
    assert.ok(html.includes(fijo(textos.legisladores.ficha.ausenciasEnVotacionesNominales)), persona.url);
    for (const b of bloques.filter((x) => x.ausencias.total > 0)) {
      assert.ok(html.includes(b.ausencias.texto), `Falta ${b.ausencias.texto} en ${persona.url}`);
      assert.ok(html.includes(enlace), `Falta el enlace a la metodología en ${persona.url}`);
      for (const x of b.ausencias.lista) assert.ok(html.includes(`href="${x.url}"`), `Falta ${x.url} en ${persona.url}`);
    }
    const filas = html.match(/<tr data-ausencia>/g)?.length ?? 0;
    assert.equal(filas, bloques.reduce((n, b) => n + b.ausencias.lista.length, 0), `Filas de ausencias en ${persona.url}`);
  }
});

test("NO VOTA y abstenciones en cada ficha, con su denominador y el enlace a la vista comparativa", () => {
  const metodologia = `href="${rutas.metodologia(rutas.anclasMetodologia.noVotaAbstencion)}"`;
  const vista = `href="${rutas.votacionesNominales()}"`;
  for (const persona of legisladores()) {
    const html = texto(persona.url);
    for (const b of ficha(persona).bloques.filter((x) => x.ausencias.total > 0)) {
      assert.ok(html.includes(fijo(textos.legisladores.ficha.noVotaYAbstencionesEn)), persona.url);
      assert.ok(html.includes(b.noVota.texto) && html.includes(b.abstencion.texto), persona.url);
      assert.ok(html.includes(metodologia) && html.includes(vista), persona.url);
    }
  }
});

test("votos distintos a la mayoría en cada ficha, con sus denominadores y su lista", () => {
  const metodologia = `href="${rutas.metodologia(rutas.anclasMetodologia.mayoria)}"`;
  for (const persona of legisladores()) {
    const html = leer(persona.url);
    const bloques = ficha(persona).bloques;
    for (const b of bloques.filter((x) => x.mayoria.emitidos > 0)) {
      assert.ok(html.includes(fijo(textos.legisladores.ficha.votosDistintosALaMayoria)), persona.url);
      assert.ok(html.includes(metodologia), `Falta el enlace a la metodología en ${persona.url}`);
      for (const c of [b.mayoria.bancada, b.mayoria.partido]) {
        if (c.total) assert.ok(html.includes(c.texto), `Falta ${c.texto} en ${persona.url}`);
      }
    }
    const filas = html.match(/<tr data-distinto>/g)?.length ?? 0;
    assert.equal(filas, bloques.reduce((n, b) => n + b.mayoria.lista.length, 0), `Filas de votos distintos en ${persona.url}`);
  }
});

test("vista comparativa: una fila por legislador con sus cinco cifras, fórmulas y títulos neutrales", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const html = texto(rutas.votacionesNominales());
  assert.ok(html.includes(fijo(textos.legisladores.comparativa.cifraDeCadaCategoriaVotaciones)));
  assert.ok(html.includes(fijo(textos.legisladores.comparativa.votosDistintosVotacionesEnQue)));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.mayoria)}"`));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.noVotaAbstencion)}"`));
  const filas = comparativa(periodo).camaras.flatMap((c) => c.filas);
  assert.equal(html.match(/<tr data-comparativa /g)?.length ?? 0, filas.length);
  for (const f of filas) {
    const fila = html.match(new RegExp(`<tr data-comparativa data-slug="${f.slug}"[^]*?</tr>`))?.[0] ?? "";
    assert.ok(fila.includes(`href="${f.url}"`), f.slug);
    for (const c of [f.ausencias, f.noVota, f.abstencion]) assert.ok(fila.includes(c.texto), `${f.slug} ${c.texto}`);
    for (const c of [f.mayoriaBancada, f.mayoriaPartido]) if (c.total) assert.ok(fila.includes(c.texto), `${f.slug} ${c.texto}`);
  }
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const calificativo = visible.match(/.{0,30}\b(mejor|peor|ranking|puesto|campe[oó]n|faltador|vago)\b.{0,20}/i);
  assert.ok(!calificativo, `"${calificativo?.[0]}"`);
  assert.ok(texto(rutas.legisladores()).includes(`href="${rutas.votacionesNominales()}"`));
});

test("proyectos de cada legislador: una fila por persona con sus cifras, enlaces que existen y sin ranking (#184)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const html = texto(rutas.legisladores());
  assert.ok(html.includes(`id="${rutas.anclaProyectosPresentados}"`));
  for (const c of proyectosPorLegislador(periodo)) {
    const panel = html.split(`data-camara="${c.camara}"`)[1].split("data-camara=")[0];
    const filas = panel.split('<tr data-legislador="').slice(1);
    assert.deepEqual(filas.map((f) => f.split('"')[0]), c.filas.map((f) => f.slug), c.camara);
    c.filas.forEach((f, n) => {
      assert.ok(filas[n].includes(`href="${f.url}"`), f.slug);
      const cifras = [...filas[n].matchAll(/<td class="cifra [^>]*>([^]*?)<\/td>/g)].map((x) => Number(x[1].replace(/<[^>]+>/g, "")));
      assert.deepEqual(cifras, [f.total, f.ley, f.tramite, f.archivados], f.slug);
      if (f.total) assert.ok(existsSync(join(dist, f.enlaces.total)), f.enlaces.total);
      for (const e of Object.values(f.enlaces)) if (e) assert.ok(filas[n].includes(`href="${e}"`), e);
    });
  }
  for (const o of ORDENES_PROYECTOS.filter((x) => x.valor)) assert.ok(html.includes(`data-orden="${o.valor}"`), o.valor);
  assert.ok(html.includes(fijo(textos.legisladores.proyectosPorLegislador.aviso)), "Falta el aviso");
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.proyectosPorLegislador)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.proyectosPorLegislador}"`), "Falta la sección en la metodología");
  assert.match(texto(rutas.estadisticas()).split('class="autores-leyes"')[1] ?? "", new RegExp(`href="${rutas.proyectosPresentados()}"[^>]*>${textos.estadisticas.pagina.verAnalisisCompleto}`));
  // El resumen por cámara, en Estadísticas, y sus diez legisladores con más proyectos convertidos en ley.
  for (const url of [rutas.estadisticas()]) {
    const resumen = texto(url).split('class="resumen-proyectos"')[1] ?? "";
    assert.ok(resumen.includes(`href="${rutas.proyectosPresentados()}"`), url);
    for (const c of proyectosPorLegislador(periodo)) {
      const panel = resumen.split(`data-resumen="${c.camara}"`)[1] ?? "";
      for (const k of ["total", "ley", "tramite", "archivados"]) assert.match(panel, new RegExp(`<strong[^>]*>${c.total[k].toLocaleString("es-PY")}</strong>`), `${url} ${c.camara} ${k}`);
    }
  }
});

test("sesiones sin quórum: un cuadro y una fila por sesión, con su enlace, y por qué cubre solo Diputados y desde cuándo", () => {
  const { id, fechaInicio } = periodos().find((p) => p.vigente);
  const url = rutas.sesionesSinQuorum();
  const html = leer(url);
  const s = sesionesDiputados(id);
  const tx = textos.sesiones.pagina;
  for (const t of s.tipos) {
    const panel = html.split(`data-tipo="${t.tipo}"`)[1].split("</section>")[0];
    assert.deepEqual([...panel.matchAll(/<a class="cuadro (\w+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]), t.anios.flatMap((a) => a.sesiones.map((x) => [x.estado, x.url])), t.tipo);
  }
  const filas = [...html.matchAll(/data-sesion="([^"]+)" data-estado="(\w+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(filas, [...s.sesiones].reverse().map((x) => [x.id, x.estado]));
  const visible = html.replace(/<(script|style)[^]*?<\/\1>/g, "").replace(/<[^>]+>/g, "");
  const cobertura = html.split(`id="${rutas.anclaCoberturaSesiones}"`)[1].split("</section>")[0];
  for (const titulo of [tx.coberturaDiputadosTitulo, tx.coberturaSenadoTitulo, tx.coberturaPersonasTitulo]) assert.ok(cobertura.includes(titulo), titulo);
  assert.ok(cobertura.includes(s.desde) && cobertura.includes(fechaInicio.split("-").reverse().join("/")), "Falta desde cuándo");
  assert.ok(visible.includes(`En ${s.conExtraordinaria} de las ${s.ordinariasSinInicio}`), "Falta el aviso de la extraordinaria del mismo día");
  const calificativo = visible.match(/.{0,30}\b(faltador|vagos?|faltazo|fracas[oó]|boicot|culpa)\b.{0,20}/i);
  assert.equal(calificativo, null, calificativo?.[0]);
  assert.ok(html.includes(`href="${rutas.sesionDigital()}"`) && html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.sesiones)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.sesiones}"`), "Falta la sección en la metodología");
  // En Estadísticas tiene su propia sección, con los mismos cuadros, no solo un enlace.
  const resumen = leer(rutas.estadisticas()).split(`id="${rutas.anclaSesionesEnEstadisticas}"`)[1] ?? "";
  assert.equal([...resumen.matchAll(/<a class="cuadro \w+"/g)].length, s.sesiones.length);
  assert.ok(resumen.includes(`href="${url}"`), "Estadísticas no enlaza la página");
});

test("asistencia a las sesiones (#200, #223): una página por cámara, con botones, columnas, listas y enlaces desde Rankings, Estadísticas y las fichas", () => {
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.asistencia}"`), "Falta la sección en la metodología");
  const listas = leer(rutas.rankings());
  for (const camara of ["senadores", "diputados"]) {
    const url = rutas.asistencia(camara);
    const html = leer(url);
    const a = asistencia(camara);
    assert.equal([...html.matchAll(/<span class="columna /g)].length, a.sesiones.length, url);
    assert.ok(!/<meta name="robots"[^>]*noindex/.test(html) && !html.includes("Versión de prueba"));
    assert.ok(html.indexOf(`href="${rutas.asistencia("senadores")}"`) < html.indexOf(`href="${rutas.asistencia("diputados")}"`), "Primero va el Senado");
    for (const g of a.grupos) assert.ok(html.includes(`data-grupo="${g.id}"`), g.id);
    const tarjeta = listas.indexOf(`titulo-enlace-asistencia-${camara}`);
    assert.ok(tarjeta > listas.indexOf(`id="${rutas.anclasRankings.ausentes}"`) && tarjeta < listas.indexOf(`id="${rutas.anclasRankings.presentes}"`), "La tarjeta va debajo de la lista de ausentes");
    for (const desde of [rutas.rankings(), rutas.estadisticas()]) assert.ok(leer(desde).includes(`href="${url}"`), `${desde} no enlaza ${url}`);
  }
  assert.ok(leer(rutas.sesionesSinQuorum()).includes(`href="${rutas.asistencia()}"`));
  for (const p of legisladores()) {
    const bloque = ficha(p).bloques.find((b) => b.periodoVigente);
    const camara = /SENADORES/i.test(bloque?.camara) ? "senadores" : "diputados";
    const cifra = bloque && asistenciaDe(bloque.id, camara).find((c) => c.id === "comenzaron");
    const pagina = leer(p.url);
    assert.equal(pagina.includes("data-asistencia"), Boolean(cifra), p.url);
    if (cifra) assert.ok(pagina.includes(`>${cifra.presentes} de ${cifra.total} (`) && pagina.includes(rutas.asistenciaDe(bloque.id, camara)), p.url);
  }
});

test("coincidencia de votos: un bloque por grupo, cifras con su denominador, fórmula y títulos neutrales", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const r = coincidencia(periodo);
  const html = texto(rutas.coincidencia());
  assert.ok(html.includes(fijo(textos.coincidencia.pagina.coincidenciaVotacionesEnQueLos)));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.coincidencia)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.coincidencia}"`));
  for (const cuadro of r.cuadros) {
    for (const f of cuadro.filas) for (const c of f.celdas) if (c) assert.ok(html.includes(c.fraccion), `${cuadro.camara} ${f.id}`);
  }
  assert.equal(html.match(/<tr data-cuadro-fila=/g)?.length ?? 0, r.cuadros.reduce((n, c) => n + c.filas.length, 0));
  const grupos = [...r.partidos, ...r.bancadas.flatMap((b) => b.grupos)];
  assert.equal(html.match(/ data-grupo="/g)?.length ?? 0, grupos.length);
  assert.equal(html.match(/<option value="/g)?.length ?? 0, grupos.length);
  for (const g of grupos) {
    const bloque = html.match(new RegExp(`<section class="grupo-coincidencia[^"]*" id="${g.valor}"[^]*?</table>`))?.[0] ?? "";
    assert.ok(bloque, `Falta el bloque ${g.valor}`);
    assert.equal(bloque.match(/<tr data-coincidencia/g)?.length ?? 0, g.filas.length, g.valor);
    for (const f of g.filas) {
      for (const c of f.celdas ?? [f]) assert.ok(bloque.includes(escapar(textoDeCoincidencia(c))), `${g.valor} / ${f.nombre}`);
    }
  }
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const calificativo = visible.match(/.{0,30}\b(mejor|peor|ranking|puesto|campe[oó]n|aliado|enemigo|traici[oó]n|leal)\b.{0,20}/i);
  assert.ok(!calificativo, `"${calificativo?.[0]}"`);
  assert.ok(texto(rutas.partidos()).includes(`href="${rutas.coincidencia()}"`));
  assert.ok(texto(rutas.votacionesNominales()).includes(`href="${rutas.coincidencia()}"`));
});

test("quiénes votan parecido (#159): mapa, listas y comparador con las cifras del cálculo, sin fotos incrustadas ni calificativos", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const url = rutas.parecidos();
  const html = texto(url);
  const { camaras } = parecidos(periodo);
  const datos = JSON.parse(leer(url).match(/id="datos-parecidos">([^]*?)<\/script>/)[1]);
  for (const [k, clave] of ["senado", "diputados"].entries()) {
    const c = camaras[k];
    const mapa = html.split(`data-mapa="${clave}"`)[1].split("</details>")[0];
    assert.equal(mapa.match(/class="persona"/g).length, c.personas.length, clave);
    assert.equal(mapa.match(/<section data-grupo-parecidos=/g).length, c.grupos.length, clave);
    // Cada grupo dice con palabras cuántas personas tiene: en los dos dibujos y en la lista.
    for (const g of c.grupos) assert.ok(mapa.split(`${g.length} ${clave === "senado" ? "senadores" : "diputados"}<`).length > 3, `${clave}: ${g.length}`);
    assert.equal(mapa.match(/class="foto-legislador[^"]*entre-dos/g)?.length ?? 0, c.personas.filter((p) => p.entreDos).length);
    for (const p of c.personas) {
      assert.ok(mapa.includes(`href="${p.url}"`), p.nombre);
      if (!p.foto) continue;
      assert.ok(mapa.includes(`src="${p.fotoChica}"`), p.nombre);
      const bytes = statSync(join(dist, p.fotoChica)).size;
      assert.ok(bytes < 8_000, `${p.fotoChica} pesa ${bytes} bytes`);
    }
    // El comparador sale armado para la primera persona: cada una de las demás, en su fila con su cifra.
    const comparador = html.split(`data-comparador="${clave}"`)[1].split('class="reserva"')[0];
    for (const [n, comun] of c.comun[0].entries()) {
      if (n === 0) continue;
      const ficha = comparador.match(new RegExp(`<li data-n="${n}"[^]*?</li>`))?.[0];
      assert.equal(Boolean(ficha), comun >= MINIMO_EN_COMUN, c.personas[n].nombre);
      if (ficha) assert.ok(ficha.includes(`${c.iguales[0][n]} de ${comun}`), c.personas[n].nombre);
    }
    assert.equal(comparador.match(/data-tramo="/g).length, TRAMOS.length);
    assert.equal(datos[clave].comun.length, (c.personas.length * (c.personas.length - 1)) / 2);
  }
  assert.ok(!html.includes("data:image"), "Las fotos no van incrustadas");
  // Incluye la sección de apoyo al Ejecutivo (#163), con todas sus listas; comprimida pesa menos de 60 kB.
  assert.ok(statSync(pagina(url)).size < 420_000, "La página pesa demasiado");
  assert.ok(html.includes(fijo(textos.parecidos.pagina.votarIgual)));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.parecidos)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.parecidos}"`));
  for (const otra of [rutas.partidos(), rutas.coincidencia(), rutas.legisladores()]) assert.ok(leer(otra).includes(`href="${url}"`), `${otra} no enlaza ${url}`);
  // En la portada, debajo de la coincidencia entre partidos: una cámara por vez, con todas las fotos y las mismas coincidencias.
  const portada = leer(rutas.inicio());
  const bloque = portada.split('data-analisis="parecidos"')[1].split("</section>")[0];
  assert.ok(portada.indexOf('data-analisis="coincidencia"') < portada.indexOf('data-analisis="parecidos"'));
  assert.deepEqual([...bloque.matchAll(/data-ver-mapa="([^"]+)"/g)].map((m) => m[1]), ["senado", "diputados"]);
  const resumen = JSON.parse(portada.match(/id="datos-parecidos">([^]*?)<\/script>/)[1]);
  for (const [k, clave] of ["senado", "diputados"].entries()) {
    const c = camaras[k];
    assert.equal(resumen[clave].cercanos.length, c.personas.length);
    for (const [a, cercanos] of resumen[clave].cercanos.entries()) for (const x of cercanos) assert.equal(x.porcentaje, porcentajeDe(c.iguales[a][x.n], c.comun[a][x.n]));
  }
  assert.equal(bloque.match(/class="foto-legislador/g).length, camaras.reduce((s, c) => s + c.personas.length, 0));
  for (const [k, c] of camaras.entries()) for (const g of c.grupos) assert.ok(bloque.includes(`${g.length} ${k === 0 ? "senadores" : "diputados"}<`), `Portada: ${g.length}`);
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const calificativo = visible.match(/.{0,30}\b(mejor|peor|ranking|aliad[oa]s?|alianza|pacto|enemig[oa]s?|traici[oó]n|leal(es)?|bloque|oficialista|opositor)\b.{0,20}/i);
  assert.ok(!calificativo, `"${calificativo?.[0]}"`);
});

test("quiénes apoyaron al Ejecutivo (#163): listas y dibujo con las cifras del cálculo, aviso de votaciones nominales y lenguaje neutral", () => {
  const url = rutas.parecidos();
  const html = texto(url).split(`id="${rutas.anclaApoyo}"`)[1];
  const tx = textos.apoyo.pagina;
  const { camaras } = apoyo(periodos().find((p) => p.vigente).id);
  const datos = JSON.parse(leer(url).match(/id="datos-apoyo">([^]*?)<\/script>/)[1]);
  for (const [k, clave] of ["senado", "diputados"].entries()) {
    const c = camaras[k];
    assert.equal(html.match(new RegExp(`class="persona fuera" data-de="${clave}"`, "g")).length, c.personas.length);
    for (const v of c.vistas) {
      const vista = html.split(`data-vista="${v.gobierno}-${clave}"`)[1].split("data-vista=")[0];
      assert.deepEqual(datos.camaras[clave].vistas[v.gobierno].grupos, v.grupos);
      if (!v.suficiente) {
        assert.ok(!vista.includes("data-grupo-apoyo"), `${v.gobierno} ${clave}: sin grupos`);
        continue;
      }
      for (const [g, personas] of v.grupos.entries()) {
        const bloque = vista.split(`data-grupo-apoyo="${g}"`)[1].split("</section>")[0];
        assert.equal(bloque.match(/<li/g)?.length ?? 0, personas.length);
        for (const n of personas) assert.ok(bloque.includes(`href="${c.personas[n].url}"`) && bloque.includes(`${v.cuentas[n].aFavor} de ${v.cuentas[n].emitidos}`), c.personas[n].nombre);
      }
      // Quien votó muy poco no queda en un grupo, pero se muestra con su nombre y sus cifras.
      const pocos = vista.split("data-pocos")[1]?.split("</ul>")[0] ?? "";
      assert.equal(pocos.match(/<li/g)?.length ?? 0, v.fuera.length);
      for (const n of v.fuera) assert.ok(pocos.includes(`href="${c.personas[n].url}"`), c.personas[n].nombre);
      for (const n of v.votaciones) assert.ok(vista.includes(`href="${c.votaciones[n].url}"`), String(c.votaciones[n].id));
    }
  }
  assert.ok(html.includes(fijo(tx.soloNominales)));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.apoyo)}"`));
  for (const ancla of [rutas.anclasMetodologia.apoyo, rutas.anclasMetodologia.tiposDeVotacion]) assert.ok(leer(rutas.metodologia()).includes(`id="${ancla}"`), ancla);
  for (const otra of [rutas.inicio(), rutas.parecidos(), rutas.legisladores()]) assert.ok(leer(otra).includes(`href="${rutas.apoyo()}"`), `${otra} no enlaza la sección`);
  assert.ok(!leer(rutas.inicio()).includes("dibujo-apoyo"), "La portada lleva solo el enlace");
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  assert.ok(!/\b(oficialis\w+|oposici[oó]n|opositor\w*|aliad[oa]s?|leal(es)?|traici[oó]n)\b/i.test(visible));
  assert.ok(!/\bausen/i.test(visible), "Se dice \"sin voto emitido\"");
  assert.ok(!/\d ?%/.test(visible.replace(fijo(tx.notaDivididas), "").replace(/\d+% votó distinto/, "")), "Sin porcentajes por persona");
});

/** Si una lista de un ranking tiene al legislador con su enlace, su foto (si la tiene), su partido y su cifra. */
function itemRanking(html, f, cifra = "mayoriaPartido") {
  const atributo = { ausencias: "data-ausencias", presencias: "data-presencias" }[cifra] ?? "data-votos-distintos";
  const item = html.match(new RegExp(`<li ${atributo}="${f.slug}"[^]*?</li>`))?.[0] ?? "";
  return (
    item.includes(`href="${f.url}"`) &&
    (!f.foto || item.includes(`src="${f.foto}"`)) &&
    item.includes(escapar(legible(f.mayoriaPartido.grupo) ?? fijo(textos.general.comunes.sinPartidoRegistrado))) &&
    item.includes(f[cifra].porcentajeTexto) &&
    item.includes(`${f[cifra].fraccion} votaciones`)
  );
}
const itemVotosDistintos = (html, f) => itemRanking(html, f);

test('rankings, más "rebeldes": cifras con su denominador, enlaces, fotos, mínimo y sin otros calificativos', () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const { camaras, minimo } = votosDistintosAlPartido(periodo);
  const completa = texto(rutas.rankings());
  assert.ok(completa.includes(fijo(textos.general.menu.rankings)));
  assert.ok(completa.includes(`href="#${rutas.anclasRankings.rebeldes}"`) && completa.includes(`href="#${rutas.anclasRankings.ausentes}"`));
  // Solo la parte de más "rebeldes".
  const html = completa.match(new RegExp(`<section id="${rutas.anclasRankings.rebeldes}"[^]*?(?=<section id="${rutas.anclasRankings.ausentes}")`))?.[0] ?? "";
  assert.ok(html.includes(fijo(textos.general.menu.masRebeldes)));
  assert.ok(html.includes(fijo(textos.rankings.pagina.legisladoresQueMasVecesVotaron)));
  assert.ok(html.includes(fijo(textos.rankings.pagina.votosDistintosVotacionesEnQue)));
  assert.ok(html.includes(fijo(textos.rankings.pagina.minimoEntranALaLista)));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.cuadroVotosDistintos)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.cuadroVotosDistintos}"`));
  assert.ok(html.includes(`href="${rutas.votacionesNominalesOrdenadas("partido")}"`));
  assert.equal(html.match(/<section data-camara-votos-distintos/g)?.length ?? 0, camaras.length);
  assert.equal(html.match(/<li data-votos-distintos=/g)?.length ?? 0, camaras.reduce((n, c) => n + c.filas.length, 0));
  assert.ok(camaras.some((c) => c.filas.some((f) => f.foto)), "Ningún legislador del cuadro tiene foto");
  for (const c of camaras) {
    for (const f of c.filas) assert.ok(itemVotosDistintos(html, f), f.slug);
    for (const f of c.sinComparables) {
      const item = html.match(new RegExp(`<li data-sin-comparables="${f.slug}"[^]*?</li>`))?.[0] ?? "";
      assert.ok(item.includes(`href="${f.url}"`), `Falta ${f.slug} entre quienes no tienen votaciones comparables`);
    }
  }
  // El orden de las filas en la página es el del cuadro.
  const orden = [...html.matchAll(/<li data-votos-distintos="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(orden, camaras.flatMap((c) => c.filas.map((f) => f.slug)));
  // "rebeldes" solo entre comillas (angulares, rectas o tipográficas), como apodo. "ausentes" y "presentes", nunca (#190):
  // el registro oficial dice quién figura como AUSENTE, no quién estaba en la sesión. La tarjeta que lleva a la asistencia
  // a las sesiones (#200) sí las usa, porque la planilla habla de la sesión.
  const visible = sinApodos(decodificar(completa.replace(/<header[\s\S]*?<\/header>/, " ").replace(/<aside class="enlace-asistencia[^]*?<\/aside>/g, " ").replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ")));
  const calificativo = visible.match(/.{0,30}\b(mejor|peor|ranking|puesto|campe[oó]n|rebelde|d[ií]scolo|traici[oó]n|leal|vago|falt[oó]n)\b.{0,20}/i);
  assert.ok(!calificativo, `"${calificativo?.[0]}"`);
  const ausentes = visible.match(/.{0,30}\b(ausentes|presentes)\b.{0,20}/);
  assert.ok(!ausentes, `"${ausentes?.[0]}"`);
  assert.ok(texto(rutas.votacionesNominales()).includes(`href="${rutas.rankings()}"`));
  assert.ok(completa.includes(`href="${rutas.votacionesNominales()}"`), "Rankings no enlaza la tabla completa");
});

test('rankings, más "ausentes": cifras con su denominador, enlaces, fotos, mínimo y notas sobre el motivo', () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const { camaras, minimo } = masAusentes(periodo);
  assert.equal(minimo, MINIMO_VOTACIONES_AUSENCIAS);
  const html = texto(rutas.rankings()).match(new RegExp(`<section id="${rutas.anclasRankings.ausentes}"[^]*?(?=<section id="${rutas.anclasRankings.presentes}")`))?.[0] ?? "";
  assert.ok(html.includes(fijo(textos.rankings.pagina.masAusentes)));
  assert.ok(html.includes(fijo(textos.rankings.pagina.legisladoresConMasAusenciasEn)));
  assert.match(textos.rankings.pagina.legisladoresConMasAusenciasEn, /solo cuenta las votaciones nominales/i);
  assert.ok(html.includes(fijo(textos.rankings.pagina.ausenciasVotacionesNominalesEnQue)));
  for (const k of ["votacionesNominalesTodasLasDel", "minimoEntranALaLista2", "sinMotivoLaFuenteNo", "votacionYSesionFigurarComo"]) assert.ok(html.includes(fijo(textos.rankings.pagina[k])), k);
  assert.ok(html.includes(`al menos ${minimo} votaciones`));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.cuadroAusencias)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.cuadroAusencias}"`));
  assert.ok(html.includes(`href="${rutas.votacionesNominalesOrdenadas("ausencias")}"`));
  assert.equal(html.match(/<section data-camara-ausencias/g)?.length ?? 0, camaras.length);
  assert.equal(html.match(/<li data-ausencias=/g)?.length ?? 0, camaras.reduce((n, c) => n + c.filas.length, 0));
  assert.ok(camaras.some((c) => c.filas.some((f) => f.foto)), "Ningún legislador de la lista tiene foto");
  for (const c of camaras) {
    for (const f of c.filas) assert.ok(itemRanking(html, f, "ausencias"), f.slug);
    if (c.bajoMinimo) assert.ok(html.includes(fijo(textos.rankings.pagina.enMenosDeVotacionesNominales)), c.camara);
  }
  const orden = [...html.matchAll(/<li data-ausencias="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(orden, camaras.flatMap((c) => c.filas.map((f) => f.slug)));
  // La lista de ausentes no va en la portada.
  assert.ok(!leer(rutas.inicio()).includes("data-ausencias="), 'La portada muestra la lista de más "ausentes"');
});

test('rankings, más "presentes" (#160): junto a más "ausentes", con anillo, cifras, mínimo y notas', () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const { camaras } = masPresentes(periodo);
  const completa = texto(rutas.rankings());
  assert.ok(completa.includes(`href="#${rutas.anclasRankings.presentes}"`));
  const html = completa.match(new RegExp(`<section id="${rutas.anclasRankings.presentes}"[^]*$`))?.[0] ?? "";
  const tx = textos.rankings.pagina;
  for (const t of [tx.masPresentes, tx.legisladoresConMenosAusencias, tx.presentesVotacionesNominalesEnQue, tx.mismaBase, tx.noVotaCuentaComo]) assert.ok(html.includes(fijo(t)), t);
  assert.ok(completa.indexOf(`<section id="${rutas.anclasRankings.ausentes}"`) < completa.indexOf(html), 'Más "ausentes" va primero');
  for (const c of camaras) for (const f of c.filas) assert.ok(itemRanking(html, f, "presencias"), f.slug);
  assert.deepEqual([...html.matchAll(/<li data-presencias="([^"]+)"/g)].map((m) => m[1]), camaras.flatMap((c) => c.filas.map((f) => f.slug)));
  assert.equal(html.match(/class="foto"[^>]*style="--voto:[\d.]+%;--no-vota:[\d.]+%"/g)?.length, camaras.flatMap((c) => c.filas).length);
  assert.ok(!leer(rutas.inicio()).includes("data-presencias="), 'La portada muestra la lista de más "presentes"');
});

test("mapa de diputados: una zona por departamento, la lista con cada diputado, la fuente y los enlaces", () => {
  const html = leer(rutas.mapaDiputados());
  const m = mapaDeDiputados(periodos().find((p) => p.vigente).id);
  assert.equal((html.match(/class="zona"/g) ?? []).length, m.zonas.length);
  for (const z of m.zonas) {
    assert.ok(html.includes(`href="#${z.ancla}"`) && html.includes(`id="${z.ancla}"`), z.nombre);
    for (const d of z.diputados) {
      assert.ok(html.includes(`href="${d.url}"`), d.url);
      if (d.foto) assert.ok(html.includes(`src="${d.foto}"`), d.foto);
    }
  }
  const portada = leer(rutas.inicio());
  assert.equal((portada.match(/class="zona"/g) ?? []).length, m.zonas.length);
  assert.ok(portada.includes(`href="${rutas.mapaDiputados()}#${m.zonas[0].ancla}"`));
  assert.ok(portada.includes('class="mapa-lista" hidden') && portada.includes('id="mapa-detalle"'), "En la portada, la lista oculta alimenta el detalle");
  // Orden de la portada (#92): más "rebeldes", coincidencia, votan parecido, palabras (#194), test, MCP y API (#218), leyes por tema, mapa y votaciones.
  const orden = ['data-analisis="rankings"', 'data-analisis="coincidencia"', 'data-analisis="parecidos"', `id="${rutas.anclaPalabras}"`, 'id="test-portada"', 'class="usar-datos"', 'id="titulo-cuadro-temas"', 'id="mapa-portada"', 'data-analisis="votaciones"'].map((m) => portada.indexOf(m));
  assert.ok(orden.every((n, i) => n >= 0 && (i === 0 || n > orden[i - 1])), `Orden de la portada ${orden}`);
  assert.ok(texto(rutas.mapaDiputados()).includes(fijo(textos.legisladores.mapa.diputadosEnEjercicioEnEl)));
  assert.ok(html.includes("Natural Earth"));
  assert.ok(!/<script[^>]+src="https?:/.test(html), "Sin scripts de terceros");
  for (const url of [rutas.inicio(), rutas.legisladores()]) assert.ok(leer(url).includes(`href="${rutas.mapaDiputados()}"`), url);
});

test("las direcciones que cambiaron redirigen con una redirección permanente", () => {
  const lineas = readFileSync(join(dist, "_redirects"), "utf-8").split(/\r?\n/).map((l) => l.trim().split(/\s+/));
  for (const { desde, hacia } of rutas.redireccionesPermanentes()) {
    for (const origen of [desde, desde.replace(/\/$/, "")]) {
      assert.ok(lineas.some(([a, b, c]) => a === origen && b === hacia && c === "301"), `Falta la redirección de ${origen} a ${hacia}`);
    }
    assert.ok(!existsSync(pagina(desde)), `${desde} sigue publicada`);
    assert.ok(existsSync(pagina(hacia)), `${hacia} no existe`);
    const ancla = hacia.split("#")[1];
    if (ancla) assert.ok(leer(hacia).includes(`id="${ancla}"`), `Falta el ancla de ${hacia}`);
  }
  assert.deepEqual(rutas.redireccionesPermanentes().map((r) => r.desde), ["/legisladores/votos-distintos-al-partido/", "/votos-por-tema/"]);
});

/** Página principal de votaciones y la de cada año. */
const paginasDeTemas = () => [...votosPorTema(periodos().find((p) => p.vigente).id).map((t) => t.url)];
/** Páginas propias de algunas votaciones (#45): las de la portada. */
const algunasVotaciones = () => votacionesDelPeriodo(periodos().find((p) => p.vigente).id).votaciones.slice(0, 20).map((v) => v.pagina);
const paginasDeVotaciones = () => [rutas.votaciones(), ...votacionesDelPeriodo(periodos().find((p) => p.vigente).id).anios.map((a) => a.url)];

/** Escapa un texto como lo escribe Astro en un atributo o en el contenido. */
const escapar = (t) => String(t).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Elemento de la lista de votaciones de una votación, o "". */
const itemVotacion = (html, id) => html.match(new RegExp(`<li data-votacion="${id}"[^]*?</ul><p class="chico"><a [^>]*>${fijo(textos.votaciones.lista.verVotacion)}</a></p></li>`))?.[0] ?? "";

/** Si el elemento tiene el proyecto enlazado con su título oficial completo, los totales con su denominador y una etiqueta por partido con su sigla y posición. */
function votacionCompleta(item, v) {
  const enlaces = [...(v.leyes.length ? v.leyes.map((l) => l.url) : [v.proyecto.url]), v.pagina];
  const titulos = (v.leyes.length ? v.leyes.map((l) => l.titulo) : [v.proyecto.titulo]).filter(Boolean);
  const comoTexto = (t) => escapar(t).replaceAll("'", "&#39;");
  return (
    titulos.every((t) => item.includes(`<span class="titulo texto-suave"> ${comoTexto(t)}</span>`)) &&
    v.autores.every((a) => item.includes(`<span title="${comoTexto(a.nombre)}"><b>${comoTexto(a.sigla)}</b> ${a.cantidad}</span>`)) &&
    (v.autores.length || !v.iniciativa || item.includes(fijo(textos.votaciones.lista.iniciativaDel))) &&
    enlaces.every((u) => !u || item.includes(`href="${u}"`)) &&
    item.includes(fijo(textos.votaciones.lista.deLegisladoresRegistrados)) &&
    v.totales.every((t) => item.includes(`${t.categoria} ${t.cantidad}`)) &&
    (item.match(/<li title=/g)?.length ?? 0) === v.partidos.length &&
    v.partidos.every((p) => item.includes(`<b>${escapar(p.sigla)}</b> <i class="${p.clase}"></i> ${p.texto}</li>`))
  );
}

test("votaciones: una página por año con cada votación, sus totales, la posición de cada partido y los filtros", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const { votaciones, anios } = votacionesDelPeriodo(periodo);
  let vistas = 0;
  for (const a of anios) {
    const html = leer(a.url);
    const r = votacionesDelAnio(periodo, a.anio);
    assert.equal(html.match(/<li data-votacion=/g)?.length ?? 0, r.votaciones.length, a.url);
    const orden = [...html.matchAll(/<li data-votacion="(\d+)"/g)].map((m) => Number(m[1]));
    assert.deepEqual(orden, r.votaciones.map((v) => v.id), `Orden en ${a.url}`);
    for (const v of r.votaciones) {
      const item = itemVotacion(html, v.id);
      assert.ok(item.includes(`data-camara="${v.camaraFiltro}" data-estado="${v.proyecto.estadoFiltro}" data-resultado="${v.resultadoFiltro}"`), `${a.url} ${v.id} filtros`);
      assert.ok(votacionCompleta(item, v), `${a.url} ${v.id}`);
    }
    vistas += r.votaciones.length;
    assert.ok(html.includes("data-filtro-votaciones"), `Falta el filtro en ${a.url}`);
    for (const campo of ["camara", "estado", "resultado"]) {
      for (const o of r.opciones[campo]) assert.ok(html.includes(`<option value="${o.valor}"`), `${a.url} ${campo} ${o.valor}`);
    }
    for (const otro of anios) {
      const enlace = otro.anio === a.anio ? new RegExp(`aria-current="page"[^>]*>${a.anio}<`).test(html) : html.includes(`href="${otro.url}"`);
      assert.ok(enlace, `${a.url} → ${otro.anio}`);
    }
    assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.posicionPartidos)}"`), a.url);
    assert.ok(html.includes(fijo(textos.votaciones.anio.partidoEsElQueLa)), `Falta el aviso de afiliación en ${a.url}`);
    // Con los autores de todos los proyectos votados (#58), 2024 pasa de 900 KB (unos 91 KB comprimida).
    const bytes = statSync(pagina(a.url)).size;
    assert.ok(bytes < 1_000_000, `${a.url} pesa ${bytes} bytes`);
  }
  assert.equal(vistas, votaciones.length, "Cada votación figura una sola vez entre los años");
});

test("votaciones: página principal con los años, las más ajustadas, fórmulas y títulos neutrales", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const html = texto(rutas.votaciones());
  assert.ok(html.includes(fijo(textos.votaciones.pagina.votacionesYPosicionDeCada)));
  assert.ok(html.includes(fijo(textos.votaciones.pagina.posicionDeUnPartidoLa)));
  for (const a of votacionesDelPeriodo(periodo).anios) assert.ok(html.includes(`href="${a.url}"`), a.url);
  for (const ancla of [rutas.anclasMetodologia.posicionPartidos, rutas.anclasMetodologia.masAjustadas]) {
    assert.ok(html.includes(`href="${rutas.metodologia(ancla)}"`), ancla);
    assert.ok(leer(rutas.metodologia()).includes(`id="${ancla}"`), `Falta #${ancla} en la metodología`);
  }
  const ajustadas = masAjustadas(periodo);
  assert.equal(html.match(/<section data-camara-ajustadas/g)?.length ?? 0, ajustadas.length);
  const orden = [...html.matchAll(/<li data-votacion="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(orden, ajustadas.flatMap((c) => c.votaciones.map((v) => v.id)));
  for (const c of ajustadas) {
    for (const v of c.votaciones) {
      // Sin reducir los espacios, que los títulos oficiales conservan tal cual.
      const item = itemVotacion(leer(rutas.votaciones()), v.id);
      assert.ok(votacionCompleta(item, v), `${c.camara} ${v.id}`);
      assert.ok(item.includes(fijo(textos.votaciones.lista.diferenciaEntreSiYNo)), `${c.camara} ${v.id} diferencia`);
    }
  }
  const visible = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<span class="titulo[^>]*>[^<]*<\/span>/g, " ").replace(/<[^>]+>/g, " ");
  const calificativo = visible.match(/.{0,30}\b(mejor|peor|ranking|puesto|campe[oó]n|polémic[ao]|escándalo|reñid[ao])\b.{0,20}/i);
  assert.ok(!calificativo, `"${calificativo?.[0]}"`);
});

test("votaciones: los estilos de las listas, las barras y las etiquetas se cargan en sus páginas", () => {
  // Los componentes con estilos globales solo los agregan a las páginas que los usan.
  const estilos = (url) => {
    const html = leer(url);
    const enLinea = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
    const enlazados = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => readFileSync(join(dist, m[1]), "utf-8"));
    return [...enLinea, ...enlazados].join("\n");
  };
  for (const url of [...paginasDeVotaciones(), rutas.inicio()]) {
    const css = estilos(url);
    for (const selector of [".lista-votaciones", ".barra-votos", ".voto-si", ".posicion-partidos"]) {
      assert.ok(css.includes(selector), `Falta ${selector} en ${url}`);
    }
  }
  for (const url of [rutas.rankings(), rutas.inicio()]) assert.ok(estilos(url).includes(".lista-ranking"), `Faltan los estilos de la lista de rankings en ${url}`);
  const ley = votacionesDelPeriodo(periodos().find((p) => p.vigente).id).votaciones.find((v) => v.leyes.length).leyes[0];
  assert.ok(estilos(rutas.ley(ley.numero)).includes(".posicion-sentido"), "Faltan los estilos de la posición por sentido en la ficha de ley");
});

test("ficha de ley: la posición de cada partido agrupada por sentido en cada votación", () => {
  for (const ley of leyes()) {
    const html = leer(ley.url);
    for (const registro of ley.registros) {
      for (const v of detalleDeRegistro(registro).votaciones.indice) {
        const bloque = html.match(new RegExp(`<section class="votacion" id="${v.ancla}"[^]*?</section>`))?.[0] ?? "";
        if (!v.posicionesPorSentido.length) continue;
        assert.ok(bloque.includes(fijo(textos.votaciones.votacion.posicionDeCadaPartido)), `${ley.url} ${v.ancla}`);
        for (const g of v.posicionesPorSentido) {
          const li = bloque.match(new RegExp(`<li data-sentido="${escapar(g.titulo)}">[^]*?</li>`))?.[0] ?? "";
          assert.ok(li, `${ley.url} ${v.ancla} ${g.titulo}`);
          for (const p of g.partidos) assert.ok(li.includes(`<abbr title="${escapar(p.partido)}">${escapar(p.sigla)}</abbr>`), `${ley.url} ${v.ancla} ${p.sigla}`);
        }
        // El desglose de siempre sigue en su lugar.
        assert.ok(bloque.includes(fijo(textos.votaciones.votacion.porPartidoEnNumeros)) && bloque.includes(fijo(textos.votaciones.votacion.verPorBancada)), `${ley.url} ${v.ancla} desglose`);
      }
    }
  }
});

test("tabla calculada servida y enlazada desde datos abiertos", () => {
  const html = leer(rutas.datosAbiertos());
  for (const a of archivosCalculados()) {
    const ruta = join(dist, decodeURIComponent(a.url));
    assert.ok(existsSync(ruta), `Falta ${a.url}`);
    assert.equal(readFileSync(ruta, "utf-8"), a.contenido);
    assert.ok(html.includes(`href="${a.url}"`), `La página de descargas no enlaza ${a.url}`);
  }
});

test("API pública: cada archivo publicado, su documentación, CORS y su índice (#205)", () => {
  const enDisco = readdirSync(join(dist, rutas.carpetaApi()), { recursive: true, withFileTypes: true }).filter((a) => a.isFile());
  const archivos = archivosDeLaApi();
  assert.equal(enDisco.length, archivos.length);
  for (const a of archivos) assert.equal(readFileSync(join(dist, rutas.archivoApi(a.ruta)), "utf-8"), a.contenido(), a.ruta);

  assert.ok(leer(rutas.datosAbiertos()).includes(`href="${rutas.documentacionApi()}"`), "La página de datos no enlaza la API");
  const html = leer(rutas.documentacionApi());
  // Las partes variables de cada dirección van destacadas con una etiqueta propia.
  const sinEtiquetas = html.replace(/<\/?b\b[^>]*>/g, "");
  for (const c of conjuntos()) for (const a of c.archivos) assert.ok(sinEtiquetas.includes(rutas.archivoApi(a.patron)), `Falta ${a.patron} en la documentación`);
  const enlaces = [...html.matchAll(/href="(\/api\/v1\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(enlaces.includes(rutas.archivoApi(INDICE)));
  for (const e of enlaces) assert.ok(existsSync(join(dist, e)), e);

  // CORS solo para la API: /api/contacto es de otro servicio.
  const reglas = readFileSync(join(dist, "_headers"), "utf-8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  const deDebate = [...["diputados", "senadores"].flatMap((c) => [`${rutas.debate(c)}indice/*`, `${rutas.debate(c)}textos/*`, rutas.debateGuia(c)]), `${rutas.editor()}*`];
  assert.deepEqual(reglas.filter((l) => !/^\s/.test(l)), [`${rutas.carpetaApi()}*`, ...deDebate]);
  const conCors = reglas.flatMap((l, i) => (l.trim() === "Access-Control-Allow-Origin: *" ? [reglas.slice(0, i).findLast((x) => !/^\s/.test(x))] : []));
  assert.deepEqual(conCors, [`${rutas.carpetaApi()}*`]);
  // Los archivos del buscador de debates (#198) y el editor (#231) no salen en los buscadores.
  for (const d of deDebate) assert.equal(reglas[reglas.indexOf(d) + 1].trim(), "X-Robots-Tag: noindex", d);
  const redirecciones = readFileSync(join(dist, "_redirects"), "utf-8");
  assert.ok(redirecciones.includes(`${rutas.carpetaApi()} ${rutas.archivoApi(INDICE)} 200`));
  assert.ok(!existsSync(join(dist, rutas.apiContacto())));
});

test("página para conectar un asistente de IA: dirección completa y enlaces (#206)", () => {
  assert.ok(leer(rutas.datosAbiertos()).includes(`href="${rutas.documentacionMcp()}"`), "La página de datos no la enlaza");
  const html = leer(rutas.documentacionMcp());
  assert.ok(html.includes(rutas.absoluta(rutas.servidorMcp())));
  assert.match(html, /<h1[^>]*>[^<]*MCP/);
  for (const a of [...textos.asistentes.chat, ...textos.asistentes.programas]) assert.ok(html.includes(a.nombre), `Falta ${a.nombre}`);
  assert.ok(!html.includes("undefined"));
  assert.ok(html.includes(`href="${rutas.privacidad()}"`) && html.includes(`href="${rutas.documentacionApi()}"`));
  assert.ok(!existsSync(join(dist, rutas.servidorMcp())), "/mcp es del Worker");
});

test("la portada presenta el MCP y la API con la última ley, y el pie los enlaza (#218)", () => {
  const portada = leer(rutas.inicio());
  const seccion = portada.split('class="usar-datos"')[1].split("</section>")[0];
  for (const url of [rutas.documentacionMcp(), rutas.documentacionApi()]) assert.ok(seccion.includes(`href="${url}"`), `Falta ${url}`);
  const ejemplo = ejemploDeUso();
  const [ultima] = JSON.parse(readFileSync(join(dist, ejemplo.api), "utf-8")).datos;
  for (const [campo, valor] of ejemplo.campos) assert.equal(valor, ultima[campo]);
  assert.ok(seccion.includes(ejemplo.numero) && seccion.includes(ejemplo.fecha));
  assert.ok(!/undefined|\{\w+\}/.test(seccion));
  for (const url of [rutas.inicio(), rutas.leyes()]) {
    const pie = leer(url).split("<footer")[1];
    for (const destino of [rutas.documentacionMcp(), rutas.documentacionApi()]) assert.ok(pie.includes(`href="${destino}"`), `El pie de ${url} no enlaza ${destino}`);
  }
});

// Cloudflare Pages gratuito: 20.000 archivos y 25 MiB por archivo. La prueba falla antes, para tener tiempo de
// decidir qué sacar o agrupar (docs/api.md).
test("cantidad y tamaño de los archivos con margen bajo los límites de Cloudflare Pages (#205)", () => {
  const archivos = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((a) => a.isFile());
  assert.ok(archivos.length < 15_000, `dist tiene ${archivos.length} archivos`);
  for (const a of archivos) {
    const bytes = statSync(join(a.parentPath, a.name)).size;
    assert.ok(bytes < 22 * 1024 * 1024, `${a.name} pesa ${bytes} bytes`);
  }
});

test("ningún texto propio presenta AUSENTE como asistencia, faltas o inasistencias", () => {
  // Se revisan los textos del sitio, sin los valores oficiales (títulos de proyectos y leyes, que
  // pueden tratar de asistencia social y se muestran sin cambios). La firma dice "con asistencia de
  // IA", el único uso permitido de la palabra. El cuadro para colaborar dice "no hace falta
  // saber programar", que no habla de legisladores (#172).
  const prohibidas = /inasistencia|asistencia(?! de IA)|\bfalta|\bfaltó|días ausente/i;
  // Se permiten las aclaraciones de los rankings que niegan esa lectura: frases entre paréntesis con un "no",
  // como "(…, por lo cual el listado no implica necesariamente que son los legisladores que más faltaron a
  // sesiones)". Se toman de los textos editables, no se copian acá.
  const unEspacio = (t) => t.replace(/\s+/g, " ");
  // Los bloques de asistencia a las sesiones (#200) hablan de las planillas de Diputados, no de AUSENTE en una votación:
  // la tarjeta de Rankings, el bloque de cada ficha y su sección de la metodología.
  const sinAsistencia = (html) =>
    html
      .replace(/<aside class="enlace-asistencia[^]*?<\/aside>/g, " ")
      .replace(/<section data-asistencia[^]*?<\/section>/g, " ")
      .replace(new RegExp(`<h2[^>]*id="${rutas.anclasMetodologia.asistencia}"[^]*?(?=<h2)`), " ")
      // Los salarios (#52) hablan de los meses que faltan en las nóminas, no de personas.
      .replace(new RegExp(`<h2[^>]*id="${rutas.anclasMetodologia.salarios}"[^]*?(?=<h2)`), " ")
      .replaceAll(textos.asistencia.pagina.titulo, " ")
      .replaceAll(textos.asistencia.senado.titulo, " ");
  const aclaraciones = [...new Set(todosLosTextos(textos.rankings).flatMap((t) => unEspacio(t).match(/\([^()]*\bno\b[^()]*\)/gi) ?? []))];
  const urls = [rutas.inicio(), rutas.metodologia(), rutas.legisladores(), rutas.votacionesNominales(), rutas.coincidencia(), rutas.parecidos(), rutas.partidos(), rutas.rankings(), rutas.documentacionApi(), rutas.documentacionMcp(), ...paginasDeVotaciones(), ...algunasVotaciones(), ...legisladores().map((p) => p.url)];
  for (const url of urls) {
    let visible = unEspacio(
      decodificar(
        sinAsistencia(leer(url))
          .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
          .replace(/<table[\s\S]*?<\/table>/g, " ")
          .replace(/<span class="titulo[^>]*>[^<]*<\/span>/g, " ")
          .replace(/<[^>]+>/g, " "),
      ),
    )
      .replaceAll(fijo(textos.general.pie.desarrolladoPorAlexisDickCon), " ")
      .replaceAll(fijo(textos.portada.colaborar.texto), " ")
      // La metodología de las sesiones de Diputados (#185) habla del quórum, no de AUSENTE en una votación.
      .replace(/falta de quórum|planillas de asistencia/gi, " ");
    for (const aclaracion of aclaraciones) visible = visible.replaceAll(aclaracion, " ");
    const encontrado = visible.match(new RegExp(`.{0,30}(${prohibidas.source}).{0,20}`, "i"));
    assert.ok(!encontrado, `En ${url}, "${encontrado?.[0]}"`);
  }
});

test("ninguna página tiene enlaces vacíos, por ejemplo por un texto editable borrado", () => {
  const paginas = readdirSync(dist, { recursive: true }).filter((a) => String(a).endsWith(".html"));
  for (const archivo of paginas) {
    const vacio = readFileSync(join(dist, String(archivo)), "utf-8").match(/<a\b[^>]*>\s*<\/a>/);
    assert.ok(!vacio, `${archivo}: ${vacio?.[0]}`);
  }
});

test("cada enlace del historial lleva a una votación que existe en la ficha de la ley", () => {
  const anclas = new Map();
  for (const persona of legisladores()) {
    for (const h of ficha(persona).bloques.flatMap((b) => b.votos.historial)) {
      for (const l of h.leyes) {
        if (!anclas.has(l.numero)) anclas.set(l.numero, leer(rutas.ley(l.numero)));
        assert.ok(anclas.get(l.numero).includes(`id="${rutas.anclaVotacion(h.id)}"`), l.url);
      }
    }
  }
});

test("cada fila del historial enlaza a la página de su votación", () => {
  for (const persona of legisladores()) {
    const html = leer(persona.url);
    for (const h of ficha(persona).bloques.flatMap((b) => b.votos.historial)) {
      assert.ok(html.includes(`<a href="${h.pagina}"`), `${persona.url} no enlaza ${h.pagina}`);
      assert.ok(existsSync(pagina(h.pagina)), `Falta ${h.pagina}`);
    }
  }
});

test("el listado incluye a todos los legisladores del período y las fichas de ley los enlazan", () => {
  const html = leer(rutas.legisladores());
  const { enEjercicio, noEjercen } = listado("2023-2028");
  for (const l of [...enEjercicio, ...noEjercen]) assert.ok(html.includes(`href="${l.url}"`), `Falta ${l.url}`);
  const ley = leer(rutas.ley("7140"));
  assert.ok(ley.includes(`href="${rutas.legislador("silvio-adalberto-ovelar-benitez")}"`));
});

test("fotos: la original en /datos/fotos/ y la reducida en /fotos/", () => {
  for (const persona of legisladores()) {
    for (const b of ficha(persona).bloques.filter((x) => x.foto)) {
      const original = join(dist, "datos", "fotos", b.periodo, `${b.id}.jpg`);
      assert.ok(existsSync(original), `Falta ${original}`);
      assert.ok(statSync(join(dist, b.foto)).size < 40_000, `${b.foto} no está reducida`);
    }
  }
});

/** Todas las páginas HTML del sitio compilado, como URL. El editor de textos no es una página del sitio (#231). */
function todasLasPaginas(carpeta = dist, base = "/") {
  const urls = [];
  for (const e of readdirSync(carpeta, { withFileTypes: true })) {
    if (e.isDirectory() && !["fotos", "pagefind", "_astro"].includes(e.name)) {
      urls.push(...todasLasPaginas(join(carpeta, e.name), `${base}${e.name}/`));
    } else if (e.name === "index.html" && base !== rutas.editor()) urls.push(base);
  }
  return urls;
}

test("todas las páginas tienen el pie común: aviso, enlaces, licencias y firma", () => {
  const urls = todasLasPaginas();
  // La firma enlaza al sitio personal del autor (#124); la dirección es editable en general.json.
  const sitioPersonal = textos.general.pie.desarrolladoPorAlexisDickCon.match(/\[Alexis Dick\]\((https:\/\/[^)]+)\)/)?.[1];
  assert.ok(sitioPersonal, "La firma no enlaza al sitio personal");
  assert.ok(urls.length > leyes().length + legisladores().length);
  for (const url of urls) {
    const html = texto(url);
    for (const buscado of [
      fijo(textos.general.pie.losDatosProvienenDeLa),
      fijo(textos.general.pie.losDatosProvienenDeLa),
      fijo(textos.general.pie.desarrolladoPorAlexisDickCon),
      `href="${rutas.metodologia()}"`,
      `href="${rutas.privacidad()}"`,
      `href="${rutas.botTelegram()}"`,
      `href="${rutas.codigoFuente()}"`,
      `href="${rutas.datosAbiertos()}"`,
      `<a href="${sitioPersonal}">Alexis Dick</a>`,
      `href="${rutas.licenciaDatos()}"`,
      `href="${rutas.licenciaCodigo()}"`,
      `href="${rutas.sobreElProyecto()}"`,
      `href="${rutas.colabora()}"`,
      `href="${rutas.contacto()}"`,
      `href="${rutas.contacto()}?${rutas.parametrosContacto.pagina}=`,
    ]) {
      assert.ok(html.includes(buscado), `Falta "${buscado}" en ${url}`);
    }
  }
});

test("la metodología tiene las secciones que enlazan las fichas y todas las observaciones sobre los datos", () => {
  const html = leer(rutas.metodologia());
  for (const ancla of Object.values(rutas.anclasMetodologia)) assert.ok(html.includes(`id="${ancla}"`), `Falta #${ancla}`);
    const { grupos } = observacionesDeLosDatos();
  for (const g of grupos) {
    assert.ok(html.includes(`id="${g.ancla}"`), `Falta el grupo ${g.tipo}`);
    for (const c of g.casos) {
      if (c.sitio) assert.ok(html.includes(`href="${c.sitio.url}"`), `Falta ${c.sitio.url}`);
      if (c.oficial) assert.ok(html.includes(`href="${c.oficial.url}"`), `Falta ${c.oficial.url}`);
    }
  }
});

test("la privacidad muestra sus secciones editables", () => {
  const html = texto(rutas.privacidad());
  for (const seccion of textos.privacidad.secciones) if (seccion.texto) assert.ok(html.includes(fijo(seccion.texto)), `Falta "${seccion.titulo}"`);
});

// Páginas del proyecto (#133) y formulario de contacto (#140): el correo del proyecto con botón para
// copiarlo en Contacto y Colabora, el formulario solo en Contacto y el botón "Reportar un error" del pie,
// que lleva al formulario con la dirección de la página desde la que se escribe.
test("las páginas del proyecto muestran sus textos, el correo del proyecto y el formulario de contacto", () => {
  const sobre = texto(rutas.sobreElProyecto());
  for (const seccion of textos.sobre.secciones) assert.ok(sobre.includes(fijo(seccion.texto)), `Falta "${seccion.titulo}"`);
  const colabora = texto(rutas.colabora());
  assert.ok(colabora.includes(fijo(textos.colabora.introduccion)));
  for (const forma of textos.colabora.formas) {
    assert.ok(colabora.includes(fijo(forma.texto)), `Falta "${forma.titulo}"`);
    if (forma.asunto) assert.ok(colabora.includes(`href="${rutas.formularioContacto({ asunto: forma.asunto }).replaceAll("&", "&amp;")}"`), `Falta el enlace de "${forma.titulo}"`);
  }
  assert.ok(colabora.includes(`href="${rutas.codigoFuente()}"`));
  const contacto = texto(rutas.contacto());
  for (const [url, html] of [[rutas.contacto(), contacto], [rutas.colabora(), colabora], [rutas.sobreElProyecto(), sobre]]) {
    assert.ok(html.includes(`>${rutas.correoContacto}</a>`), `Falta el correo en ${url}`);
  }
  for (const [url, html] of [[rutas.contacto(), contacto], [rutas.colabora(), colabora]]) {
    assert.ok(html.includes(`data-copiar-correo="${rutas.correoContacto}"`), `Falta el botón para copiar el correo en ${url}`);
  }
  assert.ok(!colabora.includes("<form") && !sobre.includes("<form"), "El formulario va solo en Contacto");

  const reporte = rutas.formularioContacto({ pagina: rutas.absoluta(rutas.leyes()), asunto: textos.contacto.reportar.asunto });
  assert.ok(leer(rutas.leyes()).includes(`href="${reporte.replaceAll("&", "&amp;")}"`), "Falta el botón para reportar un error");
});

test("el formulario de contacto envía al Worker los campos que espera, con Turnstile y el campo trampa", () => {
  const html = leer(rutas.contacto());
  assert.ok(html.includes(`id="${rutas.anclaFormulario}"`));
  assert.ok(html.includes(`action="${rutas.apiContacto()}"`));
  assert.match(html, new RegExp(`<textarea[^>]*name="${CAMPOS.mensaje}"[^>]*required`));
  for (const nombre of [CAMPOS.pagina, CAMPOS.correo, CAMPOS.asunto, CAMPOS.trampa]) assert.ok(html.includes(`name="${nombre}"`), `Falta el campo ${nombre}`);
  assert.ok(html.includes('class="cf-turnstile" data-sitekey="'), "Falta Turnstile");
  assert.ok(html.includes(`src="${scriptTurnstile}"`));
  assert.ok(html.includes(`href="${rutas.privacidad()}"`), "Falta el aviso de privacidad");
  // Turnstile se carga con la página solo en Contacto; en la portada, al usar el cuadro para colaborar.
  for (const url of [rutas.inicio(), rutas.colabora(), rutas.leyes()]) assert.ok(!leer(url).includes(`src="${scriptTurnstile}"`), url);
});

test("la portada termina con el cuadro para colaborar, que envía al mismo Worker (#172)", () => {
  const html = leer(rutas.inicio());
  const tx = textos.portada.colaborar;
  const cuadro = html.split('class="colaborar"')[1]?.split("</section>")[0] ?? "";
  assert.ok(html.indexOf('data-analisis="votaciones"') < html.indexOf('class="colaborar"'), "El cuadro va después de las votaciones");
  assert.ok(cuadro.includes(`action="${rutas.apiContacto()}"`));
  assert.match(cuadro, new RegExp(`<textarea[^>]*name="${CAMPOS.mensaje}"[^>]*required`));
  for (const nombre of [CAMPOS.pagina, CAMPOS.correo, CAMPOS.asunto, CAMPOS.trampa]) assert.ok(cuadro.includes(`name="${nombre}"`), `Falta el campo ${nombre}`);
  for (const valor of [tx.titulo, tx.texto, tx.ejemplo, tx.correo, tx.enviar, tx.asunto]) assert.ok(cuadro.includes(valor), `Falta "${valor}"`);
  assert.ok(cuadro.includes('data-appearance="interaction-only"'), "Falta Turnstile");
  assert.ok(cuadro.includes(`href="${rutas.privacidad()}"`), "Falta el aviso de privacidad");
  for (const url of [rutas.colabora(), rutas.leyes()]) assert.ok(!leer(url).includes('class="colaborar"'), `El cuadro va solo en la portada: ${url}`);
});

test("las fichas enlazan a la metodología", () => {
  const afiliacion = `href="${rutas.metodologia(rutas.anclasMetodologia.afiliacion)}"`;
  const resumen = `href="${rutas.metodologia(rutas.anclasMetodologia.votosLegislador)}"`;
  for (const persona of legisladores()) {
    const html = leer(persona.url);
    assert.ok(html.includes(afiliacion), `Falta el enlace a la metodología en ${persona.url}`);
    if (ficha(persona).bloques.some((b) => b.votos.total > 0)) assert.ok(html.includes(resumen), persona.url);
  }
  for (const ley of leyes()) {
    const conVotaciones = ley.registros.some((r) => detalleDeRegistro(r).votaciones.cantidad > 0);
    if (conVotaciones) assert.ok(leer(ley.url).includes(afiliacion), `Falta el enlace a la metodología en ${ley.url}`);
  }
});

// --- Buscadores y vista previa al compartir (#10) ---

/** Valor de la primera coincidencia, con las entidades HTML que usa Astro ya convertidas. */
const etiqueta = (html, patron) =>
  html.match(patron)?.[1]?.replaceAll("&#39;", "'").replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const metaPropiedad = (html, propiedad) => etiqueta(html, new RegExp(`<meta property="${propiedad}" content="([^"]*)"`));
const datosEstructurados = (url) => JSON.parse(etiqueta(leer(url), /<script type="application\/ld\+json">(.*?)<\/script>/s));
const archivoDe = (direccion) => join(dist, decodeURIComponent(new URL(direccion).pathname));
/** Versión (?v=…) que debe llevar la dirección de una imagen: huella de su contenido (lib/seo.js, versionar, #126). */
const versionDe = (direccion) => createHash("sha256").update(readFileSync(archivoDe(direccion))).digest("hex").slice(0, 10);
/** Dirección de la imagen con su versión, como debe aparecer en og:image. */
const conVersion = (direccion) => `${direccion}?v=${versionDe(direccion)}`;

test("cada página tiene título y descripción únicos, URL canónica e imagen para compartir", () => {
  const titulos = new Map();
  const descripciones = new Map();
  for (const url of todasLasPaginas()) {
    const html = leer(url);
    const titulo = etiqueta(html, /<title>([^<]*)<\/title>/);
    const descripcion = etiqueta(html, /<meta name="description" content="([^"]*)"/);
    assert.ok(titulo && descripcion, `Faltan título o descripción en ${url}`);
    assert.ok(!titulos.has(titulo), `Título repetido en ${url} y ${titulos.get(titulo)}`);
    assert.ok(!descripciones.has(descripcion), `Descripción repetida en ${url} y ${descripciones.get(descripcion)}`);
    titulos.set(titulo, url);
    descripciones.set(descripcion, url);
    // Las páginas fuera de los buscadores (el test de afinidad preliminar) no llevan canónica ni og:url.
    const indexable = !html.includes('<meta name="robots" content="noindex">');
    // Tampoco las del Laboratorio (#193), que además llevan su aviso de versión de prueba.
    const deLaboratorio = url.startsWith(rutas.laboratorio());
    assert.equal(deLaboratorio, html.includes("data-laboratorio"), `Aviso del Laboratorio en ${url}`);
    assert.ok(!deLaboratorio || !indexable, `${url} no se debe indexar`);
    assert.ok(indexable || deLaboratorio || (esPreliminar() && url === rutas.testAfinidad()), `${url} no se indexa`);
    if (indexable) {
      assert.equal(etiqueta(html, /<link rel="canonical" href="([^"]*)"/), rutas.absoluta(url));
      assert.equal(metaPropiedad(html, "og:url"), rutas.absoluta(url));
    }
    assert.equal(metaPropiedad(html, "og:title"), titulo);
    const imagen = metaPropiedad(html, "og:image");
    assert.ok(imagen?.startsWith(rutas.sitio) && existsSync(archivoDe(imagen)), `Imagen inexistente en ${url}`);
    assert.equal(imagen, conVersion(imagen.split("?")[0]), `Imagen sin la versión de su contenido en ${url}`);
  }
});

test("la foto oficial como vista previa de cada legislador que la tiene", () => {
  for (const persona of legisladores()) {
    const foto = ficha(persona).bloques[0].foto;
    const esperada = conVersion(rutas.absoluta(foto ?? rutas.imagenCompartir()));
    assert.equal(metaPropiedad(leer(persona.url), "og:image"), esperada, persona.url);
  }
});

test("datos estructurados válidos en leyes, legisladores, datos abiertos e inicio", () => {
  for (const ley of leyes()) assert.equal(datosEstructurados(ley.url)["@type"], "Legislation", ley.url);
  for (const persona of legisladores()) assert.equal(datosEstructurados(persona.url)["@type"], "Person", persona.url);
  const conjunto = datosEstructurados(rutas.datosAbiertos());
  assert.equal(conjunto["@type"], "Dataset");
  for (const a of conjunto.distribution) assert.ok(existsSync(archivoDe(a.contentUrl)), a.contentUrl);
  assert.equal(datosEstructurados(rutas.inicio())["@type"], "WebSite");
});

test("sitemap.xml con todas las páginas indexables y robots.txt que lo anuncia", () => {
  const sitemap = readFileSync(join(dist, "sitemap.xml"), "utf-8");
  const enSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  // El buscador y, mientras sus preguntas sean preliminares, el test de afinidad no se indexan.
  const fuera = [rutas.buscar(), ...(esPreliminar() ? [rutas.testAfinidad()] : [])];
  const paginas = todasLasPaginas().filter((u) => !fuera.includes(u) && !u.startsWith(rutas.laboratorio())).map(rutas.absoluta);
  assert.deepEqual([...enSitemap].sort(), [...paginas].sort());
  const robots = readFileSync(join(dist, "robots.txt"), "utf-8");
  assert.ok(robots.includes(`Sitemap: ${rutas.absoluta(rutas.sitemap())}`));
  assert.ok(robots.includes(`Disallow: ${rutas.archivosBuscador()}`));
  assert.ok(!/Disallow: \/\s*$/m.test(robots), "robots.txt no debe bloquear todo el sitio");
});

test("página 404 propia, fuera de los buscadores", () => {
  const html = readFileSync(join(dist, "404.html"), "utf-8");
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(!html.includes('rel="canonical"'));
});

test("sin herramientas de seguimiento con cookies", () => {
  for (const url of todasLasPaginas()) {
    const html = leer(url);
    for (const rastreador of ["googletagmanager", "google-analytics", "gtag(", "facebook.net", "hotjar"]) {
      assert.ok(!html.includes(rastreador), `${rastreador} en ${url}`);
    }
  }
});

test("el menú y la portada enlazan a cada vista de análisis", () => {
  const menu = (url) => leer(url).match(/<nav aria-label="Principal"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const unaLey = rutas.ley(leyes()[0].numero);
  const unLegislador = rutas.legislador(legisladores()[0].slug);
  for (const url of [rutas.inicio(), rutas.leyes(), unaLey, rutas.legisladores(), unLegislador, rutas.votacionesNominales(), rutas.coincidencia(), rutas.parecidos(), rutas.rankings(), ...paginasDeVotaciones(), ...paginasDeTemas(), rutas.buscar(), rutas.datosAbiertos(), rutas.metodologia()]) {
    const nav = menu(url);
    for (const e of menuPrincipal()) assert.ok(nav.includes(`href="${e.url}"`), `El menú de ${url} no enlaza ${e.url}`);
    assert.ok((nav.match(/aria-current="page"/g) ?? []).length <= 1, `Más de una entrada actual en ${url}`);
  }
  for (const url of [rutas.rankings(), rutas.votacionesNominales()]) {
    assert.ok(menu(url).includes(`href="${rutas.rankings()}" aria-current="page"`), `${url} no marca "Rankings" en el menú`);
  }
  assert.ok(!menu(rutas.inicio()).includes(rutas.votacionesNominales()), "La tabla comparativa sigue en el menú");
  for (const url of [...paginasDeVotaciones(), ...algunasVotaciones()]) {
    assert.ok(menu(url).includes(`href="${rutas.votaciones()}" aria-current="page"`), `${url} no marca "Votaciones" en el menú`);
  }
  for (const url of paginasDeTemas()) {
    assert.ok(menu(url).includes(`href="${rutas.partidos()}" aria-current="page"`), `${url} no marca "Partidos" en el menú`);
  }
  const portada = leer(rutas.inicio()).replace(/<header[\s\S]*?<\/header>/, " ");
  for (const v of vistasDeAnalisis()) {
    const enPortada = v.portada !== false;
    assert.equal(portada.includes(`data-analisis="${v.clave}"`), enPortada, `Vista previa de ${v.clave}`);
    if (enPortada) assert.ok(portada.includes(`href="${v.url}"`), `La portada no enlaza ${v.url}`);
  }
  const previa = vistaPrevia(periodos().find((p) => p.vigente).id);
  const html = texto(rutas.inicio());
  for (const c of previa.coincidencia) {
    assert.ok(html.includes(c.mayor.porcentajeTexto) && html.includes(c.menor.porcentajeTexto), `Falta la coincidencia de ${c.camara}`);
    assert.ok(c.graficos[0].barras.length > 0, `Sin barras en ${c.camara}`);
    for (const g of c.graficos) for (const b of g.barras) assert.ok(html.includes(b.fraccion), `Falta la barra de ${b.nombre} con ${g.referencia} en ${c.camara}`);
  }
  // Un gráfico por partido y cámara; al abrir se ve solo el del primer partido.
  const graficos = [...html.matchAll(/<div data-grafico-partido="([^"]+)"( hidden)?/g)];
  assert.equal(graficos.length, previa.partidos.length * previa.coincidencia.length);
  for (const [, id, oculto] of graficos) assert.equal(Boolean(oculto), id !== String(previa.partidos[0].id), `Gráfico ${id}`);
  assert.ok(html.includes('id="selector-partido-portada"'), "Falta el selector de partido en la portada");
  assert.ok(html.includes('class="barras-coincidencia'), "Falta el gráfico de coincidencia en la portada");
  for (const c of previa.votosDistintos) for (const f of c.filas) assert.ok(itemVotosDistintos(html, f), `Falta ${f.slug} en la portada`);
  const enPortada = [...html.matchAll(/<li data-votacion="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(enPortada, previa.votaciones.map((v) => v.id), "Últimas votaciones de la portada");
  for (const t of [textos.general.menu.votacionesYPosicionDeCada, textos.general.menu.lasVotacionesNominalesSobreProyectos]) assert.ok(html.includes(fijo(t)), `Falta "${t}" en la portada`);
  // La tarjeta de votaciones va después de las demás.
  const posiciones = vistasDeAnalisis().filter((v) => v.portada !== false).map((v) => [v.clave, html.indexOf(`data-analisis="${v.clave}"`)]);
  const votaciones = posiciones.find(([clave]) => clave === "votaciones")[1];
  assert.ok(posiciones.every(([clave, n]) => clave === "votaciones" || n < votaciones), "La tarjeta de votaciones no está al final");
  assert.equal(html.match(/<li data-votos-distintos=/g)?.length ?? 0, previa.votosDistintos.reduce((n, c) => n + c.filas.length, 0));
  // #92: sin el título "Análisis", cuatro botones de acceso y la coincidencia de la portada solo con partidos.
  const crudo = leer(rutas.inicio()).replace(/<header[\s\S]*?<\/header>/, " ");
  assert.ok(!crudo.includes('id="titulo-analisis"'), 'La portada conserva el título "Análisis"');
  const accesos = crudo.match(/<nav class="accesos[\s\S]*?<\/nav>/)?.[0] ?? "";
  assert.deepEqual(
    [...accesos.matchAll(/<a class="boton[^"]*" href="([^"]+)"/g)].map((m) => m[1]),
    [rutas.leyes(), rutas.legisladores(), rutas.mapaDiputados(), rutas.buscar()],
  );
  const coincidenciaPortada = crudo.split('data-analisis="coincidencia"')[1]?.split("</section>")[0] ?? "";
  assert.ok(coincidenciaPortada.includes(fijo(textos.portada.analisis.quePartidosVotanIgual)), "Falta el título de la coincidencia");
  assert.ok(!/bancada/i.test(coincidenciaPortada.replace(fijo(textos.portada.analisis.laCoincidenciaCompleta), "")), "La coincidencia de la portada menciona bancadas");
  // Sin "Pendiente de clasificación" en la portada.
  assert.ok(!crudo.includes('data-tema="pendiente"'), 'La portada muestra "Pendiente de clasificación"');
});

test("partidos: composición, perfiles con las cifras de los votos por tema, enlaces y cuadro de coincidencia en niveles (#93)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const perfiles = perfilesDePartidos(periodo);
  const menu = (url) => leer(url).match(/<nav aria-label="Principal"[\s\S]*?<\/nav>/)?.[0] ?? "";
  // Índice: empieza con la composición, enlaza la coincidencia y cada perfil.
  const indice = leer(rutas.partidos());
  const h1 = indice.indexOf("<h1");
  assert.ok(h1 > 0 && indice.indexOf('id="titulo-composicion"') > h1, "El índice no empieza con la composición");
  assert.ok(indice.indexOf('id="titulo-composicion"') < indice.indexOf(`id="${rutas.anclaProyectosPorPartido}"`), "La composición no va primero");
  assert.ok(indice.includes(`href="${rutas.coincidencia()}"`), "El índice no enlaza la coincidencia");
  for (const p of perfiles) assert.ok(indice.includes(`href="${p.url}"`), `El índice no enlaza ${p.url}`);
  for (const url of [rutas.partidos(), rutas.coincidencia(), ...perfiles.map((p) => p.url)]) {
    assert.ok(menu(url).includes(`href="${rutas.partidos()}" aria-current="page"`), `${url} no marca "Partidos" en el menú`);
  }
  // Cada perfil: avisos, cifras iguales a las de votos por tema y enlaces a cada tema.
  const temas = votosPorTema(periodo);
  for (const p of perfiles) {
    const html = texto(p.url).replace(/ data-astro-cid-\w+/g, "");
    assert.ok(html.includes(fijo(textos.partidos.perfil.aviso)), `Falta el aviso en ${p.url}`);
    assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.perfilPartidos)}"`), p.url);
    for (const t of p.temas) {
      assert.ok(html.includes(`href="${t.url}"`), `${p.url} no enlaza ${t.url}`);
      for (const c of t.camaras) {
        const fila = temas.find((x) => x.id === t.id).camaras.find((x) => x.camara === c.camara).partidos.find((f) => f.id === p.id);
        // Tabla compacta (#99): cada categoría con votos, con la misma cifra, en el detalle de su celda.
        c.categorias.forEach((cat, n) => {
          if (fila.celdas[n].cantidad > 0) assert.ok(html.includes(`${cat} ${fila.celdas[n].texto}`), `${p.url} ${t.id} ${c.camara} ${cat}`);
        });
      }
    }
    assert.ok(!html.includes('class="votaciones-tema'), `${p.url} repite la lista de votaciones del tema`);
    assert.equal(html.includes(`href="${rutas.legisladoresDePartido(p.id)}"`), p.conMiembros, `${p.url}: enlace a sus legisladores`);
  }
  // Enlaces al perfil desde la portada, la coincidencia, cada tema y las fichas.
  const portada = leer(rutas.inicio());
  for (const c of composicion(periodo)) for (const x of c.partidos.filter((y) => y.url)) assert.ok(portada.includes(`href="${x.url}"`), `La portada no enlaza ${x.url}`);
  const coinc = leer(rutas.coincidencia());
  for (const p of perfiles.filter((x) => coincidencia(periodo).partidos.some((y) => y.id === x.id))) assert.ok(coinc.includes(`href="${p.url}"`), `La coincidencia no enlaza ${p.url}`);
  for (const t of temas) {
    const html = leer(t.url);
    for (const c of t.camaras) for (const f of c.partidos) assert.ok(html.includes(`href="${rutas.partidos(f.id)}"`), `${t.url} no enlaza ${f.id}`);
  }
  const vigente = listado(periodo).enEjercicio.find((f) => f.partido);
  assert.ok(leer(vigente.url).includes(`href="${perfiles.find((p) => p.textos.some((x) => x.texto === vigente.partido)).url}"`), `${vigente.url} no enlaza el perfil de su partido`);
  // Cuadro de coincidencia: cada celda con porcentaje lleva su nivel, y hay una leyenda por cuadro.
  for (const cuadro of coincidencia(periodo).cuadros) {
    const escala = escalaDelCuadro(cuadro.filas);
    for (const f of cuadro.filas) for (const c of f.celdas.filter((x) => x?.suficiente)) assert.ok(coinc.includes(`<td class="nivel-${nivelDe(c, escala)}"`), `Nivel de ${f.id}`);
  }
  assert.equal(coinc.split('class="escala-cuadro').length - 1, coincidencia(periodo).cuadros.length, "Leyenda de cada cuadro");
});

test("partidos: unidad de voto, un cuadro por cámara con todos sus partidos, con cifra o nombrados al pie (#176)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const seccion = texto(rutas.partidos()).split(`id="${rutas.anclaUnidadDeVoto}"`)[1].split("</section>")[0];
  const { camaras, partidos } = unidadDeVoto(periodo);
  for (const [n, c] of camaras.entries()) {
    const cuadro = seccion.split(`data-unidad-camara="${c.camara}"`)[1].split("data-unidad-camara=")[0];
    const filas = [...cuadro.matchAll(/<tr[^>]*data-unidad="([^"]+)"[^]*?<\/tr>/g)];
    const conCifra = partidos.filter((p) => p.celdas[n]?.votaciones);
    assert.deepEqual(filas.map((f) => f[1]), conCifra.map((p) => p.id), c.camara);
    for (const [k, p] of conCifra.entries()) assert.ok(filas[k][0].includes(p.celdas[n].porcentajeTexto) && filas[k][0].includes(p.celdas[n].fraccion), `${c.camara} ${p.id}`);
    const siglas = partidos.filter((p) => p.celdas[n] && !p.celdas[n].votaciones).map((p) => p.sigla).join(", ");
    const pie = textos.partidos.unidad.sinCifra.replace("{minimo}", MINIMO_VOTANTES).replace("{partidos}", siglas);
    assert.equal(cuadro.includes(pie), siglas.length > 0, `Partidos sin cifra de ${c.camara}`);
  }
  assert.ok(seccion.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.unidadDeVoto)}"`), "Falta el enlace a la metodología");
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.unidadDeVoto}"`), "Falta la sección en la metodología");
});

test("partidos: temas en que se concentra cada partido, con porcentajes, cantidades y referencia de la cámara (#178)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const seccion = texto(rutas.partidos()).replace(/ data-astro-cid-\w+/g, "").split(`id="${rutas.anclaProyectosPorPartido}"`)[1].split("</section>")[0];
  const numeros = (html) => (html.replace(/<[^>]+>/g, " ").match(/\d+/g) ?? []).map(Number);
  const pct = (x) => Math.round(x * 100);
  const unaPersona = (x) => (x.concentrada && x.firmantes > 1 ? [x.deUnaPersona] : []);
  // "una sola persona" va sin cifra.
  const firmas = (x) => (x.firmantes > 1 ? [x.firmantes] : []);
  for (const c of proyectosPorPartido(periodo).camaras) {
    const cuadro = seccion.split(`data-proyectos-camara="${c.camara}"`)[1].split("data-proyectos-camara=")[0];
    const tarjetas = cuadro.split("</ul>")[0].split('data-concentracion="').slice(1);
    assert.deepEqual(tarjetas.map((x) => x.split('"')[0]), c.partidos.map((p) => p.id), c.camara);
    c.partidos.forEach((p, n) => {
      assert.ok(tarjetas[n].includes(`href="${p.url}"`), p.id);
      const [cabecera, ...filas] = tarjetas[n].split('data-principal="');
      assert.deepEqual(numeros(cabecera.slice(cabecera.indexOf('class="base'))), [p.proyectos, ...firmas(p)], p.id);
      assert.deepEqual(filas.map((f) => f.split('"')[0]), p.principales.map((x) => x.id), p.id);
      p.principales.forEach((x, k) => assert.deepEqual(numeros(filas[k].slice(filas[k].indexOf("<"))), [pct(x.parte), x.proyectos, ...unaPersona(x), pct(x.habitual)], `${p.id} ${x.id}`));
    });
    // En la tabla, todos los temas.
    for (const t of c.temas) {
      const fila = cuadro.split(`data-cifras-tema="${t.id}"`)[1].split("</tr>")[0];
      const celdas = [...fila.matchAll(/<td>([^]*?)<\/td>/g)].map((m) => numeros(m[1]));
      const esperado = t.celdas.map((x) => (x ? [pct(x.parte), x.proyectos, ...firmas(x), ...unaPersona(x)] : [0]));
      assert.deepEqual(celdas, [[pct(t.parte), t.total], ...esperado], `${c.camara} ${t.id}`);
    }
  }
  assert.ok(seccion.includes(fijo(textos.partidos.proyectos.nota)), "Falta el aviso");
  assert.ok(seccion.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.proyectosPorPartido)}"`), "Falta el enlace a la metodología");
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.proyectosPorPartido}"`), "Falta la sección en la metodología");
});

test("partidos: todas las bancadas de cada cámara, con un punto por legislador (#183)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const html = texto(rutas.partidos());
  const seccion = decodificar(html.split(`id="${rutas.anclaBancadas}"`)[1].split("</section>")[0]);
  assert.ok(html.indexOf('id="titulo-composicion"') < html.indexOf(`id="${rutas.anclaBancadas}"`), "No va después de la composición");
  for (const c of composicionPorBancada(periodo)) {
    const panel = seccion.split(`data-bancadas-camara="${c.camara}"`)[1].split("data-bancadas-camara=")[0];
    // En el gráfico, un círculo por fila y un punto por legislador.
    const grafico = panel.split("<svg")[1].split("</svg>")[0];
    assert.equal(grafico.match(/data-ver-bancada=/g).length, c.grupos.flatMap((g) => g.filas).length, c.camara);
    assert.equal(grafico.match(/class="punto-bancada /g).length, c.total, c.camara);
    const filas = panel.split("<details data-bancada").slice(1);
    const esperadas = c.grupos.flatMap((g) => g.filas);
    assert.equal(filas.length, esperadas.length, c.camara);
    esperadas.forEach((x, n) => {
      const [resumen, integrantes] = filas[n].split("</summary>");
      assert.ok(resumen.includes(x.nombre ? legible(x.nombre) : textos.partidos.bancadas.sinBancada), x.nombre);
      assert.equal(resumen.match(/class="pip /g).length, x.cantidad, x.nombre);
      for (const l of x.integrantes) assert.ok(integrantes.includes(`href="${l.url}"`), l.nombre);
    });
  }
  assert.ok(seccion.includes(fijo(textos.partidos.bancadas.nota)), "Falta el aviso");
  assert.ok(seccion.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.bancadas)}"`), "Falta el enlace a la metodología");
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.bancadas}"`), "Falta la sección en la metodología");
});

test("proyectos: cuadro de temas al inicio, con enlaces que filtran la lista (#178)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const html = texto(rutas.proyectos());
  const [antes, lista] = html.split(`id="${rutas.anclaListaProyectos}"`);
  const cuadro = antes.split('class="cuadro-temas')[1];
  assert.ok(cuadro, "El cuadro no va antes de la lista");
  for (const t of proyectosPorTema(periodo)) {
    assert.ok(cuadro.includes(`href="${t.url}"`), `No enlaza ${t.url}`);
    assert.ok(lista.includes(`<option value="${t.id}"`), `El filtro no tiene ${t.id}`);
    const conTema = [...lista.matchAll(/<li data-proyecto="[^"]*"[^>]* data-tema="([^"]*)"/g)].filter((m) => m[1].split(" ").includes(t.id));
    assert.equal(conTema.length, t.cantidad, t.id);
  }
  assert.ok(leer(rutas.inicio()).includes(`href="${rutas.leyesPorTema("salud")}"`), "La portada sigue con las leyes");
});

test("leyes: al final, los proyectos de ley con su cuadro, los más recientes y el acceso a la lista completa (#243)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const [antes, seccion] = texto(rutas.leyes()).split('class="proyectos-en-leyes"');
  assert.ok(antes.includes(`href="#${rutas.anclaProyectosEnLeyes}"`) && antes.includes('id="tabla-leyes"'), "La sección va después de las leyes, con un enlace desde el comienzo");
  for (const t of proyectosPorTema(periodo)) assert.ok(seccion.includes(`href="${t.url}"`), t.url);
  for (const p of proyectosDeLey(periodo).slice(0, 5)) assert.ok(seccion.includes(p.url ?? p.expediente), p.expediente);
  assert.ok(seccion.includes(`href="${rutas.listaDeProyectos()}"`));
  assert.ok(leer(rutas.proyectos()).match(/<nav aria-label="Principal"[\s\S]*?<\/nav>/)[0].includes(`href="${rutas.leyes()}" aria-current="page"`));
});

test("el bot de Telegram se abre en una pestaña nueva desde el menú, la portada y el pie (#243)", () => {
  const enlaces = [...leer(rutas.inicio()).matchAll(new RegExp(`<a [^>]*href="${rutas.botTelegram()}"[^>]*>[\\s\\S]*?</a>`, "g"))].map((m) => m[0]);
  assert.equal(enlaces.length, 3);
  for (const e of enlaces) assert.ok(e.includes('target="_blank"') && e.includes('rel="noopener"') && e.includes(textos.general.comunes.pestanaNueva), e);
});

test("metodología: glosario con sus términos y las siglas de los partidos (#92)", () => {
  const html = leer(rutas.metodologia());
  assert.ok(html.includes(`id="${rutas.anclasMetodologia.glosario}"`), "Falta el glosario");
  const glosario = html.split(`id="${rutas.anclasMetodologia.glosario}"`)[1];
  for (const termino of ["SILpy", "Votación nominal", "Bancada", "Senador vitalicio", "Expediente"]) assert.ok(glosario.includes(termino), `Falta ${termino} en el glosario`);
  for (const s of siglasDePartidos()) assert.ok(new RegExp(`<dt[^>]*>${s.sigla}</dt>`).test(glosario), `Falta la sigla ${s.sigla}`);
});

test("votos por tema: índice, una página por tema con el reparto de cada grupo, avisos y lista de votaciones", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const lista = votosPorTema(periodo);
  // El índice es la última sección de la página de partidos (#124).
  const indice = leer(rutas.votosPorTema()).split(`id="${rutas.anclaVotosPorTema}"`)[1] ?? "";
  for (const t of lista) assert.ok(texto(t.url).includes(`href="${rutas.votosPorTema()}"`), `${t.url} no vuelve a la sección de partidos`);
  for (const t of lista) assert.ok(indice.includes(`href="${t.url}"`), `El índice no enlaza ${t.url}`);
  assert.ok(indice.includes(`href="${rutas.archivoCalculado(periodo, "votos-por-tema", "csv")}"`), "Falta la descarga en el índice");
  for (const t of lista) {
    const html = texto(t.url);
    assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.votosPorTema)}"`), t.url);
    assert.ok(html.includes(fijo(textos.temas.tema.unNoPuedeSerA)) && html.includes(fijo(textos.temas.tema.unNoPuedeSerA)), `Faltan los avisos en ${t.url}`);
    for (const c of t.camaras) {
      assert.ok(new RegExp(`<h2[^>]*>${c.camara}</h2>`).test(html), `${t.url} ${c.camara}`);
      for (const f of c.partidos) {
        c.categorias.forEach((cat, n) => {
          if (f.celdas[n].cantidad > 0) assert.ok(html.includes(`<b>${cat}</b> ${f.celdas[n].texto}`), `${t.url} ${c.camara} ${f.texto} ${cat}`);
        });
      }
      for (const v of c.votaciones) assert.ok(html.includes(v.etapa ?? textos.general.comunes.sinDato), `${t.url} etapa de ${v.id}`);
      assert.equal(html.split(`<ol class="votaciones-tema chico" data-paginar>`).length - 1, t.camaras.length, `${t.url} listas de votaciones`);
    }
    const bytes = statSync(pagina(t.url)).size;
    assert.ok(bytes < 900_000, `${t.url} pesa ${bytes} bytes`);
  }
});

test("una página por votación con su imagen para compartir, botones sin servicios de terceros y enlaces desde las listas", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const { votaciones, anios } = votacionesDelPeriodo(periodo);
  const cita = estado().fuente.cita;
  let mayor = 0;
  for (const v of votaciones) {
    const html = leer(v.pagina);
    const c = compartirVotacion(v);
    assert.ok(html.includes(`<meta property="og:image" content="${conVersion(c.vistaPrevia.url)}"`), `Falta la imagen de vista previa en ${v.pagina}`);
    assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image"'), v.pagina);
    for (const formato of ["horizontal", "vertical"]) {
      const imagen = join(dist, rutas.imagenVotacion(v.id, formato));
      assert.ok(existsSync(imagen) && statSync(imagen).size < 300_000, `Falta o pesa demasiado ${imagen}`);
    }
    assert.ok(html.includes(`href="${escapar(c.enlaces.whatsapp)}"`) && html.includes(`href="${escapar(c.enlaces.x)}"`), `Faltan los botones en ${v.pagina}`);
    assert.ok(html.includes(`href="${rutas.imagenVotacion(v.id, "vertical")}" download`), v.pagina);
    assert.ok(html.includes(`id="${rutas.anclaVotacion(v.id)}"`) && html.includes(cita), v.pagina);
    assert.ok(html.includes(`href="${escapar(v.url)}"`) || v.leyes.length, `Falta el enlace a SILpy en ${v.pagina}`);
    for (const l of v.leyes) assert.ok(html.includes(`href="${rutas.ley(l.numero)}"`), v.pagina);
    assert.ok(!html.includes("Compartir esta votación"), `${v.pagina} se enlaza a sí misma`);
    mayor = Math.max(mayor, statSync(pagina(v.pagina)).size);
  }
  assert.ok(mayor < 300_000, `La página de votación más pesada pesa ${mayor} bytes`);
  // Cada lista de un año y cada ficha de ley enlazan a la página de cada una de sus votaciones.
  for (const a of anios) {
    const html = leer(a.url);
    for (const v of votaciones.filter((x) => x.anio === a.anio)) assert.ok(html.includes(`href="${v.pagina}"`), `${a.url} no enlaza ${v.pagina}`);
  }
  for (const ley of leyes()) {
    const html = leer(ley.url);
    for (const r of ley.registros) for (const v of detalleDeRegistro(r).votaciones.indice) assert.ok(html.includes(`href="${v.pagina}"`), `${ley.url} no enlaza ${v.pagina}`);
  }
  // Ningún archivo del sitio supera el límite de Cloudflare Pages (25 MiB) y el total de archivos queda lejos de 20.000.
  let archivos = 0;
  const recorrer = (carpeta) => {
    for (const e of readdirSync(carpeta, { withFileTypes: true })) {
      if (e.isDirectory()) recorrer(join(carpeta, e.name));
      else {
        archivos++;
        assert.ok(statSync(join(carpeta, e.name)).size < 25 * 1024 * 1024, e.name);
      }
    }
  };
  recorrer(dist);
  assert.ok(archivos < 15_000, `El sitio tiene ${archivos} archivos`);
});

test("test de afinidad: preguntas sin votos ni autores, enlace al proyecto, datos para el cálculo y nada externo", () => {
  const datos = datosDelTest(periodos().find((p) => p.vigente).id);
  const html = leer(rutas.testAfinidad());
  const test_ = html.match(/<div class="test[^"]*" id="test-afinidad"[\s\S]*?<section class="resultado/)?.[0] ?? "";
  assert.equal((test_.match(/data-pregunta=/g) ?? []).length, datos.preguntas.length);
  for (const p of datos.preguntas) {
    assert.ok(test_.includes(fijo(textos.test.test.leyN)), `Falta el número de ley de ${p.id}`);
    assert.ok(test_.includes(`href="${p.proyecto}"`), `Falta el enlace al proyecto de ${p.id}`);
    // Durante el test no se enlaza a la ficha de la ley ni a las votaciones, que muestran los votos.
    assert.ok(!test_.includes(`href="${rutas.ley(p.numeroLey)}"`));
    for (const v of p.votaciones) assert.ok(!test_.includes(rutas.votacion(v.id)));
  }
  for (const n of [">SI<", ">NO<", "AUSENTE", "presentado por"]) assert.ok(!test_.includes(n), `El test muestra "${n}"`);
  assert.ok(html.includes('id="datos-test-afinidad"'), "Faltan los datos del cálculo");
  // Sin recursos de otros sitios ni almacenamiento: solo scripts propios.
  for (const m of html.matchAll(/<script[^>]*src="([^"]+)"/g)) assert.ok(m[1].startsWith("/"), `Script externo ${m[1]}`);
  assert.ok(!/localStorage|sessionStorage|document\.cookie|fetch\(/.test(html), "El test no debe guardar ni pedir datos");
  // Las páginas de las votaciones y las fichas de ley del resultado existen.
  for (const p of datos.preguntas) {
    assert.ok(existsSync(pagina(p.ley)), `Falta ${p.ley}`);
    for (const v of p.votaciones) assert.ok(existsSync(pagina(v.url)), `Falta ${v.url}`);
  }
  // Publicado (#64): se indexa, sin aviso de versión preliminar, en el menú, en la portada y en el sitemap.
  assert.equal(esPreliminar(), false);
  assert.ok(!html.includes('<meta name="robots" content="noindex">') && !html.includes("data-preliminar"));
  const inicio = leer(rutas.inicio());
  const menu = inicio.match(/<nav aria-label="Principal"[\s\S]*?<\/nav>/)?.[0] ?? "";
  assert.ok(menu.includes(`href="${rutas.testAfinidad()}"`), "Falta el test en el menú");
  const portada = inicio.match(/<main[\s\S]*<\/main>/)?.[0] ?? "";
  assert.ok(portada.includes(`href="${rutas.testAfinidad()}"`), "Falta el test en la portada");
  assert.ok(readFileSync(join(dist, "sitemap.xml"), "utf-8").includes(`${rutas.testAfinidad()}</loc>`), "Falta el test en el sitemap");
  });

test("diseño: composición en la portada, estadísticas en el menú y listas largas paginables", () => {
  const portada = leer(rutas.inicio());
  const periodo = periodos().find((p) => p.vigente).id;
  for (const c of composicion(periodo)) {
    const panel = portada.split(`data-panel-camara="${c.nombre}"`)[1]?.split("</svg>")[0] ?? "";
    assert.equal((panel.match(/<circle /g) ?? []).length, c.total, c.nombre);
    // Si la API publica menos legisladores que bancas, la portada lo avisa (#113).
    const camara = portada.split(`data-panel-camara="${c.nombre}"`)[1]?.split("data-panel-camara=")[0] ?? "";
    assert.equal(camara.includes(fijo(textos.portada.composicion.laListaOficialMarcaA)), c.total !== c.bancas, `${c.nombre}: aviso de bancas`);
  }
  assert.ok(portada.includes('id="telegram-portada"') && portada.includes(`href="${rutas.botTelegram()}"`));
  assert.ok(leer(rutas.estadisticas()).includes(fijo(textos.general.menu.estadisticas)));
  assert.ok(portada.includes(`href="${rutas.estadisticas()}"`));
  assert.ok(leer(rutas.leyes()).includes("data-paginar"), "El catálogo de leyes no se pagina");
  assert.ok(!leer(rutas.votosPorTema("salud")).includes("Por bancada"), "Votos por tema no lleva bancadas");
});

test("legisladores: vistas previas con las cifras de la página completa, antes de la lista (#249)", () => {
  const html = leer(rutas.legisladores());
  const marcas = [`href="#${rutas.anclaListaLegisladores}"`, 'data-vista-previa="parecidos"', 'data-vista-previa="apoyo"', 'data-vista-previa="declaraciones"', `id="${rutas.anclaListaLegisladores}"`, 'id="filtro-legisladores"'].map((m) => html.indexOf(m));
  assert.ok(marcas.every((x, i) => x > 0 && (i === 0 || x > marcas[i - 1])), marcas.join());
  const datos = (url, id) => JSON.parse(leer(url).match(new RegExp(`id="${id}">([^]*?)</script>`))[1]);
  assert.deepEqual(datos(rutas.legisladores(), "datos-parecidos"), datos(rutas.inicio(), "datos-parecidos"));
  const [previa, completa] = [rutas.legisladores(), rutas.parecidos()].map((url) => datos(url, "datos-apoyo").camaras);
  for (const clave of ["senado", "diputados"]) {
    assert.deepEqual(Object.keys(previa[clave].vistas), ["consolidado"]);
    assert.deepEqual(previa[clave].vistas.consolidado, completa[clave].vistas.consolidado);
    assert.deepEqual(previa[clave].personas, completa[clave].personas);
  }
  const apoyoPrevio = texto(rutas.legisladores()).split('data-vista-previa="apoyo"')[1].split('data-vista-previa="declaraciones"')[0];
  assert.ok(apoyoPrevio.includes(`href="${rutas.apoyo()}"`) && apoyoPrevio.includes("data-grupo-apoyo") && !apoyoPrevio.includes(`<summary>${fijo(textos.apoyo.pagina.verVotaciones)}`));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "Hay identificadores repetidos");
});

test("ajustes de páginas (#98): tarjetas de enlace, 5 votaciones ajustadas por cámara y textos nuevos", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const tarjetas = (html) => [...html.matchAll(/<a class="tarjeta-enlace" href="([^"]+)"/g)].map((m) => m[1]);
  const legis = texto(rutas.legisladores());
  // En Legisladores, botones arriba: uno por sección de la página, que tiene que existir, y uno por página relacionada.
  const botones = [...legis.split("data-secciones")[1].split("</nav>")[0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(botones.length, 7);
  for (const url of botones) assert.ok(url.startsWith("#") ? legis.includes(`id="${url.slice(1)}"`) : existsSync(pagina(url)), url);
  assert.deepEqual(tarjetas(legis), []);

  const vot = texto(rutas.votaciones());
  const { anios } = votacionesDelPeriodo(periodo);
  assert.deepEqual(tarjetas(vot), [
    rutas.metodologia(rutas.anclasMetodologia.posicionPartidos),
    rutas.coincidencia(),
    rutas.decisionesSinNominal(),
    rutas.sesionesSinQuorum(),
    ...anios.map((a) => a.url),
  ]);
  assert.ok(vot.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.masAjustadas)}"`), '"Cómo se eligen" sigue como enlace');
  for (const c of masAjustadas(periodo)) assert.equal(c.votaciones.length, 5, c.camara);

  assert.ok(texto(rutas.votosPorTema()).includes(fijo(textos.temas.indice.verComoSeCalcula)));
  assert.ok(texto(rutas.estadisticas()).includes(fijo(textos.estadisticas.pagina.unaLeyCuentaUnaVez)));
  const test7714 = datosDelTest(periodo).preguntas.find((p) => p.numeroLey === "7714");
  assert.ok(!test7714.explicacion.includes("Diputados no trató"));
});

test("página de partidos: cuadros de coincidencia, nota de la composición, título y redacción del perfil (#108)", () => {
  const periodo = periodos().find((p) => p.vigente).id;
  const indice = texto(rutas.partidos());
  const tx = textos.partidos.indice;
  assert.ok(!/vitalicios/i.test(indice), "La página de partidos menciona a los senadores vitalicios");
  assert.ok(indice.includes(fijo(tx.notaComposicion)), "Falta la nota de la composición");
  assert.ok(texto(rutas.inicio()).includes(fijo(textos.portada.composicion.unPuntoPorBancaAgrupados)), "La portada perdió su nota");
  const composicion = indice.indexOf('id="titulo-composicion"');
  const cuadros = indice.indexOf("data-coincidencia");
  assert.ok(composicion > 0 && cuadros > composicion && cuadros < indice.indexOf(`id="${rutas.anclaProyectosPorPartido}"`), "Los cuadros no van después de la composición");
  for (const c of coincidencia(periodo).cuadros) {
    assert.ok(indice.includes(fijo(textos.coincidencia.pagina.coincidenciaEntreTodosLosPares.replace("{camara}", c.camara))), `Falta el cuadro de ${c.camara}`);
  }
  assert.ok(indice.includes(fijo(tx.perfilDeCadaPartido)));
  assert.ok(!indice.includes("Es solo un orden"), "Queda la aclaración del orden");
  for (const p of perfilesDePartidos(periodo)) {
    assert.ok(texto(p.url).includes("vistas desde la perspectiva del partido"), `${p.url} no tiene la nueva redacción`);
  }
});

test("el buscador de debates del Laboratorio usa los archivos de Debate, sin otra copia (#198)", () => {
  assert.ok(leer(rutas.debates()).includes(`data-base="${rutas.debate()}"`));
  assert.ok(!existsSync(join(dist, rutas.debates(), "guia.json")));
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.debates()}"`));
});

test("la página de audios ofrece las mismas sesiones que sus datos (#196)", () => {
  const { sesiones, diputados } = JSON.parse(readFileSync(join(dist, rutas.audiosDatos()), "utf-8"));
  const html = leer(rutas.audios());
  for (const s of sesiones) assert.ok(html.includes(`value="${s.id}"`), s.id);
  for (const d of diputados) {
    assert.ok(existsSync(pagina(d.url)), d.url);
    if (d.foto) assert.ok(existsSync(join(dist, d.foto)), d.foto);
  }
});

test("Preguntale a un partido se lee sin JavaScript y enlaza páginas que existen (#100)", () => {
  const html = leer(rutas.preguntale());
  const respuesta = html.split('class="respuesta"')[1].split('class="invitacion"')[0];
  const enlaces = [...respuesta.matchAll(/href="(\/(?:votacion|leyes)\/[^"]+)"/g)].map(([, url]) => url);
  assert.ok(enlaces.length >= 2);
  for (const [, url] of html.matchAll(/"(?:url|ley)":"(\/[^"]+)"/g)) enlaces.push(url);
  for (const url of enlaces) assert.ok(existsSync(pagina(url)), url);
  assert.ok(html.includes(`href="${rutas.testAfinidad()}"`));
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.preguntale()}"`));
});

test("los videos del Senado se enlazan sin cargar nada de YouTube (#197)", () => {
  const html = leer(rutas.videos());
  assert.ok(html.includes("https://www.youtube.com/watch?v="));
  assert.ok(!/<(iframe|script|img|link)[^>]*(youtube|ytimg)/i.test(html));
  for (const [, url] of html.matchAll(/href="(\/votacion\/[^"]+)"/g)) assert.ok(existsSync(pagina(url)), url);
});

test("los viajes van en dos listas separadas y enlazan a fichas que existen (#199)", () => {
  const html = leer(rutas.viajes());
  for (const camara of ["senado", "diputados"]) assert.ok(html.includes(`data-lista="${camara}"`), camara);
  assert.equal(html.match(/class="graficos-viajes"/g)?.length, 2);
  assert.equal(html.match(/Lista oficial leída el \d\d\/\d\d\/20\d\d\./g)?.length, 2);
  for (const [, url] of html.matchAll(/href="(\/legisladores\/[^"]+\/)"/g)) assert.ok(existsSync(pagina(url)), url);
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.viajes()}"`));
});

test("los salarios van por cámara, enlazan a fichas que existen y no traen cédulas (#52)", () => {
  const html = leer(rutas.salarios());
  assert.match(html, /<meta name="robots" content="[^"]*noindex/);
  for (const camara of ["senado", "diputados"]) assert.ok(html.includes(`data-seccion="${camara}"`), camara);
  for (const [, url] of html.matchAll(/href="(\/legisladores\/[^"]+\/)"/g)) assert.ok(existsSync(pagina(url)), url);
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.salarios()}"`));
  const datos = JSON.parse(readFileSync(join(dist, rutas.salariosDatos()), "utf-8"));
  for (const c of Object.values(datos)) for (const p of Object.values(c.personas)) assert.deepEqual(Object.keys(p).sort(), ["filas", "foto", "nombre", "sigla", "url"]);
});

test("las declaraciones juradas enlazan al documento oficial y no traen cédulas ni montos (#46)", () => {
  const html = leer(rutas.declaraciones());
  assert.match(html, /<meta name="robots" content="[^"]*noindex/);
  for (const camara of ["senado", "diputados"]) assert.ok(html.includes(`data-seccion="${camara}"`), camara);
  for (const [, url] of html.matchAll(/href="(\/legisladores\/[^"]+\/)"/g)) assert.ok(existsSync(pagina(url)), url);
  assert.ok(html.includes("djb-descargarpdf/"));
  assert.doesNotMatch(html, /cedula=|G\. \d/);
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.declaraciones()}"`));
});

test("la asistencia separa las sesiones sin quórum y enlaza a fichas que existen (#200)", () => {
  const html = leer(rutas.asistenciaLaboratorio());
  assert.match(html, /<meta name="robots" content="[^"]*noindex/);
  for (const grupo of ["comenzaron", "sinQuorum"]) assert.ok(html.includes(`data-grupo="${grupo}"`), grupo);
  for (const [, url] of html.matchAll(/href="(\/legisladores\/[^"]+\/)"/g)) assert.ok(existsSync(pagina(url)), url);
  const datos = JSON.parse(readFileSync(join(dist, rutas.asistenciaLaboratorioDatos()), "utf-8"));
  for (const p of Object.values(datos.personas)) assert.equal(p.marcas.length, datos.sesiones.length);
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.asistenciaLaboratorio()}"`));
});

test("la página de consultas apunta al servicio y no se indexa (#169)", () => {
  const html = leer(rutas.consultas());
  assert.ok(html.includes(`data-servicio="${rutas.apiConsultas()}"`));
  assert.ok(leer(rutas.laboratorio()).includes(`href="${rutas.consultas()}"`));
  assert.match(html, /<meta name="robots" content="[^"]*noindex/);
});

test("Pregúntale a un partido va debajo de las bancadas, se lee sin JavaScript y enlaza páginas que existen (#100)", () => {
  const html = leer(rutas.partidos());
  const [antes, resto] = html.split(`id="${rutas.anclaPreguntaPartido}"`);
  assert.ok(antes.includes(`id="${rutas.anclaBancadas}"`) && resto.includes("data-coincidencia"));
  const seccion = resto.split("data-coincidencia")[0];
  const [respuesta, invitacion] = seccion.split('class="respuesta"')[1].split('class="invitacion"');
  const enlaces = [...respuesta.matchAll(/href="(\/(?:votacion|leyes)\/[^"]+)"/g)].map(([, url]) => url);
  assert.ok(enlaces.length >= 2 && /\d+ de \d+ \([\d,]+\s?%\)/.test(respuesta));
  for (const [, url] of seccion.matchAll(/"(?:url|ley)":"(\/[^"]+)"/g)) enlaces.push(url);
  for (const url of enlaces) assert.ok(existsSync(pagina(url)), url);
  assert.ok(invitacion.includes(`href="${rutas.testAfinidad()}"`));
});

test("la ficha muestra el salario de quien figura en la nómina de su cámara", () => {
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.salarios}"`), "Sin la sección en la metodología");
  for (const p of legisladores()) {
    const bloque = ficha(p).bloques.find((b) => b.periodoVigente);
    const s = bloque && salarioDe(bloque.id);
    const pagina = leer(p.url);
    assert.equal(pagina.includes('class="salario"'), Boolean(s), p.url);
    assert.equal(pagina.split("data-salario-arriba").length - 1, s ? 2 : 0, p.url);
    if (!s) continue;
    assert.ok(pagina.includes(`id="${rutas.anclaSalario}"`), p.url);
    for (const x of [s.mensual, s.acumulado]) assert.ok(pagina.includes(`>${guaranies(x.presupuestado)}<`), p.url);
    assert.ok(pagina.includes(s.mensual.nomina.replaceAll("&", "&#38;")) || pagina.includes(s.mensual.nomina), p.url);
  }
});

test("los viajes oficiales están en su página, en el menú y en cada ficha (#199)", () => {
  const url = rutas.viajesOficiales();
  const html = leer(url);
  assert.ok(!/<meta name="robots"[^>]*noindex/.test(html));
  assert.equal([...html.matchAll(/<li data-clave=/g)].length, viajes().camaras.reduce((n, c) => n + c.viajes.length, 0));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.viajes}"`), "Sin la sección en la metodología");
  for (const p of legisladores()) {
    const bloque = ficha(p).bloques.find((b) => b.periodoVigente);
    const pagina = leer(p.url);
    assert.equal(pagina.includes("data-viajes"), Boolean(bloque), p.url);
    if (!bloque) continue;
    const v = viajesDe(bloque.id);
    assert.equal([...pagina.matchAll(/<i class="m-[a-z]+" title=/g)].length, v.paises.reduce((n, x) => n + x.total, 0), p.url);
    for (const c of v.listas) assert.ok(pagina.includes(rutas.viajesDeCamara(c, bloque.nombre)), `${p.url} ${c}`);
  }
});

test("la portada muestra los destinos de los viajes de cada cámara, por separado (#246)", () => {
  const html = leer("/");
  const [antes, resto] = html.split(`id="${rutas.anclaViajes}"`);
  assert.ok(antes.includes(`id="${rutas.anclaPalabras}"`), "Va después de las palabras de los debates");
  const seccion = resto.split("</section>")[0];
  for (const c of viajes().camaras) {
    assert.ok(seccion.includes(`data-elige="${c.id}"`) && seccion.includes(`data-panel="${c.id}"`));
    // Cada país enlaza a sus viajes dos veces: en el mapa y en la lista.
    for (const p of graficos(c).paises) assert.equal(seccion.replaceAll("&amp;", "&").split(`href="${rutas.viajesDeCamara(c.id, p.nombre)}"`).length, 3, `${c.id}: ${p.nombre}`);
  }
});

for (const camara of ["diputados", "senadores"]) test(`Debate, ${camara}: primero las nubes y después el buscador, con todos los archivos que puede pedir (#194, #198, #204)`, () => {
  const url = rutas.debate(camara);
  const html = leer(url);
  assert.ok(!/<meta name="robots"[^>]*noindex/.test(html));
  const orden = ['id="mas-usadas"', `id="${rutas.anclaPalabrasPartidos}"`, 'id="por-trimestre"', 'id="por-diputado"', `id="${rutas.anclaBuscadorDebate}"`, "data-debates", ...(camara === "diputados" ? [`id="${rutas.anclaAudios}"`] : []), `id="${rutas.anclaVideos}"`, 'id="como-se-hizo"'].map((x) => html.indexOf(x));
  assert.ok(orden.every((n, i) => n > 0 && (!i || n > orden[i - 1])), `Orden ${orden}`);
  const bytes = statSync(pagina(url)).size;
  assert.ok(bytes < 1_000_000, `${url} pesa ${bytes} bytes`);
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.debate}"`), "Sin la sección en la metodología");
  const abrir = (ruta) => JSON.parse(readFileSync(join(dist, ruta), "utf-8"));
  // Lleva a la página de la otra cámara, y se ve cuál es esta.
  for (const c of ["diputados", "senadores"]) assert.ok(html.includes(`href="${rutas.debate(c)}"`), c);
  assert.ok(html.includes(`href="${url}" aria-current="page"`));
  const guia = abrir(rutas.debateGuia(camara));
  guia.primeras.forEach((palabra, n) => assert.ok(Object.hasOwn(abrir(rutas.debateIndice(n, camara)), palabra), palabra));
  guia.inicioTextos.forEach((desde, n) => assert.equal(abrir(rutas.debateTextos(n, camara))[0].desde, desde));
  assert.ok(!existsSync(join(dist, "datos", "propios", camara === "senadores" ? "debates-senado" : "debates")), "El texto de los debates está dos veces");
});

test("las nubes de cada partido están en Debate y en Partidos, lo que más se repite en Debate y en la portada, una cámara por vez (#194, #204)", () => {
  const cuantos = (c) => palabras(c).partidos.length;
  const nubesEn = { [rutas.debate()]: cuantos("diputados"), [rutas.debate("senadores")]: cuantos("senadores"), [rutas.partidos()]: cuantos("diputados") + cuantos("senadores"), [rutas.inicio()]: 0 };
  for (const url of [rutas.debate(), rutas.debate("senadores"), rutas.partidos(), rutas.inicio()]) {
    const html = leer(url);
    assert.equal([...html.matchAll(/data-nube-partido="/g)].length, nubesEn[url], url);
    assert.equal(html.includes('data-panel="frases"'), url !== rutas.partidos(), url);
    assert.ok(html.includes(textos.debate.aviso.split("**")[1]), `${url} no aclara que las cámaras van por separado`);
    if (url === rutas.partidos() || url === rutas.inicio()) for (const c of ["diputados", "senadores"]) assert.ok(html.includes(`data-elige="${c}"`) && html.includes(`href="${rutas.debate(c)}"`), `${url}: ${c}`);
    for (const [, destino] of html.matchAll(/href="(\/debate\/[^"]*)" data-sugerida/g)) assert.ok(destino.endsWith(`#${rutas.anclaBuscadorDebate}`), destino);
  }
  const html = leer(rutas.partidos());
  const [unidad, nubes, temas] = [rutas.anclaUnidadDeVoto, rutas.anclaPalabrasPartidos, rutas.anclaProyectosPorPartido].map((x) => html.indexOf(`id="${x}"`));
  assert.ok(unidad < nubes && nubes < temas);
});

test("más votaciones de Diputados: sección aparte con su fuente, el motivo de que no esté el Senado y enlaces desde las leyes (#195)", () => {
  const tx = textos.votaciones.masDiputados;
  const html = leer(rutas.votaciones());
  const [antes, seccion] = html.split(`<section class="mas-votaciones" id="${rutas.anclaMasVotaciones}"`);
  assert.ok(antes.includes(fijo(textos.votaciones.pagina.deDondeVienen)) && antes.includes(`href="${rutas.masVotaciones()}"`));
  for (const t of [tx.origen, tx.separadas, tx.senado.texto, tx.periodo.texto]) assert.ok(seccion.includes(fijo(t)), t);
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.masVotaciones}"`));
  const { diputados, votaciones } = JSON.parse(readFileSync(join(dist, rutas.masVotacionesDatos()), "utf-8"));
  assert.equal(votaciones.length, masVotaciones().votaciones.length);
  for (const d of diputados) {
    assert.ok(existsSync(pagina(d.url)), d.url);
    assert.ok(!d.foto || existsSync(join(dist, d.foto)), d.foto);
  }
  const conLey = votaciones.filter((v) => v.ley);
  assert.ok(conLey.length > 50);
  for (const v of conLey) assert.ok(leer(v.ley.url).includes(`href="${rutas.masVotaciones(v.id)}"`), v.id);
});

test("Debate termina con los audios y videos oficiales, sin cargar nada de otros sitios (#196, #197, #236)", () => {
  const html = leer(rutas.debate());
  const v = videos();
  assert.ok(html.includes(`id="${rutas.anclaAudios}"`) && html.includes(`id="${rutas.anclaVideos}"`));
  for (const camara of [v.diputados, v.senado]) assert.ok(html.includes(`${camara.sesiones.length} de ${camara.total}`), "Falta la cobertura");
  // Los audios y los videos se piden solo al tocarlos.
  assert.ok(!/<(iframe|img|source|audio)[^>]+src="https?:/.test(html), "Carga algo de otro sitio");
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.grabaciones}"`), "Sin la sección en la metodología");
  const abrir = (ruta) => JSON.parse(readFileSync(join(dist, ruta), "utf-8"));
  assert.equal(abrir(rutas.debateVideosDatos()).senado.length, v.senado.sesiones.length);
  const audios = abrir(rutas.debateAudiosDatos());
  for (const d of audios.diputados) assert.ok(existsSync(join(dist, d.url, "index.html")), d.url);
});

test("el editor de textos se sirve desde el propio sitio y queda fuera de los buscadores (#231)", () => {
  const html = readFileSync(join(dist, rutas.editor(), "index.html"), "utf-8");
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(html.includes(`href="${rutas.editorConfiguracion()}"`));
  for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(existsSync(join(dist, src)), src);
  assert.ok(existsSync(join(dist, rutas.editor(), "sveltia", "chunks")));
  const config = JSON.parse(readFileSync(join(dist, rutas.editorConfiguracion()), "utf-8"));
  assert.equal(config.collections.length, 2);
  assert.ok(!readFileSync(join(dist, "sitemap.xml"), "utf-8").includes(rutas.editor()));
});

test("el chat con IA tiene su página, está en el menú y avisa que está a prueba (#245)", () => {
  const html = leer(rutas.chat());
  assert.ok(html.includes(`data-servicio="${rutas.apiConsultas()}"`));
  assert.doesNotMatch(html, /<meta name="robots"/);
  assert.ok(readFileSync(join(dist, "sitemap.xml"), "utf-8").includes(rutas.absoluta(rutas.chat())));
  assert.ok(html.includes(textos.chat.ventana.privacidad) && html.includes(textos.chat.ventana.prueba));
  assert.ok(html.includes(`href="${rutas.metodologia(rutas.anclasMetodologia.chat)}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.chat}"`));
  assert.ok(leer(rutas.leyes()).includes(`href="${rutas.chat()}"`));
});

test("el chat está en la portada, justo antes del cuadro para colaborar (#245)", () => {
  const html = leer(rutas.inicio());
  const [ultimas, chat, colaborar] = ["ultimas-votaciones", "titulo-chat", "titulo-colaborar"].map((id) => html.indexOf(`id="${id}"`));
  assert.ok(chat > 0 && colaborar > chat && ultimas < chat);
  // La misma ventana del chat, para escribir en la portada, con sus sugerencias.
  assert.ok(html.indexOf(`data-servicio="${rutas.apiConsultas()}"`) > chat);
  for (const s of textos.chat.ventana.sugerencias) assert.ok(html.includes(`data-pregunta="${s}"`), s);
});

test("la burbuja de chat está en todas las páginas, oculta hasta que haya JavaScript (#245)", () => {
  for (const url of todasLasPaginas()) assert.match(leer(url), /<div class="burbuja" hidden data-direccion="\/chat\/\?ventana"/, url);
});

test("las declaraciones juradas están en su página, en Legisladores y en cada ficha, sin cédulas ni montos (#46)", () => {
  const html = leer(rutas.declaracionesJuradas());
  assert.ok(!/<meta name="robots"[^>]*noindex/.test(html));
  for (const camara of ["senado", "diputados"]) assert.ok(html.includes(`data-seccion="${camara}"`), camara);
  for (const [, url] of html.matchAll(/href="(\/legisladores\/[^"]+\/)"/g)) assert.ok(existsSync(pagina(url)), url);
  assert.doesNotMatch(html, /cedula=|G\. \d/);
  assert.ok(leer(rutas.legisladores()).includes(`href="${rutas.declaracionesJuradas()}"`));
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.declaraciones}"`), "Sin la sección en la metodología");
  for (const p of legisladores()) {
    const bloque = ficha(p).bloques.find((b) => b.periodoVigente);
    const pag = leer(p.url);
    assert.equal(pag.includes("data-declaraciones"), Boolean(bloque), p.url);
    assert.equal(pag.includes("data-declaracion-arriba"), Boolean(bloque) && declaracionesDe(bloque.id).lista.length > 0, p.url);
    if (bloque) for (const d of declaracionesDe(bloque.id).lista) assert.ok(pag.includes(d.url) && html.includes(d.url), p.url);
  }
});

test("la ficha muestra el perfil temático con las cifras de cada tema (#253)", () => {
  assert.ok(leer(rutas.metodologia()).includes(`id="${rutas.anclasMetodologia.perfilTematico}"`), "Sin la sección en la metodología");
  for (const p of legisladores()) {
    const b = ficha(p).bloques[0];
    const { proyectos, votos } = perfilTematico(b.id, b.periodo, b.camara);
    const seccion = leer(p.url).split("data-perfil-tematico")[1]?.split("</section>")[0];
    assert.equal(Boolean(seccion), proyectos.total + votos.total > 0, p.url);
    if (seccion) assert.equal(seccion.split("<li data-tema=").length - 1, proyectos.temas.length + votos.temas.length, p.url);
  }
});
