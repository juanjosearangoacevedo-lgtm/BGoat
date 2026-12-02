import { query } from "../config/db.js";
import { ApiError } from "./http.js";

/**
 * Si un registro tiene historial: otros datos que lo nombran.
 *
 * Es lo que separa ELIMINAR de INACTIVAR (revision del instructor, noviembre
 * de 2026; antes eran un solo boton que siempre inactivaba):
 *
 *   - Inactivar: el registro deja de ofrecerse, pero su historia se queda.
 *     Solo lo impide algo que lo este usando AHORA (ver `lib/enlaces.js`).
 *   - Eliminar:  borra la fila de verdad. Solo se puede si nada la nombra
 *     (un cliente sin lotes, una talla que nunca se uso). Si tiene historial,
 *     se rechaza y se le ofrece inactivarlo.
 *
 * No hay una lista escrita a mano de "quien usa que": se lee de las llaves
 * foraneas de la base (`information_schema`), que es la fuente de verdad.
 * Las llaves ON DELETE CASCADE no cuentan: son partes del propio registro (el
 * desglose de un lote, los permisos de un rol) y se van con el. Las demas si,
 * incluidas las SET NULL: borrar una incidencia dejaria en blanco la causa de
 * los registros viejos, y eso es perder historia.
 */
const IDENTIFICADOR = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** Como se le dice a la persona cada tabla que puede nombrar a un registro. */
const NOMBRES = {
  lotes: ["lote", "lotes"],
  lote_detalle_talla_color: ["fila del desglose de un lote", "filas del desglose de lotes"],
  ordenes_produccion: ["orden de producción", "órdenes de producción"],
  jornada_modulo: ["jornada", "jornadas"],
  jornada_operaria: ["jornada de operaria", "jornadas de operarias"],
  registros_horarios: ["registro de producción", "registros de producción"],
  registro_detalle_talla_color: ["detalle de producción", "detalles de producción"],
  registro_minutos_perdidos: ["parada registrada", "paradas registradas"],
  causas_desviacion: ["incidencia", "incidencias"],
  operarios: ["operaria", "operarias"],
  usuarios: ["usuario", "usuarios"],
  sesiones_acceso: ["inicio de sesión", "inicios de sesión"],
  jornada_dia: ["día del horario de planta", "días del horario de planta"],
};

const nombrar = (tabla, total) => {
  const [singular, plural] = NOMBRES[tabla] ?? [tabla.replace(/_/g, " "), tabla.replace(/_/g, " ")];
  return `${total} ${total === 1 ? singular : plural}`;
};

/** "A", "A y B", "A, B y C". */
const enumerar = (partes) =>
  partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;

/** Las llaves que apuntan a `tabla` y que no se borran en cascada. Se leen una vez. */
const cacheLlaves = new Map();

async function llavesHacia(tabla, q) {
  if (cacheLlaves.has(tabla)) return cacheLlaves.get(tabla);
  const filas = await q(
    `SELECT k.TABLE_NAME AS tabla, k.COLUMN_NAME AS columna
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.REFERENTIAL_CONSTRAINTS r
         ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
      WHERE k.REFERENCED_TABLE_SCHEMA = DATABASE()
        AND k.REFERENCED_TABLE_NAME = ?
        AND r.DELETE_RULE <> 'CASCADE'
      ORDER BY k.TABLE_NAME, k.COLUMN_NAME`,
    [tabla],
  );
  const llaves = filas.filter((fila) => IDENTIFICADOR.test(fila.tabla) && IDENTIFICADOR.test(fila.columna));
  cacheLlaves.set(tabla, llaves);
  return llaves;
}

/**
 * `{ total, resumen, detalle }`: cuantas filas nombran al registro, dicho
 * para la persona ("3 lotes y 12 registros de producción"). `total` 0 = se
 * puede borrar. `q` es la funcion de consulta: se cambia para probar sin base.
 */
export async function consultarHistorial(tabla, id, q = query) {
  const llaves = await llavesHacia(tabla, q);
  const porTabla = new Map();

  for (const { tabla: otra, columna } of llaves) {
    const [fila] = await q(`SELECT COUNT(*) AS total FROM \`${otra}\` WHERE \`${columna}\` = ?`, [id]);
    const total = Number(fila?.total ?? 0);
    if (total > 0) porTabla.set(otra, (porTabla.get(otra) ?? 0) + total);
  }

  const detalle = [...porTabla].map(([otra, total]) => ({ tabla: otra, total, texto: nombrar(otra, total) }));
  return {
    total: detalle.reduce((suma, item) => suma + item.total, 0),
    resumen: enumerar(detalle.map((item) => item.texto)),
    detalle,
  };
}

/** El 409 de "tiene historial: inactivelo". `sujeto` es "este cliente", "esta talla"... */
export function historialComoError(historial, { sujeto = "este registro", puedeInactivar = true } = {}) {
  const ayuda = puedeInactivar
    ? "Inactívalo para que deje de aparecer: su historia se conserva."
    : "Su historia no se puede borrar.";
  return ApiError.conflict(`No se puede eliminar ${sujeto}: tiene historial (${historial.resumen}). ${ayuda}`, {
    historial: true,
    total: historial.total,
    detalle: historial.detalle,
  });
}

/** Si el registro tiene historial, corta con el 409; si no, sigue. */
export async function exigirSinHistorial(tabla, id, opciones = {}) {
  const historial = await consultarHistorial(tabla, id, opciones.q);
  if (historial.total > 0) throw historialComoError(historial, opciones);
}
