import { execute, query, queryOne } from "../config/db.js";
import { ApiError } from "./http.js";

/**
 * El plan de produccion: prioridad, inicio y entrega de cada orden.
 *
 * Reglas acordadas con German (revision de octubre):
 *
 *   - PRIORIDAD: por fecha de recepcion del lote, el dia en que el
 *     cliente se lo entrego a German. El que llego primero es el #1. Si
 *     dos llegaron el mismo dia, desempata el orden en que se registraron.
 *     Solo se numeran las que no han terminado: #1 es la siguiente en
 *     la cola. Se reordena solo cuando entra o cambia un lote.
 *
 *   - INICIO: no se adivina. Las incidencias pueden retrasarlo todo, asi
 *     que el inicio es el dia en que un modulo ABRE JORNADA con la orden
 *     por primera vez. Mientras espera, la orden solo tiene prioridad.
 *
 *   - ENTREGA: desde ese inicio se aplica la formula del documento de
 *     German (minutos del dia x personas / SAM x eficiencia esperada =
 *     prendas del dia, dia por dia, sin domingos ni festivos).
 *
 *   - OPERARIAS: la entrega depende de cuantas operarias hay. Cada dia ya
 *     trabajado cuenta con las que se declararon en su jornada, y los dias
 *     que faltan con las de la ultima jornada. Si en una jornada cambian
 *     las operarias, la entrega se recalcula sola (revision del instructor,
 *     noviembre de 2026: antes quedaba fija con las de la primera jornada y
 *     solo se movia si German ajustaba la eficiencia). El atraso frente a lo
 *     real se sigue midiendo aparte (`dias_atraso` de `vw_avance_orden`).
 *
 *   - EFICIENCIA: si German cambia la eficiencia esperada de una orden que
 *     ya arranco, la entrega se recalcula con la nueva (`ajustarEntrega`).
 *
 *   - EFICIENCIA OBLIGATORIA (noviembre de 2026): sin eficiencia esperada
 *     la formula da cero y no hay entrega. Antes era opcional y en la
 *     practica nadie la llenaba, asi que ninguna orden tenia fecha. Ahora
 *     se pide al crear la orden y no se puede borrar despues
 *     (`validarEficienciaEsperada`). Las ordenes viejas que quedaron sin
 *     ella muestran el aviso con el campo para llenarla en el detalle.
 *
 *   - Sin SAM en el lote tampoco hay entrega: se avisa igual.
 */

/** Limites de la eficiencia esperada (%), los mismos del CHECK de la base. */
export const EFICIENCIA_ESPERADA = { min: 1, max: 100 };

/**
 * La eficiencia esperada como numero valido, o un error para la persona.
 * Es obligatoria: sin ella la formula de German no da fecha de entrega.
 */
export function validarEficienciaEsperada(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === "") {
    throw ApiError.badRequest(
      "La eficiencia esperada es obligatoria: sin ella no se puede calcular la fecha de entrega",
    );
  }
  const eficiencia = Number(String(valor).replace(",", "."));
  if (!(eficiencia >= EFICIENCIA_ESPERADA.min && eficiencia <= EFICIENCIA_ESPERADA.max)) {
    throw ApiError.badRequest(
      `La eficiencia esperada debe estar entre ${EFICIENCIA_ESPERADA.min} y ${EFICIENCIA_ESPERADA.max} %`,
    );
  }
  return eficiencia;
}

const TOPE_DIAS = 3650; // 10 anios: evita un bucle infinito si algo viene en cero.

const sumarDias = (iso, dias) => {
  const fecha = new Date(`${iso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
};

/** 1 = lunes ... 7 = domingo, como `jornada_dia.dia_semana`. */
const diaSemana = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Minutos de planta de un dia: 0 en domingos, festivos y cierres. */
async function cargarCalendario() {
  const [patrones, festivos] = await Promise.all([
    query("SELECT dias_semana, minutos_totales FROM vw_horario_jornada"),
    query("SELECT fecha FROM dias_no_laborales"),
  ]);

  const minutosPorDia = new Map();
  patrones.forEach((patron) => {
    String(patron.dias_semana || "")
      .split(",")
      .filter(Boolean)
      .forEach((dia) => minutosPorDia.set(Number(dia), Number(patron.minutos_totales) || 0));
  });
  const cerrados = new Set(festivos.map((fila) => String(fila.fecha).slice(0, 10)));

  return (iso) => (cerrados.has(iso) ? 0 : (minutosPorDia.get(diaSemana(iso)) ?? 0));
}

/**
 * Cuantas operarias cuentan para cada dia, a partir de las jornadas de la
 * orden (`[{ fecha, cantidad_operarias }]`, en cualquier orden).
 *
 * Un dia con jornada cuenta con las suyas. Un dia sin jornada (por ejemplo
 * uno que todavia no llega) cuenta con las de la jornada anterior mas
 * cercana: es la gente disponible hasta que una jornada diga otra cosa.
 */
export function personasPorDia(jornadas = []) {
  const ordenadas = jornadas
    .map((jornada) => ({
      fecha: String(jornada.fecha).slice(0, 10),
      personas: Number(jornada.cantidad_operarias) || 0,
    }))
    .filter((jornada) => jornada.personas > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  return (iso) => {
    let personas = ordenadas[0]?.personas ?? 0;
    for (const jornada of ordenadas) {
      if (jornada.fecha > iso) break;
      personas = jornada.personas;
    }
    return personas;
  };
}

/**
 * La formula de German: el dia en que quedan hechas `cantidad` prendas
 * arrancando el dia `inicio`. `personas` es un numero fijo o una funcion
 * `(fecha) => operarias de ese dia` (ver `personasPorDia`). Null si con esos
 * datos no termina nunca.
 */
export function fechaDeEntrega({ inicio, cantidad, sam, personas, eficienciaPct, minutosDelDia }) {
  const personasDelDia = typeof personas === "function" ? personas : () => personas;
  const factor = sam > 0 ? eficienciaPct / 100 / sam : 0;
  if (!inicio || factor <= 0 || cantidad <= 0) return null;

  let hechas = 0;
  let fecha = String(inicio).slice(0, 10);
  for (let dias = 0; dias < TOPE_DIAS; dias++) {
    hechas += minutosDelDia(fecha) * personasDelDia(fecha) * factor;
    if (hechas >= cantidad) return fecha;
    fecha = sumarDias(fecha, 1);
  }
  return null;
}

/** Prioridad = posicion por fecha de recepcion del lote, solo las no terminadas. */
async function renumerarPrioridad() {
  await execute(
    `UPDATE ordenes_produccion o
       JOIN (SELECT o2.id_orden_produccion,
                    ROW_NUMBER() OVER (
                      ORDER BY l.fecha_recepcion, l.fecha_creacion, l.id_lote, o2.id_orden_produccion
                    ) AS posicion
               FROM ordenes_produccion o2
               JOIN lotes l ON l.id_lote = o2.id_lote
              WHERE o2.estado <> 'FINALIZADO') r
         ON r.id_orden_produccion = o.id_orden_produccion
        SET o.prioridad = r.posicion`,
  );
}

/**
 * El inicio es el primer dia que un modulo abrio jornada con la orden.
 * Sale de `jornada_modulo`, asi da igual por donde le llego la orden a
 * la jornada (al abrirla, al corregirla o al crear la orden despues).
 */
async function marcarInicios() {
  await execute(
    `UPDATE ordenes_produccion o
       JOIN (SELECT id_orden_produccion, MIN(fecha) AS primera
               FROM jornada_modulo
              WHERE id_orden_produccion IS NOT NULL
              GROUP BY id_orden_produccion) j
         ON j.id_orden_produccion = o.id_orden_produccion
        SET o.fecha_inicio_real = LEAST(COALESCE(o.fecha_inicio_real, j.primera), j.primera),
            o.fecha_inicio_programada = LEAST(COALESCE(o.fecha_inicio_real, j.primera), j.primera)`,
  );
}

/** Las operarias declaradas en cada jornada de la orden, de la primera a la ultima. */
function jornadasDeOrden(idOrden) {
  return query(
    `SELECT fecha, cantidad_operarias FROM jornada_modulo
      WHERE id_orden_produccion = ? ORDER BY fecha ASC, id_jornada_modulo ASC`,
    [idOrden],
  );
}

/** Las operarias de la ultima jornada: con ellas se proyectan los dias que faltan. */
const personasActuales = (jornadas) => Number(jornadas.at(-1)?.cantidad_operarias) || 0;

async function guardarEntrega(orden, fin, personas) {
  await execute(
    `UPDATE ordenes_produccion
        SET fecha_fin_programada = ?, personas_entrega = ?
      WHERE id_orden_produccion = ?`,
    [fin, personas, orden.id_orden_produccion],
  );
  await execute("UPDATE lotes SET fecha_entrega_programada = ? WHERE id_lote = ?", [fin, orden.id_lote]);
}

/**
 * Calcula la entrega de las ordenes que ya arrancaron y no han terminado,
 * con las operarias de cada jornada. Solo escribe si la fecha o las
 * operarias cambiaron, asi correrlo en cada escritura no toca nada de mas.
 * Las finalizadas no se recalculan: su entrega ya es historia.
 */
async function calcularEntregas() {
  const ordenes = await query(
    `SELECT o.id_orden_produccion, o.id_lote, o.fecha_inicio_real, o.cantidad_programada,
            o.eficiencia_esperada, o.fecha_fin_programada, o.personas_entrega, l.sam_pactado
       FROM ordenes_produccion o
       JOIN lotes l ON l.id_lote = o.id_lote
      WHERE o.fecha_inicio_real IS NOT NULL AND o.estado <> 'FINALIZADO'`,
  );
  if (ordenes.length === 0) return;

  const minutosDelDia = await cargarCalendario();
  for (const orden of ordenes) {
    const jornadas = await jornadasDeOrden(orden.id_orden_produccion);
    const fin = fechaDeEntrega({
      inicio: orden.fecha_inicio_real,
      cantidad: Number(orden.cantidad_programada) || 0,
      sam: Number(orden.sam_pactado) || 0,
      personas: personasPorDia(jornadas),
      eficienciaPct: Number(orden.eficiencia_esperada) || 0,
      minutosDelDia,
    });
    const personas = personasActuales(jornadas);
    const sinCambios =
      String(orden.fecha_fin_programada ?? "").slice(0, 10) === String(fin ?? "") &&
      Number(orden.personas_entrega) === personas;
    if (fin && !sinCambios) await guardarEntrega(orden, fin, personas);
  }
}

/** Prioridad, inicios y entregas. Idempotente. */
export async function actualizarPlan() {
  await renumerarPrioridad();
  await marcarInicios();
  await calcularEntregas();
}

/**
 * German cambia la eficiencia esperada de una orden que ya arranco: la
 * entrega se recalcula con la nueva, con las operarias de cada jornada.
 */
export async function ajustarEntrega(idOrden, eficienciaEsperada) {
  const orden = await queryOne(
    `SELECT o.id_orden_produccion, o.id_lote, o.fecha_inicio_real, o.cantidad_programada, l.sam_pactado
       FROM ordenes_produccion o
       JOIN lotes l ON l.id_lote = o.id_lote
      WHERE o.id_orden_produccion = ?`,
    [idOrden],
  );
  if (!orden) throw ApiError.notFound("La orden no existe");
  if (!orden.fecha_inicio_real) {
    throw ApiError.badRequest("La orden todavía no ha iniciado jornada: no tiene entrega que ajustar");
  }

  const eficiencia = validarEficienciaEsperada(eficienciaEsperada);

  const jornadas = await jornadasDeOrden(idOrden);
  const fin = fechaDeEntrega({
    inicio: orden.fecha_inicio_real,
    cantidad: Number(orden.cantidad_programada) || 0,
    sam: Number(orden.sam_pactado) || 0,
    personas: personasPorDia(jornadas),
    eficienciaPct: eficiencia,
    minutosDelDia: await cargarCalendario(),
  });
  if (!fin) throw ApiError.badRequest("Con esos datos no se puede calcular la entrega (revise el SAM del lote)");

  await execute("UPDATE ordenes_produccion SET eficiencia_esperada = ? WHERE id_orden_produccion = ?", [
    eficiencia,
    idOrden,
  ]);
  await guardarEntrega(orden, fin, personasActuales(jornadas));
}

/** Sin fallar: el plan se actualiza despues de algo que ya se guardo. */
export async function actualizarPlanSinFallar() {
  try {
    await actualizarPlan();
  } catch (error) {
    console.error("[BGoat] No se pudo actualizar el plan de producción:", error.message);
  }
}

/**
 * Middleware: despues de cualquier escritura que salio bien (lotes,
 * ordenes, jornada, captura), actualiza el plan ANTES de responder, para
 * que la pantalla -que recarga apenas recibe la respuesta- ya vea la
 * prioridad y la entrega nuevas. Se engancha a `res.send` (que tambien
 * usa `res.json`) para no tener que llamarlo en cada ruta.
 */
export function actualizarPlanAlEscribir(req, res, next) {
  if (req.method === "GET") return next();

  const enviar = res.send.bind(res);
  let hecho = false;
  res.send = (cuerpo) => {
    if (hecho || res.statusCode >= 400) return enviar(cuerpo);
    hecho = true;
    actualizarPlanSinFallar().finally(() => enviar(cuerpo));
    return res;
  };
  return next();
}
