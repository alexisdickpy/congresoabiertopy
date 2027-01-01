// Perfil temático de cada legislador (#253).
import assert from "node:assert/strict";
import test from "node:test";
import { ficha, legisladores } from "../../src/lib/legisladores.js";
import { perfilTematico } from "../../src/lib/perfilLegislador.js";
import { votosPorTema } from "../../src/lib/votosPorTema.js";

const PERIODO = "2023-2028";
const perfiles = legisladores().flatMap((p) => ficha(p).bloques.filter((b) => b.periodo === PERIODO).map((b) => ({ b, perfil: perfilTematico(b.id, PERIODO, b.camara) })));

test("los totales son los mismos que ya muestra la ficha", () => {
  for (const { b, perfil } of perfiles) {
    assert.equal(perfil.proyectos.total, b.expedientes.proyectosDeLey.total, b.nombre);
    assert.equal(perfil.votos.total, b.votos.total, b.nombre);
    // Cada proyecto y cada voto está en uno o más temas.
    assert.ok(perfil.proyectos.temas.reduce((n, t) => n + t.cantidad, 0) >= perfil.proyectos.total, b.nombre);
    assert.ok(perfil.votos.temas.reduce((n, t) => n + t.total, 0) >= perfil.votos.total, b.nombre);
    for (const t of perfil.proyectos.temas) assert.ok(t.cantidad > 0 && t.porcentaje <= 1 && t.porcentaje <= perfil.proyectos.maximo, b.nombre);
    for (const t of perfil.votos.temas) assert.equal(t.partes.reduce((n, p) => n + p.cantidad, 0), t.total, b.nombre);
  }
});

test("los votos de todos los legisladores suman los de cada tema en su cámara (#37)", () => {
  for (const t of votosPorTema(PERIODO))
    for (const c of t.camaras) {
      const suma = perfiles.filter(({ b }) => b.camara === c.camara).reduce((n, { perfil }) => n + (perfil.votos.temas.find((x) => x.id === t.id)?.total ?? 0), 0);
      assert.equal(suma, c.votos, `${t.id} ${c.camara}`);
    }
});

test("los temas van de más a menos, con el de reserva al final", () => {
  for (const { perfil } of perfiles)
    for (const lista of [perfil.proyectos.temas.map((t) => [t.reserva, t.cantidad]), perfil.votos.temas.map((t) => [t.reserva, t.total])])
      for (let i = 1; i < lista.length; i++) assert.ok(lista[i][0] || lista[i - 1][1] >= lista[i][1]);
});
