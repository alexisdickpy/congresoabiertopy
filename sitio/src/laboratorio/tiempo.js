/** Duración de un audio (#196): "0:45", "12:07", "1:02:30". */
export function duracion(segundos) {
  const [h, m, s] = [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, Math.round(segundos) % 60];
  const dos = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${dos(m)}:${dos(s)}` : `${m}:${dos(s)}`;
}
