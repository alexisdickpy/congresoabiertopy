// Contador de visitas sin cookies (#148). Avisa a GoatCounter de cada página vista, de cada clic en un
// enlace al test de afinidad (data-enlace-test) o al bot de Telegram (data-enlace-bot) y, con
// window.contar("nombre"), de otros eventos, como un test iniciado o terminado. No guarda nada en el
// navegador ni envía datos personales: solo la dirección de la página, su título, el sitio desde el que se
// llegó y el tamaño de la pantalla. La dirección del contador viene en data-contador (lib/contador.js).
(function () {
  var script = document.currentScript;
  var destino = script && script.dataset.contador;
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (!destino || local || navigator.webdriver) {
    window.contar = function () {};
    return;
  }

  function enviar(datos) {
    var partes = [];
    for (var clave in datos) {
      if (datos[clave] !== undefined && datos[clave] !== "") {
        partes.push(clave + "=" + encodeURIComponent(datos[clave]));
      }
    }
    partes.push("rnd=" + Math.random().toString(36).slice(2));
    var url = destino + "?" + partes.join("&");
    if (!(navigator.sendBeacon && navigator.sendBeacon(url))) new Image().src = url;
  }

  window.contar = function (evento) {
    enviar({ p: evento, t: evento, e: "true" });
  };

  var enlaceTest = script.dataset.enlaceTest;
  var eventoTest = script.dataset.eventoTest;
  var enlaceBot = script.dataset.enlaceBot;
  var eventoBot = script.dataset.eventoBot;
  // Clic normal o con la rueda del ratón (abrir en otra pestaña).
  function alHacerClic(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    var enlace = e.target.closest && e.target.closest("a[href]");
    if (!enlace) return;
    if (enlaceTest && eventoTest && location.pathname !== enlaceTest && enlace.host === location.host &&
        enlace.pathname === enlaceTest) window.contar(eventoTest);
    if (enlaceBot && eventoBot && enlace.href.indexOf(enlaceBot) === 0) window.contar(eventoBot);
  }
  document.addEventListener("click", alHacerClic);
  document.addEventListener("auxclick", alHacerClic);

  // El chat abierto en la burbuja (data-ventana) cuenta sus eventos, pero no es otra visita.
  if ("ventana" in document.documentElement.dataset) return;
  enviar({
    p: location.pathname,
    t: document.title,
    r: document.referrer,
    s: [screen.width, screen.height, window.devicePixelRatio || 1].join(","),
  });
})();
