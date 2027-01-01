// Perfil temático de un legislador para su ficha (#253): en qué temas presenta proyectos de ley y cómo votó en cada uno.
// Sin HTML.
//
// Criterios (docs/metodologia.md):
// - Tema: la clasificación propia (lib/temas.js). Un proyecto con dos temas cuenta en los dos, así que los porcentajes
//   de los proyectos pueden sumar más de 100.
// - Proyectos: los de ley del período en que figura entre los autores, los mismos de su ficha (lib/expedientes.js).
//   El porcentaje es sobre el total de sus proyectos. `habitual`: la misma cuenta con todos los de su cámara (#178).
// - Votos: los de votaciones nominales sobre proyectos de ley, los mismos del resumen de su ficha. Reparto en las
//   categorías oficiales, sobre todas las votaciones del tema en que figura, incluidos AUSENTE y NO VOTA.
// - Orden: de más a menos proyectos o votaciones, con el tema de reserva al final. Sin cifra única de apoyo ni ranking.
import { expedientesDe } from "./expedientes.js";
import { barra, claseDeCategoria, ordenarCategorias, proporcion } from "./ficha.js";
import { esDeProyectoDeLey, votosDelPeriodo } from "./legisladores.js";
import { proyectosPorPartido } from "./proyectosPorPartido.js";
import * as rutas from "./rutas.js";
import { temas, temasDeProyectos } from "./temas.js";

/** Temas a la vista en cada gráfico; los demás van plegados. */
export const A_LA_VISTA = 6;

const porCantidad = (a, b) => a.reserva - b.reserva || b.cuantos - a.cuantos;

/** [{ tema, elementos }] de los temas que tienen alguno. `idDe` da el proyecto de cada elemento. */
function repartir(elementos, idDe, periodo) {
  const conTemas = elementos.map((x) => ({ x, ids: temasDeProyectos([{ periodo, idProyecto: idDe(x) }]).filtro }));
  return temas()
    .map((tema) => ({ tema, elementos: conTemas.filter((e) => e.ids.includes(tema.id)).map((e) => e.x) }))
    .filter((t) => t.elementos.length);
}

/**
 * { proyectos: { total, maximo, temas: [{ id, nombre, habitual, ...proporcion }] },
 *   votos: { total, leyenda, temas: [{ id, nombre, url, total, barra, partes }] } }
 */
export function perfilTematico(idLegislador, periodo, camara) {
  const proyectos = expedientesDe(idLegislador, periodo).proyectosDeLey.lista;
  const deCamara = new Map((proyectosPorPartido(periodo).camaras.find((c) => c.camara === camara)?.temas ?? []).map((t) => [t.id, t.parte]));
  const temasProyectos = repartir(proyectos, (p) => p.id, periodo)
    .map(({ tema, elementos }) => ({ id: tema.id, nombre: tema.nombre, reserva: tema.reserva, habitual: deCamara.get(tema.id) ?? 0, cuantos: elementos.length, ...proporcion(elementos.length, proyectos.length) }))
    .sort(porCantidad);

  const votos = (votosDelPeriodo(periodo).get(idLegislador) ?? []).filter((x) => esDeProyectoDeLey(x.votacion));
  const temasVotos = repartir(votos, (x) => x.votacion.proyecto?.idProyecto, periodo)
    .map(({ tema, elementos }) => {
      const categorias = ordenarCategorias(elementos.map((x) => x.sentido));
      const celdas = categorias.map((c) => proporcion(elementos.filter((x) => x.sentido === c).length, elementos.length));
      const partes = categorias.map((categoria, n) => ({ categoria, clase: claseDeCategoria(categoria), ...celdas[n] })).filter((p) => p.cantidad);
      return { id: tema.id, nombre: tema.nombre, reserva: tema.reserva, url: rutas.votosPorTema(tema.id), total: elementos.length, cuantos: elementos.length, barra: barra(categorias, celdas), partes };
    })
    .sort(porCantidad);
  const usadas = ordenarCategorias(votos.map((x) => x.sentido)).filter((c) => votos.some((x) => x.sentido === c));

  return {
    proyectos: { total: proyectos.length, maximo: Math.max(0, ...temasProyectos.flatMap((t) => [t.porcentaje, t.habitual])), temas: temasProyectos },
    votos: { total: votos.length, leyenda: usadas.map((categoria) => ({ categoria, clase: claseDeCategoria(categoria) })), temas: temasVotos },
  };
}
