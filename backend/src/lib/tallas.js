/**
 * El orden de las tallas -> tabla `tallas` (catalogo y desglose del lote).
 *
 * Orden alfabetico por nombre (revision del instructor, noviembre de 2026):
 * antes salian por una escala de confeccion (XS, S, M, L, XL...) que nadie
 * escribia pero que tampoco se entendia al buscar una talla en la lista.
 *
 * Es alfabetico "natural": las que empiezan por numero van primero y por su
 * valor (2, 6, 10, 12, 2T...), no como texto (que pondria 10 antes que 2), y
 * despues las de letras de la A a la Z. Es el mismo criterio de
 * `compararNatural` en `frontend/src/shared/utils/ordenar.js`.
 *
 * Es una expresion de ORDER BY, no una columna: una talla nueva queda en su
 * lugar sin que nadie la acomode. `orden_visual` sigue en la tabla, sin usarse.
 */
export function ordenTallasSql(columna = "nombre") {
  const nombre = `UPPER(TRIM(${columna}))`;
  return [
    `CASE WHEN ${nombre} REGEXP '^[0-9]' THEN 0 ELSE 1 END`,
    `CAST(REGEXP_SUBSTR(${nombre}, '^[0-9]+') AS UNSIGNED)`,
    nombre,
  ].join(", ");
}
