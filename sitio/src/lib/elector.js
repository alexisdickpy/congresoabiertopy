// Elector: los botones con data-elige muestran un solo panel (data-panel) de su caja. Corre en el navegador; sin
// JavaScript se ven todos los paneles y los botones (data-botones) quedan ocultos.
export function elector(caja) {
  // Una caja puede tener otra adentro: cada una maneja solo lo suyo.
  const suyos = (cuales) => [...caja.querySelectorAll(cuales)].filter((x) => x.closest("[data-elector]") === caja);
  const botones = suyos("[data-elige]");
  const paneles = suyos("[data-panel]");
  const elegir = (id) => {
    for (const b of botones) b.setAttribute("aria-pressed", String(b.dataset.elige === id));
    for (const x of paneles) x.hidden = x.dataset.panel !== id;
  };
  for (const b of botones) b.addEventListener("click", () => elegir(b.dataset.elige));
  for (const x of suyos("[data-botones]")) x.hidden = false;
  elegir(caja.dataset.inicial);
  return elegir;
}
