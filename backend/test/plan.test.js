import assert from "node:assert/strict";
import { test } from "node:test";
import { fechaDeEntrega, personasPorDia, validarEficienciaEsperada } from "../src/lib/plan.js";

/**
 * La fecha de entrega segun las operarias disponibles (`lib/plan.js`).
 * Funciones puras: no necesitan base de datos.
 *
 * Calendario de prueba: 480 minutos de lunes a sabado, domingo cerrado.
 * 2026-11-02 es lunes.
 */
const minutosDelDia = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() === 0 ? 0 : 480);
const base = { inicio: "2026-11-02", sam: 10, eficienciaPct: 100, minutosDelDia };

test("con operarias fijas, la entrega sale de la formula dia por dia", () => {
  // 10 operarias x 480 min / SAM 10 = 480 prendas por dia -> 960 en dos dias.
  assert.equal(fechaDeEntrega({ ...base, cantidad: 960, personas: 10 }), "2026-11-03");
  // El domingo no suma: 7 dias de 480 terminan el lunes siguiente.
  assert.equal(fechaDeEntrega({ ...base, cantidad: 480 * 7, personas: 10 }), "2026-11-09");
});

test("mas operarias adelantan la entrega y menos la atrasan", () => {
  const con = (personas) => fechaDeEntrega({ ...base, cantidad: 2400, personas });
  assert.equal(con(10), "2026-11-06"); // 5 dias
  assert.equal(con(20), "2026-11-04"); // 2.5 dias -> tercer dia
  assert.equal(con(5), "2026-11-12"); // 10 dias habiles
});

test("cada dia cuenta con las operarias de su jornada y el resto con las de la ultima", () => {
  const personas = personasPorDia([
    { fecha: "2026-11-03", cantidad_operarias: 20 },
    { fecha: "2026-11-02", cantidad_operarias: 10 },
  ]);
  assert.equal(personas("2026-11-02"), 10);
  assert.equal(personas("2026-11-03"), 20);
  assert.equal(personas("2026-11-10"), 20); // dia futuro: las de la ultima jornada
  // 480 (lunes, 10) + 960 (martes, 20) + 960 (miercoles, 20) = 2400
  assert.equal(fechaDeEntrega({ ...base, cantidad: 2400, personas }), "2026-11-04");
});

test("sin operarias, sin SAM o sin eficiencia no hay entrega", () => {
  assert.equal(fechaDeEntrega({ ...base, cantidad: 100, personas: personasPorDia([]) }), null);
  assert.equal(fechaDeEntrega({ ...base, cantidad: 100, personas: 10, sam: 0 }), null);
  assert.equal(fechaDeEntrega({ ...base, cantidad: 100, personas: 10, eficienciaPct: 0 }), null);
});

test("la eficiencia esperada es obligatoria: sin ella no hay fecha de entrega", () => {
  for (const vacia of [undefined, null, "", "  "]) {
    assert.throws(() => validarEficienciaEsperada(vacia), /obligatoria/);
  }
  assert.throws(() => validarEficienciaEsperada(0), /entre 1 y 100/);
  assert.throws(() => validarEficienciaEsperada(120), /entre 1 y 100/);
  assert.throws(() => validarEficienciaEsperada("abc"), /entre 1 y 100/);
  assert.equal(validarEficienciaEsperada("65"), 65);
  assert.equal(validarEficienciaEsperada("72,5"), 72.5);
});
