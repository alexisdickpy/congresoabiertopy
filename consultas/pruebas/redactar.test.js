import assert from "node:assert/strict";
import { test } from "node:test";

import { comprobar, hechos, textoDe } from "../redactar.js";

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

test("un nombre suelto que no es de nadie no confunde una cifra correcta", () => {
  const datos = ["En Senadores, Esperanza Martínez de Portillo es quien figura en más: 13 proyectos sobre Salud (8,1 % de los 161)", "En Diputados, Miguel Angel del Puerto Silva: 24 proyectos"];
  assert.ok(comprobar("Esperanza Martínez presentó más proyectos sobre Salud en el Senado, con 13, y Miguel Angel del Puerto Silva en Diputados, con 24.", datos, "¿quién?").bien);
  assert.ok(!comprobar("Esperanza Martínez presentó más proyectos sobre Salud en el Senado, con 24.", datos, "¿quién?").bien);
});

test("quita el sí que no responde a nada, y lo deja en las preguntas de sí o no", () => {
  const salida = (t) => ({ choices: [{ message: { content: t } }] });
  assert.equal(textoDe(salida("Sí, hay 45 senadores."), "¿Cuántos senadores hay?"), "Hay 45 senadores.");
  assert.equal(textoDe(salida("Sí, presentó 3."), "¿Presentó alguno?"), "Sí, presentó 3.");
});

test("un sí o un no contrario a los datos se rechaza", () => {
  const no = ["No: Hugo Joel Meza no figura como autor de ningún proyecto con “vivienda” en el título."];
  assert.ok(!comprobar("Sí, Hugo Joel Meza no figura como autor de ningún proyecto.", no, "¿Hugo Meza presentó algo?").bien);
  assert.ok(comprobar("No, Hugo Joel Meza no figura como autor de ninguno.", no, "¿Hugo Meza presentó algo?").bien);
});

test("no deja decir que no hay cuando el programa encontró", () => {
  const datos = ["Se sancionaron 113 leyes en 2026.", "De la más reciente a la más antigua (113 en total):"];
  assert.ok(!comprobar("No hay registros de leyes sancionadas en 2026.", datos, "¿Cuántas leyes salieron este año?").bien);
  assert.ok(comprobar("En 2026 se sancionaron 113 leyes.", datos, "¿Cuántas leyes salieron este año?").bien);
});

test("quita un no que contradice lo que sigue, y deja el que corresponde", () => {
  const salida = (t) => ({ choices: [{ message: { content: t } }] });
  assert.equal(textoDe(salida("No. Los registros muestran que viajó 4 veces."), "¿Natalicio Chase viajó?"), "Los registros muestran que viajó 4 veces.");
  assert.equal(textoDe(salida("No, ya no figura en ejercicio."), "¿Kattya González sigue siendo senadora?"), "No, ya no figura en ejercicio.");
});

test("un total general no se cuenta como si fuera del tema preguntado", () => {
  const datos = ["En Senadores, quienes figuran como autores de más proyectos que ya son ley: Regina Valiente (ANR), 36 de 104."];
  assert.equal(comprobar("Regina Valiente tiene 36 leyes de seguridad aprobadas.", datos, "¿quién hizo aprobar más leyes de seguridad?").bien, false);
  assert.equal(comprobar("Regina Valiente tiene 36 proyectos que ya son ley.", datos, "¿quién hizo aprobar más leyes de seguridad?").bien, true);
});

test("la ANR va en femenino", () => {
  const de = (t) => textoDe({ response: t }, "¿Qué partido?");
  assert.equal(de("El partido que más apoyó fue el ANR, y del ANR son 46."), "El partido que más apoyó fue la ANR, y de la ANR son 46.");
  assert.equal(de("El ANR tiene 23 senadores y el PLRA, 11."), "La ANR tiene 23 senadores y el PLRA, 11.");
});
