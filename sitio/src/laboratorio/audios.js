// Audios de las sesiones de Diputados (#196). Sin HTML. Lee laboratorio/datos/audios-diputados.json, que genera
// laboratorio/audios.py. Los audios no se copian: se enlazan los del sitio de la Cámara.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fichas } from "./votaciones.js";

const RUTA = resolve(process.cwd(), "..", "laboratorio", "datos", "audios-diputados.json");
/** Trámite que abre la sesión: se muestra aparte de los temas. */
const TRAMITE = /^(inicio de la sesi[oó]n|asuntos entrados)/i;

let guardado;

export function audios() {
  if (guardado) return guardado;
  const datos = JSON.parse(readFileSync(RUTA, "utf-8"));
  // Un enlace que no responde no se ofrece.
  const sesiones = datos.sesiones.map((s) => ({ ...s, audios: s.audios.filter((a) => a.bytes) })).filter((s) => s.audios.length);
  const todos = sesiones.flatMap((s) => s.audios);
  const diputados = fichas(new Set(todos.filter((a) => a.idLegislador).map((a) => String(a.idLegislador)))).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  guardado = {
    datos,
    sesiones,
    diputados,
    total: todos.length,
    sinDiario: sesiones.filter((s) => !s.diario).length,
    paraNavegador: () => paraNavegador(sesiones, diputados),
  };
  return guardado;
}

/** Sesiones de la más reciente a la más antigua. Cada audio: u (dirección), s (segundos), h (hora) y, según el caso, el
 * orador (d: posición en `diputados`, o r: nombre sin unir) o el tema (t, con e, p y f: expediente, proyecto y resultado). */
function paraNavegador(sesiones, diputados) {
  const lugar = new Map(diputados.map((d, i) => [d.id, i]));
  return {
    diputados,
    sesiones: [...sesiones].reverse().map((s) => ({
      id: s.id,
      fecha: s.fecha,
      tipo: s.tipo,
      url: s.url,
      diario: s.diario ?? undefined,
      audios: s.audios.map((a) => ({
        u: a.url,
        s: a.segundos ?? undefined,
        h: a.hora ?? undefined,
        ...("orador" in a
          ? { d: a.idLegislador ? lugar.get(String(a.idLegislador)) : undefined, r: a.idLegislador ? undefined : a.orador, x: a.dudoso || undefined }
          : { t: a.asunto ?? "", e: a.expediente ?? undefined, p: a.proyecto ?? undefined, f: a.resultado ?? undefined, i: TRAMITE.test(a.asunto ?? "") || undefined }),
      })),
    })),
  };
}
