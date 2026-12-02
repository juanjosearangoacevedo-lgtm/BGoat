import { Router } from "express";
import { execute, query, queryOne } from "../config/db.js";
import { consultarEnlaces, enlacesDe, exigirSinEnlaces } from "../lib/enlaces.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { filtrosDeListado } from "../lib/filtros.js";
import { ajustarEntrega, validarEficienciaEsperada } from "../lib/plan.js";
import { estimarPrioridad } from "../lib/prioridad.js";
import { requierePermiso } from "../middleware/auth.js";

export const ordenesRouter = Router();

/**
 * Orden de produccion: el compromiso sobre un lote.
 *
 * NO NOMBRA MODULO. Nace libre y espera en el tablero a que un modulo la
 * tome, y eso pasa en un solo sitio: al abrir la jornada. `id_modulo` y
 * `codigo_modulo` siguen apareciendo en el listado porque `vw_avance_orden`
 * los deduce de quien la tomo, pero no se pueden escribir desde aqui.
 *
 * Ya no lleva ficha tecnica ni pedido. La ficha vive dentro del lote
 * (con su SAM, su imagen y su valor de maquila) y el pedido dejo de
 * existir; la orden ya no aporta nada al calculo de la hora, solo
 * programa fechas, prioridad y estado sobre un lote que ya trae todo lo
 * que hace falta para medir productividad y facturacion.
 *
 * Tampoco lleva detalle por prenda: la produccion se mide por lote, no
 * por talla y color, que es como se mide en planta.
 *
 * `cantidad_programada` y `valor_maquila_unidad` NO vienen en `CAMPOS`:
 * un lote corre en una sola orden, asi que las dos ya estan en el lote
 * (`cantidad_programada`, `valor_maquila_unidad`) y pedirlas otra vez
 * aqui solo abria la puerta a que las cifras se desincronizaran. Las dos
 * se copian del lote al crear la orden, no se digitan.
 *
 * `numero_orden` tampoco viene en `CAMPOS`: no tiene sentido pedirle a
 * quien esta creando la orden que invente un consecutivo sin duplicarse
 * con el resto de la planta. Lo genera `generarNumeroOrden()` al crear.
 *
 * `prioridad` tampoco: es la posicion en la cola por fecha de recepcion
 * del lote (el que llego primero es el #1). `siguientePrioridad()` solo
 * le pone un numero provisional al crear; enseguida el plan
 * (`lib/plan.js`) renumera todas las que no han terminado.
 *
 * `eficiencia_esperada` si viene en `CAMPOS` y se puede ajustar: es un
 * supuesto de planeacion (que tan bien le va a ir al modulo que la tome),
 * no la eficiencia real -esa se mide sola en los indicadores-. Es
 * OBLIGATORIA: con ella el plan calcula la fecha de entrega, y cuando era
 * opcional ninguna orden la tenia (`validarEficienciaEsperada`).
 *
 * `estado` tampoco viene en `CAMPOS`: ya no se escoge nada a mano, ni
 * siquiera Pendiente/En proceso. Pendiente es donde nace, En proceso lo
 * pone este mismo archivo... no, lo pone `jornada.routes.js` cuando un
 * modulo toma la orden, y Finalizado lo pone `captura.routes.js` al
 * completarse la cantidad programada.
 *
 * `fecha_inicio_programada` y `fecha_fin_programada` tampoco vienen en
 * `CAMPOS`: las pone el plan de produccion (`lib/plan.js`). El inicio es
 * el dia en que un modulo abre jornada con la orden, y el fin sale de la
 * formula de German desde ese dia; queda fijo como entrega del lote.
 */
const CAMPOS = ["id_lote", "eficiencia_esperada", "observaciones"];

/**
 * El siguiente consecutivo del año: OP-2026-0001, OP-2026-0002...
 *
 * Busca el ultimo de este año por orden alfabetico (equivale al numerico
 * porque el sufijo siempre tiene el mismo ancho) y le suma uno. Arranca en
 * 1 el primer dia del año, porque el LIKE no encuentra nada del año nuevo.
 */
async function generarNumeroOrden() {
  const anio = new Date().getFullYear();
  const prefijo = `OP-${anio}-`;
  const ultima = await queryOne(
    `SELECT numero_orden FROM ordenes_produccion
      WHERE numero_orden LIKE ?
      ORDER BY numero_orden DESC LIMIT 1`,
    [`${prefijo}%`],
  );
  const siguiente = ultima ? Number(ultima.numero_orden.slice(prefijo.length)) + 1 : 1;
  return `${prefijo}${String(siguiente).padStart(4, "0")}`;
}

/** La siguiente posicion de la cola global: el consecutivo mas alto mas uno. */
async function siguientePrioridad() {
  const ultima = await queryOne("SELECT COALESCE(MAX(prioridad), 0) AS maxima FROM ordenes_produccion");
  return Number(ultima.maxima) + 1;
}

/**
 * Un lote corre en UNA sola orden. Si ya tiene una (pendiente, en proceso o
 * finalizada), no se le puede asignar otra: dos ordenes sobre el mismo lote
 * duplicaban la cantidad a producir, la prioridad y la fecha de entrega.
 * Tampoco se programa un lote inactivo o ya terminado.
 *
 * `exceptoOrden` es la orden que se esta editando: su propio lote no cuenta.
 * Devuelve la cantidad del lote, que es la que se copia a la orden.
 */
const ESTADO_LEGIBLE = { PENDIENTE: "pendiente", EN_PROCESO: "en proceso", FINALIZADO: "finalizada" };

async function exigirLoteAsignable(idLote, { exceptoOrden = null } = {}) {
  const lote = await queryOne(
    "SELECT codigo_lote, cantidad_programada, activo, estado FROM lotes WHERE id_lote = ?",
    [idLote],
  );
  if (!lote) throw ApiError.badRequest("El lote seleccionado no existe");
  if (!Number(lote.activo)) {
    throw ApiError.badRequest(`El lote ${lote.codigo_lote} está inactivo: actívelo antes de programarlo`);
  }

  const existente = await queryOne(
    `SELECT numero_orden, estado FROM ordenes_produccion
      WHERE id_lote = ? AND (? IS NULL OR id_orden_produccion <> ?)
      ORDER BY FIELD(estado, 'EN_PROCESO', 'PENDIENTE', 'FINALIZADO') LIMIT 1`,
    [idLote, exceptoOrden, exceptoOrden],
  );
  if (existente) {
    throw ApiError.conflict(
      `El lote ${lote.codigo_lote} ya tiene la orden ${existente.numero_orden} ` +
        `${ESTADO_LEGIBLE[existente.estado] ?? existente.estado.toLowerCase()}: un lote se produce en una sola orden`,
      { numero_orden: existente.numero_orden, estado: existente.estado },
    );
  }
  if (lote.estado === "FINALIZADO") {
    throw ApiError.badRequest(`El lote ${lote.codigo_lote} ya está finalizado`);
  }
  return lote;
}

const limpiar = (cuerpo = {}) => {
  const datos = {};
  CAMPOS.forEach((campo) => {
    if (Object.prototype.hasOwnProperty.call(cuerpo, campo)) {
      datos[campo] = cuerpo[campo] === "" ? null : cuerpo[campo];
    }
  });
  return datos;
};

// --- Listado (vista con el avance real) --------------------------------
ordenesRouter.get(
  "/",
  requierePermiso("Ordenes", "VER"),
  asyncHandler(async (req, res) => {
    // `id_modulo` filtra por el modulo que la TOMO, que es lo que la
    // vista calcula; `asignacion` separa las libres de las tomadas.
    const { where, valores } = filtrosDeListado(req.query, {
      buscarEn: [
        "numero_orden", "codigo_lote", "nombre_cliente",
        "codigo_referencia", "codigo_modulo",
      ],
      iguales: ["estado", "id_modulo", "id_cliente", "id_lote", "prioridad", "asignacion"],
    });
    const datos = await query(
      `SELECT * FROM vw_avance_orden ${where} ORDER BY fecha_emision DESC`,
      valores,
    );
    res.json({ datos, total: datos.length });
  }),
);

// --- Prioridad que le tocaria a una orden nueva ------------------------
//   GET /ordenes-produccion/prioridad-estimada?id_lote=N
// La pide el formulario de "Nueva orden" apenas se elige el lote, para decir
// de entrada en que puesto de la cola quedara y a cuales empuja atras. Va
// ANTES de `/:id`, que de lo contrario la tomaria por un id.
ordenesRouter.get(
  "/prioridad-estimada",
  requierePermiso("Ordenes", "VER"),
  asyncHandler(async (req, res) => {
    const idLote = Number(req.query.id_lote);
    if (!Number.isInteger(idLote) || idLote <= 0) throw ApiError.badRequest("Falta el lote");

    const lote = await queryOne(
      "SELECT id_lote, codigo_lote, fecha_recepcion, fecha_creacion FROM lotes WHERE id_lote = ?",
      [idLote],
    );
    if (!lote) throw ApiError.notFound("El lote no existe");

    const pendientes = await query(
      `SELECT o.id_orden_produccion, o.numero_orden, o.prioridad,
              l.id_lote, l.codigo_lote, l.fecha_recepcion, l.fecha_creacion
         FROM ordenes_produccion o
         JOIN lotes l ON l.id_lote = o.id_lote
        WHERE o.estado <> 'FINALIZADO'`,
    );

    res.json({ lote: lote.codigo_lote, ...estimarPrioridad(pendientes, lote) });
  }),
);

// --- Detalle completo --------------------------------------------------
ordenesRouter.get(
  "/:id",
  requierePermiso("Ordenes", "VER"),
  asyncHandler(async (req, res) => {
    const orden = await queryOne("SELECT * FROM vw_avance_orden WHERE id_orden_produccion = ?", [
      req.params.id,
    ]);
    if (!orden) throw ApiError.notFound();

    const [registros, jornadas] = await Promise.all([
      query(
        `SELECT * FROM vw_registro_horario
         WHERE id_orden_produccion = ?
         ORDER BY fecha DESC, hora_jornada DESC
         LIMIT 60`,
        [req.params.id],
      ),
      // Los dias que la digitadora trabajo esta orden, con su nomina.
      query(
        `SELECT jm.id_jornada_modulo, jm.fecha, jm.cantidad_operarias, jm.estado,
                COUNT(jo.id_jornada_operaria) AS operarias_identificadas
         FROM jornada_modulo jm
         LEFT JOIN jornada_operaria jo ON jo.id_jornada_modulo = jm.id_jornada_modulo
                                      AND jo.id_operario IS NOT NULL
         WHERE jm.id_orden_produccion = ?
         GROUP BY jm.id_jornada_modulo, jm.fecha, jm.cantidad_operarias, jm.estado
         ORDER BY jm.fecha DESC`,
        [req.params.id],
      ),
    ]);

    res.json({ ...orden, registros, jornadas });
  }),
);

// --- Crear -------------------------------------------------------------
ordenesRouter.post(
  "/",
  requierePermiso("Ordenes", "CREAR"),
  asyncHandler(async (req, res) => {
    const datos = limpiar(req.body);

    const faltantes = ["id_lote"].filter((campo) => !datos[campo]);
    if (faltantes.length > 0) {
      throw ApiError.badRequest(`Faltan campos obligatorios: ${faltantes.join(", ")}`);
    }
    datos.eficiencia_esperada = validarEficienciaEsperada(datos.eficiencia_esperada);

    // La cantidad de la orden es la del lote: un lote corre en una sola
    // orden, asi que no se le pide al usuario, se copia.
    const lote = await exigirLoteAsignable(datos.id_lote);
    // Sin desglose por talla y color no hay cantidad que copiar -y
    // `ordenes_produccion` exige cantidad_programada > 0-: mejor este
    // mensaje que el error crudo del CHECK de la base.
    if (!(Number(lote.cantidad_programada) > 0)) {
      throw ApiError.badRequest(
        "Ese lote todavía no tiene desglose por talla y color: agréguelo antes de crear la orden",
      );
    }
    datos.cantidad_programada = lote.cantidad_programada;

    // `creado_por` sale de la sesion, no del formulario.
    datos.creado_por = req.usuario.id_usuario;
    datos.prioridad = await siguientePrioridad();

    // Reintenta si dos personas crearon una orden en el mismo instante y
    // ambas calcularon el mismo consecutivo: el UNIQUE INDEX rechaza la
    // segunda, y aqui se le genera uno nuevo en vez de fallarle al usuario.
    let resultado;
    for (let intento = 0; ; intento++) {
      datos.numero_orden = await generarNumeroOrden();
      const columnas = Object.keys(datos);
      try {
        resultado = await execute(
          `INSERT INTO ordenes_produccion (${columnas.join(", ")})
           VALUES (${columnas.map(() => "?").join(", ")})`,
          columnas.map((columna) => datos[columna]),
        );
        break;
      } catch (error) {
        if (error.code === "ER_DUP_ENTRY" && intento < 2) continue;
        throw error;
      }
    }

    // Si hay UNA sola jornada abierta corriendo ese lote sin orden, la
    // orden recien creada es la que le faltaba para poder facturar y se
    // la queda. Con dos o mas no se adivina: la orden se queda libre y la
    // toma quien corresponda al abrir la jornada.
    const huerfanas = await query(
      `SELECT id_jornada_modulo FROM jornada_modulo
        WHERE id_lote = ? AND id_orden_produccion IS NULL AND estado = 'ABIERTA'`,
      [datos.id_lote],
    );

    if (huerfanas.length === 1) {
      await execute("UPDATE jornada_modulo SET id_orden_produccion = ? WHERE id_jornada_modulo = ?", [
        resultado.insertId,
        huerfanas[0].id_jornada_modulo,
      ]);
    }

    res.status(201).json(
      await queryOne("SELECT * FROM vw_avance_orden WHERE id_orden_produccion = ?", [
        resultado.insertId,
      ]),
    );
  }),
);

// --- Actualizar --------------------------------------------------------
ordenesRouter.put(
  "/:id",
  requierePermiso("Ordenes", "EDITAR"),
  asyncHandler(async (req, res) => {
    const existente = await queryOne(
      `SELECT id_orden_produccion, id_lote, estado, eficiencia_esperada,
              fecha_inicio_real, fecha_fin_programada
         FROM ordenes_produccion WHERE id_orden_produccion = ?`,
      [req.params.id],
    );
    if (!existente) throw ApiError.notFound();

    const datos = limpiar(req.body);

    // Si viene, la eficiencia tiene que ser valida: no se puede vaciar,
    // porque sin ella la orden se queda sin fecha de entrega.
    if (Object.prototype.hasOwnProperty.call(datos, "eficiencia_esperada")) {
      datos.eficiencia_esperada = validarEficienciaEsperada(datos.eficiencia_esperada);
    }

    // Cambiar la eficiencia de una orden que ya arranco y ya tiene entrega
    // recalcula la entrega con la nueva eficiencia (`lib/plan.js`).
    const eficienciaNueva = datos.eficiencia_esperada;
    if (
      eficienciaNueva !== undefined &&
      eficienciaNueva !== null &&
      existente.fecha_inicio_real &&
      existente.fecha_fin_programada &&
      Number(eficienciaNueva) !== Number(existente.eficiencia_esperada)
    ) {
      await ajustarEntrega(req.params.id, eficienciaNueva);
      delete datos.eficiencia_esperada;
    }

    // Si la orden cambia de lote, la cantidad se resincroniza con el
    // nuevo lote: sigue sin ser un dato que se digite.
    if (datos.id_lote) {
      const cambiaDeLote = Number(datos.id_lote) !== Number(existente.id_lote);
      // Una orden que ya arranco no cambia de lote: su produccion y sus
      // jornadas son de ese lote.
      if (cambiaDeLote && existente.estado !== "PENDIENTE") {
        throw ApiError.badRequest("La orden ya inició producción: no se puede cambiar de lote");
      }
      const lote = cambiaDeLote
        ? await exigirLoteAsignable(datos.id_lote, { exceptoOrden: existente.id_orden_produccion })
        : await queryOne("SELECT cantidad_programada FROM lotes WHERE id_lote = ?", [datos.id_lote]);
      if (!(Number(lote.cantidad_programada) > 0)) {
        throw ApiError.badRequest(
          "Ese lote todavía no tiene desglose por talla y color: agréguelo antes de asignarlo a la orden",
        );
      }
      datos.cantidad_programada = lote.cantidad_programada;
    }

    const columnas = Object.keys(datos);

    if (columnas.length > 0) {
      await execute(
        `UPDATE ordenes_produccion SET ${columnas.map((c) => `${c} = ?`).join(", ")}
         WHERE id_orden_produccion = ?`,
        [...columnas.map((columna) => datos[columna]), req.params.id],
      );
    }


    res.json(
      await queryOne("SELECT * FROM vw_avance_orden WHERE id_orden_produccion = ?", [req.params.id]),
    );
  }),
);

// --- Eliminar ----------------------------------------------------------
// Antes de eliminar: dice si se puede y por que no. La orden no tiene estado
// "inactiva": o nadie la ha tocado y se borra de verdad, o tiene historia y
// no se borra.
ordenesRouter.get(
  "/:id/enlaces",
  requierePermiso("Ordenes", "ELIMINAR"),
  asyncHandler(async (req, res) => {
    const existente = await queryOne(
      "SELECT id_orden_produccion FROM ordenes_produccion WHERE id_orden_produccion = ?",
      [req.params.id],
    );
    if (!existente) throw ApiError.notFound();

    res.json({
      ...(await consultarEnlaces(enlacesDe.ordenes, req.params.id)),
      borra: true,
      yaInactivo: false,
    });
  }),
);

ordenesRouter.delete(
  "/:id",
  requierePermiso("Ordenes", "ELIMINAR"),
  asyncHandler(async (req, res) => {
    const existente = await queryOne(
      "SELECT id_orden_produccion FROM ordenes_produccion WHERE id_orden_produccion = ?",
      [req.params.id],
    );
    if (!existente) throw ApiError.notFound();

    // Regla del alcance: no se elimina una orden con produccion registrada
    // ni con jornadas. Esa historia no se puede borrar, y la orden tampoco se
    // puede marcar Finalizada a mano para "cerrarla": Finalizado es automatico.
    await exigirSinEnlaces(enlacesDe.ordenes, req.params.id);

    await execute("DELETE FROM ordenes_produccion WHERE id_orden_produccion = ?", [req.params.id]);
    res.json({ eliminado: true, id_orden_produccion: Number(req.params.id) });
  }),
);

// --- Curva de arranque de la orden -------------------------------------
ordenesRouter.get(
  "/:id/curva",
  requierePermiso("Ordenes", "VER"),
  asyncHandler(async (req, res) => {
    res.json({
      datos: await query(
        `SELECT hora_desde_inicio, fecha, hora_jornada, unidades_producidas, eficiencia, codigo_causa
         FROM vw_curva_arranque WHERE id_orden_produccion = ? ORDER BY hora_desde_inicio`,
        [req.params.id],
      ),
    });
  }),
);
