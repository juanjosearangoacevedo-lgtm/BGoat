import assert from "node:assert/strict";
import { test } from "node:test";
import { consultarHistorial } from "../src/lib/historial.js";

/**
 * El historial de un registro (`lib/historial.js`): que otras filas lo
 * nombran. Decide si Eliminar borra la fila o la marca `eliminado_en`.
 * Se prueba con una consulta falsa, sin base de datos.
 */
function consultaFalsa({ llaves, conteos }) {
  return async (sql, parametros) => {
    if (sql.includes("information_schema")) return llaves;
    const tabla = sql.match(/FROM `([a-z_]+)`/)[1];
    return [{ total: conteos[tabla] ?? 0, parametros }];
  };
}

test("sin filas que lo nombren, no tiene historial", async () => {
  const q = consultaFalsa({ llaves: [{ tabla: "lote_detalle_talla_color", columna: "id_talla" }], conteos: {} });
  const historial = await consultarHistorial("tallas_prueba_1", 9, q);
  assert.equal(historial.total, 0);
  assert.equal(historial.resumen, "");
});

test("el historial se resume para la persona, en singular y plural", async () => {
  const q = consultaFalsa({
    llaves: [
      { tabla: "lotes", columna: "id_cliente" },
      { tabla: "registros_horarios", columna: "id_lote" },
    ],
    conteos: { lotes: 1, registros_horarios: 12 },
  });
  const historial = await consultarHistorial("clientes_prueba_2", 3, q);
  assert.equal(historial.total, 13);
  assert.equal(historial.resumen, "1 lote y 12 registros de producción");
});

test("una columna con nombre raro en el esquema se ignora", async () => {
  const q = consultaFalsa({ llaves: [{ tabla: "lotes`; DROP", columna: "id" }], conteos: {} });
  const historial = await consultarHistorial("clientes_prueba_3", 1, q);
  assert.equal(historial.total, 0);
});
