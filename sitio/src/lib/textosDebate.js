// Textos de Debate para una cámara (#204): completa {uno} ("senador"), {varios} y {lugar} según contenido/debate.json.
import { textos } from "./contenido.js";

export const CAMARAS_DEBATE = ["senadores", "diputados"];

export function textosDebate(camara) {
  const nombres = textos.debate.camaras[camara];
  const completar = (x) =>
    typeof x === "string"
      ? x.replace(/\{(uno|varios|lugar)\}/g, (_, parte) => nombres[parte])
      : Array.isArray(x)
        ? x.map(completar)
        : x && typeof x === "object"
          ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, completar(v)]))
          : x;
  return completar(textos.debate);
}
