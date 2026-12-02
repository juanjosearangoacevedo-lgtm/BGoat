import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatearCodigo,
  generadorDeCodigo,
  numeroDeCodigo,
  ordenModulosSql,
} from "../src/lib/codigos.js";
import { ordenTallasSql } from "../src/lib/tallas.js";

/**
 * Los codigos que asigna el sistema (MOD-01, OP-001) y el orden de las tallas.
 * No necesitan base de datos: la consulta se cambia por una falsa. Que el SQL
 * lea bien los codigos y ordene bien las tallas se prueba contra MySQL.
 */
const modulo = { tabla: "modulos", columna: "codigo", prefijo: "MOD-", ancho: 2 };
const operario = { tabla: "operarios", columna: "codigo_operario", prefijo: "OP-", ancho: 3 };

/** Una consulta falsa que devuelve `maximo` y guarda con que se la llamo. */
function consultaCon(maximo) {
  const llamadas = [];
  const consulta = async (sql, parametros) => {
    llamadas.push({ sql, parametros });
    return { maximo };
  };
  return { consulta, llamadas };
}

test("el siguiente codigo es el mas alto que existe mas uno", async () => {
  const { consulta } = consultaCon(12);
  assert.equal(await generadorDeCodigo(modulo, consulta)(), "MOD-13");
});

test("sin ningun codigo todavia arranca en 1", async () => {
  const { consulta } = consultaCon(null);
  assert.equal(await generadorDeCodigo(modulo, consulta)(), "MOD-01");
  assert.equal(await generadorDeCodigo(operario, consulta)(), "OP-001");
});

test("el operario lleva tres cifras y el modulo dos, y crecen cuando hace falta", async () => {
  assert.equal(await generadorDeCodigo(operario, consultaCon(8).consulta)(), "OP-009");
  assert.equal(await generadorDeCodigo(operario, consultaCon(999).consulta)(), "OP-1000");
  assert.equal(await generadorDeCodigo(modulo, consultaCon(99).consulta)(), "MOD-100");
});

test("la consulta mira solo los codigos con ese formato", async () => {
  const { consulta, llamadas } = consultaCon(3);
  await generadorDeCodigo(modulo, consulta)();

  assert.deepEqual(llamadas[0].parametros, [5, "^MOD-[0-9]+$"]);
  assert.match(llamadas[0].sql, /FROM `modulos`/);
  assert.match(llamadas[0].sql, /`codigo` REGEXP \?/);
});

test("formatearCodigo y numeroDeCodigo se corresponden", () => {
  assert.equal(formatearCodigo("MOD-", 7, 2), "MOD-07");
  assert.equal(numeroDeCodigo("MOD-", "MOD-07"), 7);
  assert.equal(numeroDeCodigo("MOD-", "MOD-"), null);
  assert.equal(numeroDeCodigo("MOD-", "M1"), null);
  assert.equal(numeroDeCodigo("MOD-", "MOD-7B"), null);
  assert.equal(numeroDeCodigo("MOD-", null), null);
});

test("los modulos se ordenan por el numero de su codigo, no por texto", () => {
  // Por texto, MOD-100 quedaria antes que MOD-11; por el numero, despues.
  assert.equal(ordenModulosSql(), "CAST(REGEXP_SUBSTR(codigo, '[0-9]+') AS UNSIGNED), codigo");
  assert.equal(
    ordenModulosSql("m.codigo"),
    "CAST(REGEXP_SUBSTR(m.codigo, '[0-9]+') AS UNSIGNED), m.codigo",
  );
});

test("un nombre de tabla o columna raro no se acepta", () => {
  assert.throws(() => generadorDeCodigo({ ...modulo, tabla: "modulos; DROP TABLE x" }), /invalido/);
  assert.throws(() => generadorDeCodigo({ ...modulo, columna: "codigo`" }), /invalido/);
});

// --- Orden de las tallas ------------------------------------------------

test("las tallas se ordenan alfabeticamente, con los numeros por su valor", () => {
  const sql = ordenTallasSql("t.nombre");

  assert.match(sql, /UPPER\(TRIM\(t\.nombre\)\)/);
  // Primero las que empiezan por numero, por su valor; luego el nombre A-Z.
  assert.match(sql, /REGEXP '\^\[0-9\]' THEN 0 ELSE 1/);
  assert.match(sql, /CAST\(REGEXP_SUBSTR\(UPPER\(TRIM\(t\.nombre\)\), '\^\[0-9\]\+'\) AS UNSIGNED\)/);
  assert.ok(sql.trim().endsWith("UPPER(TRIM(t.nombre))"), "desempata por el nombre");
  assert.doesNotMatch(sql, /FIELD\(/, "ya no usa la escala de confeccion");
});
