import assert from "node:assert/strict";
import { test } from "node:test";

import { comprobar, hechos } from "../redactar.js";

const DATOS = ["En Senadores, quienes más viajaron: José Daniel Oviedo Antúnez (Yo Creo), 27; Norma Beatriz Aquino Luraghi (ANR), 26.", "Hay 1.406 viajes realizados.", "Coinciden en 94,2 % de las votaciones."];
const P = "¿Quién viajó más?";
const bien = (t) => comprobar(t, DATOS, P).bien;

test("acepta lo que está en los datos, aunque cambie las palabras", () => {
  assert.ok(bien("El senador que más viajó es José Daniel Oviedo, con 27 viajes. Le sigue Norma Aquino, con 26."));
  assert.ok(bien("En total figuran 1406 viajes, y coinciden en 94,2% de las votaciones."));
  assert.ok(bien("Con 27 viajes, José Daniel Oviedo Antúnez encabeza la lista de la Cámara de Senadores."));
});

test("rechaza cifras y nombres que no están, y cifras de otra persona", () => {
  assert.ok(!bien("José Daniel Oviedo viajó 28 veces."));
  assert.ok(!bien("José Daniel Oviedo viajó treinta veces."));
  assert.ok(!bien("José Daniel Oviedo viajó cinco veces."));
  assert.ok(!bien("El que más viajó es Silvio Ovelar, con 27 viajes."));
  assert.ok(!bien("El que más viajó es José Daniel Oviedo, con 26 viajes."));
  assert.ok(!bien("Norma Aquino hizo 27 viajes."));
});

test("rechaza opiniones, enlaces y formato", () => {
  assert.ok(!bien("José Daniel Oviedo es un irresponsable: hizo 27 viajes."));
  assert.ok(!bien("Mira https://otro.example para más datos."));
  assert.ok(!bien(""));
});

test("los datos que recibe el modelo son cortos y llevan las aclaraciones", () => {
  const largo = { resumen: "Resumen", listas: [{ titulo: "Lista", total: 50, elementos: Array.from({ length: 10 }, (_, i) => ({ titulo: `Ley ${i}`, detalle: "x".repeat(900) })) }], avisos: ["Aviso"] };
  assert.ok(hechos(largo).join("\n").length < 1500);
  assert.equal(hechos(largo).at(-1), "Aclaración: Aviso");
});
