// Textos de asistencia de una cámara: los del Senado son los de Diputados con los cambios de `senado` (contenido/asistencia.json).
import { textos } from "./contenido.js";

const esObjeto = (x) => x && typeof x === "object" && !Array.isArray(x);
const juntar = (base, cambios) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, !(k in cambios) ? v : esObjeto(v) && esObjeto(cambios[k]) ? { ...juntar(v, cambios[k]), ...Object.fromEntries(Object.entries(cambios[k]).filter(([c]) => !(c in v))) } : cambios[k]]));

export const textosAsistencia = (camara) => (camara === "senadores" ? juntar(textos.asistencia.pagina, textos.asistencia.senado) : textos.asistencia.pagina);
