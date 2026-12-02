-- =====================================================================
-- BGoat - Eliminar sin perder la historia (borrado logico)
-- Clave: 2026-11_eliminado_en
--
-- QUE HACE
--   Agrega `eliminado_en` (DATETIME, vacia) a las tablas que se pueden
--   eliminar desde las pantallas: clientes, lotes, tallas, colores, tipos de
--   prenda, operarias, modulos, incidencias, responsables, usuarios y roles.
--
-- POR QUE (revision del instructor, noviembre de 2026)
--   "Eliminar" tiene que funcionar siempre que el registro no este en uso
--   (un lote en produccion, una jornada abierta...). Pero un cliente con
--   lotes viejos no se puede borrar de la tabla: la base lo impide y los
--   reportes perderian a quien pertenecia esa produccion. Entonces:
--     - sin historial  -> se borra la fila de verdad;
--     - con historial  -> se marca `eliminado_en` y queda inactivo: desaparece
--                         de todas las pantallas y listas, pero los reportes
--                         viejos siguen mostrando su nombre.
--   Inactivar es otra cosa: el registro sigue en su listado y se puede volver
--   a activar. Eliminado no vuelve.
--
-- EN UNA BASE NUEVA NO HACE NADA
--   Va condicionada a que cada tabla exista y no tenga ya la columna (en una
--   base nueva la crea `01_schema`, que ya la trae). Correrla dos veces deja
--   lo mismo. No borra ni cambia ningun dato.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `migraciones` (
  `clave` VARCHAR(80) NOT NULL,
  `aplicada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`clave`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- `clientes`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clientes') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clientes' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `clientes` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `lotes`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lotes') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lotes' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `lotes` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `tallas`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tallas') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tallas' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `tallas` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `colores`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'colores') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'colores' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `colores` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `tipos_prenda`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tipos_prenda') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tipos_prenda' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `tipos_prenda` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `operarios`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'operarios') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'operarios' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `operarios` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `modulos`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'modulos') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'modulos' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `modulos` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `causas_desviacion`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'causas_desviacion') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'causas_desviacion' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `causas_desviacion` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `responsables`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'responsables') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'responsables' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `responsables` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `usuarios`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `usuarios` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

-- `roles`
SET @aplicar = (
  (SELECT COUNT(*) FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roles') > 0
  AND (SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roles' AND COLUMN_NAME = 'eliminado_en') = 0);
SET @sql = IF(@aplicar, 'ALTER TABLE `roles` ADD COLUMN `eliminado_en` DATETIME DEFAULT NULL', 'DO 0');
PREPARE eje FROM @sql; EXECUTE eje; DEALLOCATE PREPARE eje;

INSERT IGNORE INTO `migraciones` (`clave`)
SELECT '2026-11_eliminado_en' FROM DUAL
 WHERE (SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'eliminado_en') > 0;
