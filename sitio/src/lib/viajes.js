// Viajes oficiales de los legisladores (#199). Sin HTML. Lee datos/propios/viajes.json, que arma cada semana
// .github/workflows/semanal.yml con las listas de cada cámara. En la página van siempre por separado; en la ficha de un
// legislador se juntan los suyos (viajesDe).
import { fichas } from "./asistencia.js";
import { leerJson } from "./datos.js";
import { normalizar } from "./texto.js";
import { MOTIVOS, paisesDe, recorrer } from "./viajesGraficos.js";

/** Aviso que el Senado agrega al final del motivo, a veces con la devolución del viático. */
const NO_REALIZADO = /[\s.(]*\bviaje\s+no\s+realizado\b(\s+devolvi[oó] la totalidad del vi[aá]tico)?[\s.)]*$/i;

/** { motivo, noRealizado }: el motivo oficial sin ese aviso, que se muestra junto a cada persona. */
export function separarAviso(motivo) {
  const sin = motivo.replace(NO_REALIZADO, "");
  return { motivo: sin === "" ? motivo : sin, noRealizado: NO_REALIZADO.test(motivo) };
}

/**
 * Junta en un viaje a quienes figuran en el Senado con las mismas fechas, tipo, organismo, destino y motivo. No compara
 * viajes parecidos: cualquier diferencia los deja aparte.
 */
export function juntar(registros) {
  const viajes = new Map();
  for (const r of registros) {
    const { motivo, noRealizado } = separarAviso(r.motivo);
    const clave = JSON.stringify([r.fecha, r.hasta, r.tipo, r.organismo, normalizar(r.destino), normalizar(motivo)]);
    if (!viajes.has(clave)) viajes.set(clave, { ...r, motivo, viajeros: [] });
    viajes.get(clave).viajeros.push({ id: r.legisladores[0], asignado: r.asignado, devuelto: r.devuelto, informes: r.informes, noRealizado });
  }
  return [...viajes.values()];
}

/** Lo que se puede escribir para encontrar un viaje. */
function claveDeViaje(v, nombres) {
  const largas = [v.fecha, v.hasta].filter(Boolean).map((f) => {
    const mes = new Date(`${f}T12:00:00Z`).toLocaleDateString("es-PY", { month: "long", year: "numeric", timeZone: "UTC" });
    return `${f.split("-").reverse().join("/")} ${mes}`;
  });
  return normalizar([...nombres, v.grupo, v.destino, ...paisesDe(v.destino), v.motivo, ...largas].filter(Boolean).join(" "));
}

let guardado;

/** { datos, camaras: [{ id, viajes }], anios }. Los viajes, del más reciente al más antiguo. */
export function viajes() {
  if (guardado) return guardado;
  const datos = leerJson("propios/viajes.json");
  const ids = new Set([datos.senado, datos.diputados].flatMap((c) => c.viajes.flatMap((v) => v.legisladores)));
  const personas = new Map(fichas(ids).map((f) => [f.id, f]));
  const persona = (id) => personas.get(id);
  const porId = {
    senado: juntar(datos.senado.viajes),
    diputados: datos.diputados.viajes.map((v) => ({ ...v, viajeros: v.legisladores.map((id) => ({ id })) })),
  };
  const camaras = Object.entries(porId).map(([id, lista]) => ({
    id,
    viajes: lista.map((v) => {
      const viajeros = v.viajeros.map((p) => ({ ...p, ...persona(p.id) }));
      return { ...v, viajeros, clave: claveDeViaje(v, viajeros.map((p) => p.nombre)) };
    }),
  }));
  const anios = [...new Set(camaras.flatMap((c) => c.viajes.filter((v) => !v.fechaDudosa).map((v) => v.fecha.slice(0, 4))))].sort().reverse();
  guardado = { datos, camaras, anios };
  return guardado;
}

const DIA = 86_400_000;
/** Días después del regreso en que la lista de Diputados todavía puede hablar del mismo viaje: a veces lleva la fecha del informe. */
const DEMORA = 15;

/** Si un registro de la lista de Diputados es el mismo viaje que uno del Senado: mismo país, mismo motivo y fecha que coincide. */
export function mismoViaje(senado, diputados) {
  if (senado.motivo !== diputados.motivo || !senado.paises.some((p) => diputados.paises.includes(p))) return false;
  const [s, d] = [senado.viaje, diputados.viaje];
  // Con el año mal escrito en las dos listas, se comparan el día y el mes.
  if (s.fechaDudosa || d.fechaDudosa) return Boolean(s.fechaDudosa && d.fechaDudosa) && d.fecha.slice(5) >= s.fecha.slice(5) && d.fecha.slice(5) <= s.hasta.slice(5);
  return d.fecha >= s.fecha && Date.parse(d.fecha) <= Date.parse(s.hasta) + DEMORA * DIA;
}

/**
 * Viajes de una persona, a partir de sus registros en cada lista: { total, exterior, interior, motivos, paises, repetidos,
 * enPaisesRepetidos, dobles }. `paises`: [{ nombre, total, motivos, viajes }], del más visitado al menos. `dobles`: los que
 * están en las dos listas, contados una vez.
 */
export function resumir(senado, diputados) {
  const propios = diputados.filter((d) => !senado.some((s) => mismoViaje(s, d)));
  const orden = (x) => x.mes ?? "";
  const lista = [...senado, ...propios].sort((a, b) => orden(a).localeCompare(orden(b)));
  const contar = (xs) => Object.fromEntries(MOTIVOS.map((m) => [m, xs.filter((x) => x.motivo === m).length]));
  const paises = [...new Set(lista.flatMap((x) => x.paises))]
    .map((nombre) => {
      const suyos = lista.filter((x) => x.paises.includes(nombre));
      return { nombre, total: suyos.length, motivos: contar(suyos), viajes: suyos };
    })
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  const repetidos = paises.filter((p) => p.total > 1).map((p) => p.nombre);
  const motivos = contar(lista);
  return {
    total: lista.length,
    exterior: lista.length - motivos.interior,
    interior: motivos.interior,
    motivos,
    paises,
    repetidos,
    enPaisesRepetidos: lista.filter((x) => x.paises.some((p) => repetidos.includes(p))).length,
    dobles: diputados.length - propios.length,
  };
}

let recorridos;

/** Lo de `resumir` para un legislador, más { listas }: las cámaras en cuyas listas figura. */
export function viajesDe(idLegislador) {
  recorridos ??= Object.fromEntries(viajes().camaras.map((c) => [c.id, recorrer(c).lista]));
  const de = (camara) => recorridos[camara].filter((x) => x.persona.id === idLegislador);
  const [senado, diputados] = [de("senado"), de("diputados")];
  return { ...resumir(senado, diputados), listas: [senado.length && "senado", diputados.length && "diputados"].filter(Boolean) };
}
