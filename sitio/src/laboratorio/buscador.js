// Búsqueda de un término entre los contados (#194). Sin HTML ni dependencias: corre en el navegador.

/** Misma forma que las claves de laboratorio/palabras.py: minúsculas, sin tildes y con la ñ. */
export const claveDe = (texto) =>
  String(texto)
    .toLowerCase()
    .replace(/[’ʼ´‘`]/g, "'")
    .replaceAll("ñ", "\0")
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replaceAll("\0", "ñ")
    .replace(/[^\p{L}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Término igual a lo buscado, o null, y hasta ocho que lo contienen, de más a menos usados (el orden de la lista). */
export function buscarTermino(terminos, texto) {
  const clave = claveDe(texto);
  if (!clave) return { exacto: null, parecidos: [] };
  const exacto = terminos.find((t) => t[0] === clave) ?? null;
  const parecidos = terminos.filter((t) => t !== exacto && ` ${t[0]}`.includes(` ${clave}`)).slice(0, 8);
  return { exacto, parecidos };
}

export const cadaDiezMil = (usos, palabras) => (palabras ? (usos / palabras) * 10000 : 0);
