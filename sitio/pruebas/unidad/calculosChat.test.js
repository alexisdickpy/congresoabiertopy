// Los cálculos del chat (consultas/generar-calculos.mjs) usan las funciones del sitio: si una cambia, tienen que seguir dando cifras (#201).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { asistencia } from "../../src/lib/asistencia.js";

test("los cálculos del chat se generan sin cifras vacías, y el quórum del Senado cuadra por año", () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "calculos-"));
  try {
    const salida = path.join(carpeta, "calculos.json");
    const consultas = fileURLToPath(new URL("../../../consultas/", import.meta.url));
    execFileSync(process.execPath, ["generar-calculos.mjs", salida], { cwd: consultas });
    const { asuntos } = JSON.parse(fs.readFileSync(salida, "utf8"));
    const filas = JSON.stringify(asuntos.quorum_senado.listas[0].elementos).match(/\d+ de \d+ sesiones/g).map((x) => x.match(/\d+/g).map(Number));
    const a = asistencia("senadores");
    const suma = (i) => filas.reduce((n, f) => n + f[i], 0);
    assert.deepEqual([suma(0), suma(1)], [a.sesiones.filter((s) => s.levantada).length, a.sesiones.length]);
  } finally {
    fs.rmSync(carpeta, { recursive: true });
  }
});
