/**
 * Orden alfabetico "natural" para listas que ve el usuario (tallas, colores).
 *
 * Los numeros se comparan por su valor (6 antes que 10) y no importan las
 * mayusculas ni las tildes. Es el mismo criterio de `ordenTallasSql` en
 * `backend/src/lib/tallas.js`, para que una lista ordenada en pantalla quede
 * igual a como la devuelve el backend.
 */
const comparador = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

export const compararNatural = (a, b) => comparador.compare(String(a ?? ""), String(b ?? ""));

/** Copia de `lista` ordenada por el texto que devuelve `texto(item)`. */
export const ordenarPor = (lista = [], texto = (item) => item) =>
  [...lista].sort((a, b) => compararNatural(texto(a), texto(b)));
