import { Router } from "express";
import { execute, query, queryOne, transaction } from "../config/db.js";
import { consultarEnlaces, enlacesDe, exigirSinEnlaces } from "../lib/enlaces.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { invalidarCachePermisos, requierePermiso } from "../middleware/auth.js";
import { describirPermiso } from "../lib/permisos.js";
import { consultarHistorial } from "../lib/historial.js";

export const rolesRouter = Router();

const SELECT_ROL = `
  SELECT r.*,
         (SELECT COUNT(*) FROM rol_permiso rp WHERE rp.id_rol = r.id_rol) AS total_permisos,
         (SELECT COUNT(*) FROM usuarios u WHERE u.id_rol = r.id_rol AND u.estado = 'ACTIVO') AS usuarios_activos
  FROM roles r
`;

rolesRouter.get(
  "/",
  requierePermiso("Roles", "VER"),
  asyncHandler(async (req, res) => {
    const termino = String(req.query.buscar || "").trim();
    // Un rol eliminado con historial no vuelve a salir (migracion `00m`).
    const where = termino
      ? "WHERE r.eliminado_en IS NULL AND (r.nombre LIKE ? OR r.descripcion LIKE ?)"
      : "WHERE r.eliminado_en IS NULL";
    const valores = termino ? [`%${termino}%`, `%${termino}%`] : [];

    const datos = await query(`${SELECT_ROL} ${where} ORDER BY r.nombre`, valores);
    res.json({ datos, total: datos.length });
  }),
);

rolesRouter.get(
  "/:id",
  requierePermiso("Roles", "VER"),
  asyncHandler(async (req, res) => {
    const rol = await queryOne(`${SELECT_ROL} WHERE r.id_rol = ? AND r.eliminado_en IS NULL`, [req.params.id]);
    if (!rol) throw ApiError.notFound();
    res.json(rol);
  }),
);

rolesRouter.post(
  "/",
  requierePermiso("Roles", "CREAR"),
  asyncHandler(async (req, res) => {
    const { nombre, descripcion = null, estado = "ACTIVO" } = req.body || {};
    if (!nombre) throw ApiError.badRequest("El nombre del rol es obligatorio");

    const resultado = await execute(
      "INSERT INTO roles (nombre, descripcion, estado) VALUES (?, ?, ?)",
      [nombre, descripcion, estado],
    );
    res.status(201).json(await queryOne(`${SELECT_ROL} WHERE r.id_rol = ?`, [resultado.insertId]));
  }),
);

rolesRouter.put(
  "/:id",
  requierePermiso("Roles", "EDITAR"),
  asyncHandler(async (req, res) => {
    const rol = await queryOne("SELECT * FROM roles WHERE id_rol = ? AND eliminado_en IS NULL", [req.params.id]);
    if (!rol) throw ApiError.notFound();

    // Regla del alcance: no se inactiva un rol asignado a usuarios activos.
    // El error dice a cuales.
    if (req.body?.estado === "INACTIVO" && rol.estado !== "INACTIVO") {
      await exigirSinEnlaces(enlacesDe.roles, req.params.id, { accion: "desactivar" });
    }

    await execute("UPDATE roles SET nombre = ?, descripcion = ?, estado = ? WHERE id_rol = ?", [
      req.body?.nombre ?? rol.nombre,
      req.body?.descripcion ?? rol.descripcion,
      req.body?.estado ?? rol.estado,
      req.params.id,
    ]);

    res.json(await queryOne(`${SELECT_ROL} WHERE r.id_rol = ?`, [req.params.id]));
  }),
);

// Antes de eliminar: que usuarios activos lo tienen (no deja ni eliminar ni
// inactivar) y si tiene historial (algun usuario, aunque inactivo, lo tiene:
// no se borra, se ofrece inactivarlo).
rolesRouter.get(
  "/:id/enlaces",
  requierePermiso("Roles", "ELIMINAR"),
  asyncHandler(async (req, res) => {
    const rol = await queryOne("SELECT id_rol, estado FROM roles WHERE id_rol = ? AND eliminado_en IS NULL", [req.params.id]);
    if (!rol) throw ApiError.notFound();

    const [resultado, historial] = await Promise.all([
      consultarEnlaces(enlacesDe.roles, req.params.id),
      consultarHistorial("roles", req.params.id),
    ]);
    const yaInactivo = rol.estado === "INACTIVO";
    res.json({
      ...resultado,
      historial,
      puedeEliminar: !resultado.bloqueado,
      borra: !resultado.bloqueado && historial.total === 0,
      yaInactivo,
    });
  }),
);

rolesRouter.delete(
  "/:id",
  requierePermiso("Roles", "ELIMINAR"),
  asyncHandler(async (req, res) => {
    const rol = await queryOne("SELECT id_rol, estado FROM roles WHERE id_rol = ? AND eliminado_en IS NULL", [req.params.id]);
    if (!rol) throw ApiError.notFound();

    // Con usuarios activos no se elimina; el error dice a cuales.
    await exigirSinEnlaces(enlacesDe.roles, req.params.id, { accion: "eliminar" });

    // Si algun usuario (inactivo) lo tiene, la fila no se puede borrar: se
    // marca eliminado e inactivo. Un rol que nadie uso se borra de verdad.
    const historial = await consultarHistorial("roles", req.params.id);
    if (historial.total > 0) {
      await execute("UPDATE roles SET estado = 'INACTIVO', eliminado_en = NOW() WHERE id_rol = ?", [
        req.params.id,
      ]);
      invalidarCachePermisos(req.params.id);
      return res.json({ eliminado: true, conservaHistorial: true, id_rol: Number(req.params.id) });
    }

    await execute("DELETE FROM roles WHERE id_rol = ?", [req.params.id]);
    invalidarCachePermisos(req.params.id);
    return res.json({ eliminado: true, id_rol: Number(req.params.id) });
  }),
);

// ---------------------------------------------------------------------
// GET /roles/:id/permisos  -> ids de `rol_permiso`
// ---------------------------------------------------------------------
rolesRouter.get(
  "/:id/permisos",
  requierePermiso("Permisos", "VER"),
  asyncHandler(async (req, res) => {
    const datos = await query(
      `SELECT p.id_permiso, p.modulo, p.accion
       FROM rol_permiso rp
       JOIN permisos p ON p.id_permiso = rp.id_permiso
       WHERE rp.id_rol = ?`,
      [req.params.id],
    );
    res.json({ id_rol: Number(req.params.id), permisos: datos.map(describirPermiso) });
  }),
);

// ---------------------------------------------------------------------
// PUT /roles/:id/permisos  -> reemplaza la matriz completa del rol
//   Acepta ids o pares { modulo, accion } (la clave natural de la tabla).
// ---------------------------------------------------------------------
rolesRouter.put(
  "/:id/permisos",
  requierePermiso("Permisos", "EDITAR"),
  asyncHandler(async (req, res) => {
    const rol = await queryOne("SELECT id_rol FROM roles WHERE id_rol = ?", [req.params.id]);
    if (!rol) throw ApiError.notFound("El rol no existe");

    const entrada = Array.isArray(req.body?.permisos) ? req.body.permisos : [];

    const ids = [];
    for (const item of entrada) {
      if (typeof item === "number") {
        ids.push(item);
        continue;
      }
      if (item?.id_permiso) {
        ids.push(Number(item.id_permiso));
        continue;
      }
      if (item?.modulo && item?.accion) {
        const permiso = await queryOne(
          "SELECT id_permiso FROM permisos WHERE modulo = ? AND accion = ?",
          [item.modulo, item.accion],
        );
        if (permiso) ids.push(permiso.id_permiso);
      }
    }

    const unicos = [...new Set(ids)];

    await transaction(async (conexion) => {
      await conexion.execute("DELETE FROM rol_permiso WHERE id_rol = ?", [req.params.id]);
      for (const idPermiso of unicos) {
        await conexion.execute(
          "INSERT IGNORE INTO rol_permiso (id_rol, id_permiso) VALUES (?, ?)",
          [req.params.id, idPermiso],
        );
      }
    });

    invalidarCachePermisos(req.params.id);
    res.json({ id_rol: Number(req.params.id), total_permisos: unicos.length });
  }),
);
