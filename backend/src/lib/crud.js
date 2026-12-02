import { Router } from "express";
import { execute, query, queryOne } from "../config/db.js";
import { requierePermiso } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "./http.js";
import { consultarEnlaces, exigirSinEnlaces } from "./enlaces.js";
import { filtrosDeListado } from "./filtros.js";
import { consultarHistorial, historialComoError } from "./historial.js";

const IDENTIFICADOR = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** Cuantas veces se vuelve a pedir un consecutivo que otra peticion se llevo primero. */
const REINTENTOS_CONSECUTIVO = 2;

/** Valida que un nombre de columna venga de la definicion y no del cliente. */
function columnaSegura(nombre) {
  if (!IDENTIFICADOR.test(nombre)) {
    throw new Error(`Nombre de columna inválido en la definición del recurso: ${nombre}`);
  }
  return `\`${nombre}\``;
}

/** Un 1/0 de la base y un true/false del JSON son el mismo valor. */
const comparable = (valor) => String(valor === true ? 1 : valor === false ? 0 : valor);

/** Deja solo los campos declarados y convierte "" en NULL. */
function limpiarCuerpo(cuerpo = {}, campos) {
  const limpio = {};
  campos.forEach((campo) => {
    if (Object.prototype.hasOwnProperty.call(cuerpo, campo)) {
      const valor = cuerpo[campo];
      limpio[campo] = valor === "" ? null : valor;
    }
  });
  return limpio;
}

/**
 * Construye un router REST completo a partir de la definicion de un recurso.
 *
 *   GET    /            listado (?buscar=, ?pagina=, ?porPagina=, filtros)
 *   GET    /:id         detalle
 *   POST   /            crear
 *   PUT    /:id         actualizar
 *   DELETE /:id         eliminar: si nada lo esta usando. Sin historial se borra la
 *                       fila; con historial se marca `eliminado_en` (ver abajo)
 *   GET    /:id/enlaces que lo mantiene en uso y que historial tiene, antes de
 *                       eliminarlo o inactivarlo (ver `lib/enlaces.js`)
 *
 * Inactivar es otra cosa: es el PUT con la columna de `softDelete` en su
 * valor inactivo (el interruptor de estado de la pantalla).
 */
export function crudRouter(definicion) {
  const {
    tabla, pk, permiso, campos, obligatorios = [], buscables = [],
    filtros = [], orden = null, vista = null, alias = null, softDelete = null,
    // Hook opcional: `async (datos, { id }) => datos`. Corre antes de crear
    // o actualizar, con los datos ya limpios; `id` solo llega al actualizar.
    // Sirve para normalizar un valor o validar una regla que cruza varios
    // campos (ninguna de las dos cosas caben en `obligatorios`, que solo
    // mira un campo a la vez).
    antesDeGuardar = null,
    // Campo que asigna el servidor al crear, nunca el cliente:
    // `{ campo, generar }` con `generar: async () => valor`. Tiene que ser
    // UNIQUE: si dos personas piden el siguiente numero en el mismo
    // instante y las dos calculan el mismo, el indice rechaza a la segunda
    // y aqui se le pide otro en vez de fallarle al usuario.
    consecutivo = null,
    // Que mantiene en uso al registro (ver `lib/enlaces.js`). Mientras algo
    // lo mantenga, no se puede eliminar ni dejar inactivo: ni con el boton
    // de eliminar ni cambiando el estado desde el formulario.
    enlaces = null,
    // Valores de la columna de `softDelete` que cuentan como "fuera de
    // servicio". Por defecto, solo el del propio `softDelete`.
    estadosInactivos = null,
    // Como se nombra el registro en los mensajes ("este cliente").
    sujeto = enlaces?.sujeto ?? "este registro",
  } = definicion;

  const router = Router();
  const tablaSegura = columnaSegura(tabla);
  const pkSegura = columnaSegura(pk);
  const prefijo = alias ? `${alias}.` : "";

  // Los recursos con `softDelete` tienen tambien `eliminado_en` (migracion
  // `00m`): un registro eliminado que tenia historial no se borra de la tabla,
  // pero no vuelve a salir en el listado, el detalle ni el formulario.
  const conEliminado = Boolean(softDelete);
  const noEliminado = (prefijoColumna = "") =>
    conEliminado ? `${prefijoColumna}\`eliminado_en\` IS NULL` : "1 = 1";

  const inactivos = (estadosInactivos ?? (softDelete ? [softDelete.valor] : [])).map(comparable);
  const columnaEstado = softDelete ? columnaSegura(softDelete.columna) : null;
  /** El registro (solo su llave y su estado) o null. */
  const buscarParaBorrar = (id) =>
    queryOne(
      `SELECT ${pkSegura}${columnaEstado ? `, ${columnaEstado} AS estado_actual` : ""}
         FROM ${tablaSegura} WHERE ${pkSegura} = ? AND ${noEliminado()}`,
      [id],
    );
  const estaInactivo = (fila) => columnaEstado !== null && inactivos.includes(comparable(fila.estado_actual));

  const origen = vista ? `(${vista}) AS sub` : tablaSegura;
  const origenPrefijo = vista ? "sub." : "";

  // Crear con consecutivo es "calcular el siguiente numero y guardarlo", y
  // dos peticiones a la vez calculan el mismo. Dentro de este proceso se
  // atienden de a una, asi no chocan entre ellas; el indice UNIQUE y el
  // reintento de `insertar` cubren lo que llegue desde otro proceso.
  let turno = Promise.resolve();
  const enFila = (tarea) => {
    const corre = turno.then(tarea);
    turno = corre.catch(() => {});
    return corre;
  };

  /** El INSERT. Con consecutivo, le pone el numero y reintenta si otro se lo llevo primero. */
  const insertar = async (datos) => {
    for (let intento = 0; ; intento++) {
      if (consecutivo) datos[consecutivo.campo] = await consecutivo.generar();

      const columnas = Object.keys(datos);
      try {
        return await execute(
          `INSERT INTO ${tablaSegura} (${columnas.map(columnaSegura).join(", ")})
           VALUES (${columnas.map(() => "?").join(", ")})`,
          columnas.map((columna) => datos[columna]),
        );
      } catch (error) {
        // Un duplicado solo se reintenta si fue el consecutivo el que
        // choco. Las demas llaves unicas (por ejemplo el numero de pedido)
        // no se arreglan generando otro numero: se le avisa al usuario. Se
        // sabe cual fue mirando si el valor que se probo ya esta ocupado.
        if (!consecutivo || error.code !== "ER_DUP_ENTRY" || intento >= REINTENTOS_CONSECUTIVO) {
          throw error;
        }
        const ocupado = await queryOne(
          `SELECT 1 AS ocupado FROM ${tablaSegura} WHERE ${columnaSegura(consecutivo.campo)} = ?`,
          [datos[consecutivo.campo]],
        );
        if (!ocupado) throw error;
      }
    }
  };

  // --- Listado ---------------------------------------------------------
  router.get(
    "/",
    requierePermiso(permiso, "VER"),
    asyncHandler(async (req, res) => {
      const { where, valores } = filtrosDeListado(req.query, {
        buscarEn: buscables.map((campo) => `${origenPrefijo}${columnaSegura(campo)}`),
        iguales: filtros.map((campo) => ({
          parametro: campo,
          columna: `${origenPrefijo}${columnaSegura(campo)}`,
        })),
        fijas: conEliminado ? [noEliminado(origenPrefijo)] : [],
      });
      // `orden` viene de la definicion del recurso, nunca del cliente.
      const orderBy = orden ? `ORDER BY ${orden}` : "";

      const porPagina = Math.min(Number(req.query.porPagina) || 200, 500);
      const pagina = Math.max(Number(req.query.pagina) || 1, 1);
      const offset = (pagina - 1) * porPagina;

      const total = await queryOne(`SELECT COUNT(*) AS total FROM ${origen} ${where}`, valores);
      const filas = await query(
        `SELECT * FROM ${origen} ${where} ${orderBy} LIMIT ${porPagina} OFFSET ${offset}`,
        valores,
      );

      res.json({ datos: filas, total: total?.total ?? 0, pagina, porPagina });
    }),
  );

  // --- Detalle ---------------------------------------------------------
  router.get(
    "/:id",
    requierePermiso(permiso, "VER"),
    asyncHandler(async (req, res) => {
      const fila = await queryOne(
        `SELECT * FROM ${origen} WHERE ${origenPrefijo}${pkSegura} = ? AND ${noEliminado(origenPrefijo)}`,
        [req.params.id],
      );
      if (!fila) throw ApiError.notFound();
      res.json(fila);
    }),
  );

  // --- A que esta enlazado ---------------------------------------------
  // Lo pide la pantalla al abrir "Eliminar", para decir de entrada que
  // lotes (u otros registros) lo mantienen en uso en vez de dejar que el
  // usuario confirme y se encuentre con el error.
  router.get(
    "/:id/enlaces",
    requierePermiso(permiso, "ELIMINAR"),
    asyncHandler(async (req, res) => {
      const existente = await buscarParaBorrar(req.params.id);
      if (!existente) throw ApiError.notFound();

      const [resultado, historial] = await Promise.all([
        consultarEnlaces(enlaces, req.params.id),
        consultarHistorial(tabla, req.params.id),
      ]);
      const yaInactivo = estaInactivo(existente);
      res.json({
        ...resultado,
        historial,
        // Si nada lo usa, se puede eliminar. `borra` dice si se va la fila
        // (sin historial) o si se marca eliminado y su historia se queda.
        puedeEliminar: !resultado.bloqueado,
        borra: !resultado.bloqueado && historial.total === 0,
        yaInactivo,
      });
    }),
  );

  // --- Crear -----------------------------------------------------------
  router.post(
    "/",
    requierePermiso(permiso, "CREAR"),
    asyncHandler(async (req, res) => {
      let datos = limpiarCuerpo(req.body, campos);
      if (antesDeGuardar) datos = await antesDeGuardar(datos, {});

      const faltantes = obligatorios.filter(
        (campo) => datos[campo] === undefined || datos[campo] === null,
      );
      if (faltantes.length > 0) {
        throw ApiError.badRequest(`Faltan campos obligatorios: ${faltantes.join(", ")}`, faltantes);
      }

      if (Object.keys(datos).length === 0) throw ApiError.badRequest("No se enviaron datos");

      const resultado = consecutivo ? await enFila(() => insertar(datos)) : await insertar(datos);

      const creado = await queryOne(
        `SELECT * FROM ${origen} WHERE ${origenPrefijo}${pkSegura} = ?`,
        [resultado.insertId],
      );
      res.status(201).json(creado);
    }),
  );

  // --- Actualizar ------------------------------------------------------
  router.put(
    "/:id",
    requierePermiso(permiso, "EDITAR"),
    asyncHandler(async (req, res) => {
      let datos = limpiarCuerpo(req.body, campos);
      if (antesDeGuardar) datos = await antesDeGuardar(datos, { id: req.params.id });
      const columnas = Object.keys(datos);
      if (columnas.length === 0) throw ApiError.badRequest("No se enviaron datos");

      const existente = await buscarParaBorrar(req.params.id);
      if (!existente) throw ApiError.notFound();

      // Dejar el registro inactivo desde el formulario es lo mismo que
      // eliminarlo: si algo lo mantiene en uso, no pasa.
      if (enlaces && softDelete && datos[softDelete.columna] !== undefined) {
        const pasaAInactivo =
          inactivos.includes(comparable(datos[softDelete.columna])) && !estaInactivo(existente);
        if (pasaAInactivo) {
          await exigirSinEnlaces(enlaces, req.params.id, { accion: "desactivar" });
        }
      }

      await execute(
        `UPDATE ${tablaSegura} SET ${columnas.map((c) => `${columnaSegura(c)} = ?`).join(", ")}
         WHERE ${pkSegura} = ?`,
        [...columnas.map((columna) => datos[columna]), req.params.id],
      );

      const actualizado = await queryOne(
        `SELECT * FROM ${origen} WHERE ${origenPrefijo}${pkSegura} = ?`,
        [req.params.id],
      );
      res.json(actualizado);
    }),
  );

  // --- Eliminar --------------------------------------------------------
  // Se puede eliminar todo lo que NADA este usando ahora (un lote en
  // produccion, un modulo con la jornada abierta, una talla del desglose de
  // un lote activo...): esas son las validaciones (`lib/enlaces.js`). Pasadas:
  //   - sin historial: se borra la fila;
  //   - con historial (lotes viejos, registros de produccion): la fila no se
  //     puede borrar sin romper esos reportes, asi que se marca `eliminado_en`
  //     y se deja inactiva. Desaparece de todas las pantallas; los reportes
  //     viejos siguen mostrando su nombre.
  // Inactivar es otra cosa: el registro sigue en su listado y se reactiva.
  router.delete(
    "/:id",
    requierePermiso(permiso, "ELIMINAR"),
    asyncHandler(async (req, res) => {
      const existente = await buscarParaBorrar(req.params.id);
      if (!existente) throw ApiError.notFound();

      if (enlaces) await exigirSinEnlaces(enlaces, req.params.id, { accion: "eliminar" });

      const historial = await consultarHistorial(tabla, req.params.id);
      if (historial.total > 0 && conEliminado) {
        await execute(
          `UPDATE ${tablaSegura}
              SET ${columnaSegura(softDelete.columna)} = ?, \`eliminado_en\` = NOW()
            WHERE ${pkSegura} = ?`,
          [softDelete.valor, req.params.id],
        );
        return res.json({ eliminado: true, conservaHistorial: true, [pk]: req.params.id });
      }
      // Un recurso sin `softDelete` con historial: la base no deja borrarlo.
      if (historial.total > 0) throw historialComoError(historial, { sujeto, puedeInactivar: false });

      await execute(`DELETE FROM ${tablaSegura} WHERE ${pkSegura} = ?`, [req.params.id]);
      return res.json({ eliminado: true, conservaHistorial: false, [pk]: req.params.id });
    }),
  );

  return router;
}
