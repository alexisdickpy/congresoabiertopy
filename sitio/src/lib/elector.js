// Elector: los botones con data-elige muestran un solo panel (data-panel) de su caja. Corre en el navegador; sin
// JavaScript se ven todos los paneles y los botones (data-botones) quedan ocultos.
export function elector(caja) {
  const botones = [...caja.querySelectorAll("[data-elige]")];
  const paneles = [...caja.querySelectorAll("[data-panel]")];
  const elegir = (id) => {
    for (const b of botones) b.setAttribute("aria-pressed", String(b.dataset.elige === id));
    for (const x of paneles) x.hidden = x.dataset.panel !== id;
  };
  for (const b of botones) b.addEventListener("click", () => elegir(b.dataset.elige));
  for (const x of caja.querySelectorAll("[data-botones]")) x.hidden = false;
  elegir(caja.dataset.inicial);
  return elegir;
}
