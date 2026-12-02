-- =====================================================================
-- BGoat - Sistema de Gestion de Produccion Textil
-- Confecciones God's Eyes SAS
--
-- Script de creacion de la base de datos (DDL)
-- Motor: MySQL 8.0 / InnoDB / utf8mb4
--
-- Contenido: 24 tablas, 8 vistas
-- Schema  : `bgoat`
--
-- EL FLUJO QUE MODELA ESTE ESQUEMA
--
--   La digitadora entra, abre la jornada de un modulo y dice cuatro
--   cosas: que modulo, cuantas operarias, cual cliente y cual lote.
--   Eso es `jornada_modulo` + `jornada_operaria`. De ahi en adelante,
--   cada hora registra cuanto se produjo y --si algo paso-- que paso.
--
--     jornada_modulo (modulo + fecha + lote + digitadora)
--            |
--            +--> jornada_operaria   (N filas; id_operario NULL = anonima)
--            |
--            +--> registros_horarios (una fila por franja de la jornada)
--                        |
--                        +--> registro_minutos_perdidos (la incidencia)
--
-- `registros_horarios` sigue siendo el corazon: una fila por
-- (modulo, fecha, franja de jornada). Es la digitalizacion exacta del
-- tablero fisico de planta, que es la fuente de todo el sistema.
--
--   minutos_disp  = personas_presentes * minutos_franja
--   meta_hora     = minutos_disp / sam_pactado
--   eficiencia    = unidades_producidas / meta_hora
--   sam_observado = minutos_disp / unidades_producidas
--   fact_meta     = meta_hora * precio_aplicado
--   fact_real     = unidades_producidas * precio_aplicado
--
-- `minutos_franja` no siempre es 60: la planta trabaja 520 minutos de
-- martes a viernes (8 franjas de 60 y una de 40) y 440 el sabado (7 de
-- 60 y una de 20). El horario vive en `jornadas` / `jornada_franjas`,
-- no en el codigo, y se copia a cada registro para que el historico no
-- cambie si manana se reconfigura.
--
-- DONDE VIVE CADA CONSTANTE DEL CALCULO
--
--   `sam_pactado`          -> `lotes`. Viene en la ficha tecnica que el
--                             cliente manda con el lote. Cada lote trae
--                             la suya, por eso no hay catalogo de fichas.
--   `valor_maquila_unidad` -> `lotes`. Lo que el cliente paga por prenda
--                             confeccionada: viene en la misma ficha
--                             tecnica que el SAM, y un lote corre en una
--                             sola orden, asi que pedirlo en la orden
--                             solo duplicaba el dato.
--
-- Las dos se copian al registro (`sam_aplicado`, `precio_aplicado`)
-- para que renegociar manana no reescriba lo que ya paso.
--
-- Ver `DISENO_CONCEPTUAL.md` en la raiz del proyecto para el porque de
-- cada tabla y cada indicador.
--
-- Orden: las tablas se emiten en orden de dependencia; una tabla siempre
-- aparece despues de todas las que referencia.
-- =====================================================================

SET @OLD_UNIQUE_CHECKS = @@UNIQUE_CHECKS, UNIQUE_CHECKS = 0;
SET @OLD_FOREIGN_KEY_CHECKS = @@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS = 0;
SET @OLD_SQL_MODE = @@SQL_MODE, SQL_MODE = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

CREATE DATABASE IF NOT EXISTS `bgoat` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `bgoat`;

-- ---------------------------------------------------------------------
-- Tabla `clientes`
--   Una fila = un cliente-marca: para quien se confecciona.
--
--   Antes habia dos tablas, `clientes` (identidad fiscal) y `marcas`
--   (nombre comercial), sin ninguna llave entre ellas: la relacion solo
--   existia dentro de un pedido. En la planta nadie dice "el lote de
--   Crystal para la marca GEF": dice "el lote de GEF". Por eso ahora es
--   una sola entidad, identificada por `nombre` --que es como la planta
--   la nombra-- con los datos fiscales como acompanamiento opcional.
--
--   `nombre` es "Nombre o razon social": un solo campo. `razon_social` ya
--   no se escribe ni se muestra (2026-10): se conserva solo para no perder
--   lo que ya estaba guardado en las bases que la tenian.
--
--   Si un mismo cliente juridico maneja varias marcas son varias filas y
--   el NIT se repite: por eso el indice unico va sobre `nombre` y no
--   sobre el documento.
--
--   `departamento` y `municipio` salen del catalogo de Colombia
--   (`backend/src/lib/ubicaciones.js`); `direccion` es solo la calle.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `clientes` (
  `id_cliente` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(120) NOT NULL,
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `razon_social` VARCHAR(160) DEFAULT NULL,
  `tipo_documento` ENUM('CC', 'CE', 'NIT', 'PASAPORTE', 'OTRO') NOT NULL DEFAULT 'NIT',
  `numero_documento` VARCHAR(30) DEFAULT NULL,
  `telefono` VARCHAR(30) DEFAULT NULL,
  `correo` VARCHAR(150) DEFAULT NULL,
  `direccion` VARCHAR(200) DEFAULT NULL,
  `departamento` VARCHAR(60) DEFAULT NULL,
  `municipio` VARCHAR(80) DEFAULT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_cliente`),
  UNIQUE INDEX `uq_clientes_nombre` (`nombre`),
  INDEX `idx_clientes_documento` (`numero_documento`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `modulos`
--   Dos parametros, y los dos son decisiones de la empresa que ningun
--   calculo puede deducir:
--
--   `capacidad_operarios`  -> cuantos puestos tiene el modulo. Es el
--                             tope al armar la jornada, NO la gente que
--                             hay hoy: esa la declara `jornada_modulo`.
--   `umbral_cumplimiento`  -> por debajo de este %, la app le pide la
--                             incidencia a la digitadora.
--
--   Aqui vivian tres cifras mas --`horas_jornada`, `horas_semanales` y
--   `eficiencia_esperada`-- que se digitaban a mano. En el tablero de la
--   empresa las tres son celdas VERDES, o sea resultados:
--     * las horas del dia salen de `jornada_franjas` (520 minutos entre
--       semana, 440 el sabado), no de un 9 escrito a mano;
--     * la eficiencia es unidades contra meta: se mide, no se declara.
--   Tener la version digitada al lado de la calculada solo servia para
--   que las dos se contradijeran, y la digitada siempre perdia.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `modulos` (
  `id_modulo` BIGINT NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(30) NOT NULL,
  `nombre` VARCHAR(100) NOT NULL,
  `ubicacion` VARCHAR(150) DEFAULT NULL,
  `capacidad_operarios` SMALLINT NOT NULL DEFAULT '1',
  `umbral_cumplimiento` DECIMAL(5,2) NOT NULL DEFAULT '85.00',
  `orden_visual` SMALLINT NOT NULL DEFAULT '1',
  `estado` ENUM('ACTIVO', 'INACTIVO', 'MANTENIMIENTO') NOT NULL DEFAULT 'ACTIVO',
  `observaciones` VARCHAR(500) DEFAULT NULL,
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_modulo`),
  UNIQUE INDEX `uq_modulos_codigo` (`codigo`),
  CONSTRAINT `chk_modulos_umbral` CHECK (`umbral_cumplimiento` BETWEEN 0 AND 100)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `permisos`
--   `modulo` + `accion` reproducen la matriz de permisos del panel.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `permisos` (
  `id_permiso` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(100) NOT NULL,
  `modulo` VARCHAR(80) NOT NULL,
  `accion` ENUM('VER', 'CREAR', 'EDITAR', 'ELIMINAR', 'EXPORTAR') NOT NULL DEFAULT 'VER',
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  PRIMARY KEY (`id_permiso`),
  UNIQUE INDEX `uq_permisos_nombre` (`nombre`),
  UNIQUE INDEX `uq_permisos_modulo_accion` (`modulo`, `accion`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `roles`
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roles` (
  `id_rol` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(60) NOT NULL,
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_rol`),
  UNIQUE INDEX `uq_roles_nombre` (`nombre`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tablas `tallas`, `colores` y `tipos_prenda`
--   Catalogos simples del producto. No tienen pantalla propia: se
--   gestionan desde el formulario del lote, que es el unico sitio donde
--   se usan (el tipo de prenda del lote y su desglose por talla y color).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tallas` (
  `id_talla` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(20) NOT NULL,
  `orden_visual` SMALLINT NOT NULL DEFAULT '1',
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_talla`),
  UNIQUE INDEX `uq_tallas_nombre` (`nombre`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

CREATE TABLE IF NOT EXISTS `colores` (
  `id_color` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(50) NOT NULL,
  `codigo_hex` CHAR(7) DEFAULT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_color`),
  UNIQUE INDEX `uq_colores_nombre` (`nombre`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

CREATE TABLE IF NOT EXISTS `tipos_prenda` (
  `id_tipo_prenda` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(80) NOT NULL,
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_tipo_prenda`),
  UNIQUE INDEX `uq_tipos_prenda_nombre` (`nombre`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `causas_desviacion`
--   El catalogo de INCIDENCIAS: los motivos por los que una hora no
--   alcanza la meta. Es lo que la digitadora ve como botones cuando
--   registra una hora que se cayo.
--
--   `tipo` separa el tiempo perdido imputable al cliente (EXTERNA) del
--   propio (INTERNA) y del planeado (montaje, curva de aprendizaje).
--   `requiere_nota` obliga a escribir la explicacion adicional.
--
--   `codigo` ES el nombre de la causa (lo que la digitadora ve en el
--   boton); `descripcion` es la explicacion larga y es opcional.
--
--   `id_responsable` apunta a `responsables`: antes era texto libre y
--   "Produccion" y "produccion" contaban como dos responsables.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `responsables` (
  `id_responsable` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(80) NOT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_responsable`),
  UNIQUE INDEX `uq_responsables_nombre` (`nombre`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

CREATE TABLE IF NOT EXISTS `causas_desviacion` (
  `id_causa` BIGINT NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(100) NOT NULL,
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `tipo` ENUM('PLANEADA', 'INTERNA', 'EXTERNA') NOT NULL DEFAULT 'INTERNA',
  `id_responsable` BIGINT DEFAULT NULL,
  `requiere_nota` TINYINT(1) NOT NULL DEFAULT '0',
  `orden_visual` SMALLINT NOT NULL DEFAULT '1',
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_causa`),
  UNIQUE INDEX `uq_causas_codigo` (`codigo`),
  INDEX `fk_causa_responsable` (`id_responsable`),
  CONSTRAINT `fk_causa_responsable`
    FOREIGN KEY (`id_responsable`) REFERENCES `responsables` (`id_responsable`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `jornadas`
--   OJO con el nombre: esto es el HORARIO de la planta, el patron de
--   franjas. La jornada de trabajo de un modulo en un dia concreto es
--   `jornada_modulo`, mas abajo.
--
--   La planta no trabaja el mismo horario todos los dias: de martes a
--   viernes son 520 minutos y el sabado 440. Cada jornada es un patron
--   de franjas; `jornada_dia` dice que dia de la semana usa cual.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `jornadas` (
  `id_jornada` BIGINT NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(30) NOT NULL,
  `nombre` VARCHAR(100) NOT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  PRIMARY KEY (`id_jornada`),
  UNIQUE INDEX `uq_jornadas_codigo` (`codigo`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `jornada_franjas`
--   Una franja = una hora de captura = un recordatorio a la digitadora.
--
--   `minutos` es el ancho REAL de la franja y es el dato que fija la
--   meta. La ultima franja del dia casi nunca dura 60: de martes a
--   viernes son 40 (2:00pm-2:40pm) y el sabado 20 (1:00pm-1:20pm).
--   Calcular la meta con un 60 fijo la infla justo en la franja donde
--   el modulo ya viene cansado.
--
--   Las franjas de 0 minutos del tablero de pared no se cargan: una
--   franja que no existe no se captura.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `jornada_franjas` (
  `id_franja` BIGINT NOT NULL AUTO_INCREMENT,
  `id_jornada` BIGINT NOT NULL,
  `orden_franja` TINYINT NOT NULL,
  `hora_inicio` TIME NOT NULL,
  `hora_fin` TIME NOT NULL,
  `minutos` SMALLINT NOT NULL,
  `etiqueta` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id_franja`),
  UNIQUE INDEX `uq_franja_jornada_orden` (`id_jornada`, `orden_franja`),
  CONSTRAINT `fk_franja_jornada`
    FOREIGN KEY (`id_jornada`) REFERENCES `jornadas` (`id_jornada`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_franja_minutos` CHECK (`minutos` BETWEEN 1 AND 120),
  CONSTRAINT `chk_franja_orden` CHECK (`orden_franja` BETWEEN 1 AND 24)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `jornada_dia`
--   Que horario rige cada dia (1 = lunes ... 7 = domingo).
--   Un dia sin fila es un dia que no se trabaja.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `jornada_dia` (
  `dia_semana` TINYINT NOT NULL,
  `id_jornada` BIGINT NOT NULL,
  PRIMARY KEY (`dia_semana`),
  INDEX `fk_jornada_dia_jornada` (`id_jornada`),
  CONSTRAINT `fk_jornada_dia_jornada`
    FOREIGN KEY (`id_jornada`) REFERENCES `jornadas` (`id_jornada`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_jornada_dia_semana` CHECK (`dia_semana` BETWEEN 1 AND 7)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `lotes`
--   El trabajo que llega del cliente, y la unica fuente de todo lo que
--   hay que saber del producto.
--
--   Antes esto estaba repartido en cuatro tablas: `referencias` (el
--   codigo del producto), `fichas_tecnicas` (el SAM y los documentos) y
--   sus hijas de operaciones, materiales y medidas. En la practica cada
--   lote llega con SU PROPIA ficha tecnica --son todas distintas--, asi
--   que el catalogo aparte obligaba a crear una referencia y una ficha,
--   antes de poder registrar el lote, para usarlas una sola vez. Ahora
--   la ficha tecnica es la imagen que viene con el lote.
--
--   Tambien absorbio a `pedidos`: para la empresa el pedido y el lote son
--   la misma informacion de negocio, y tenerlos separados obligaba a
--   digitar dos veces el mismo compromiso. De ahi viene `numero_pedido`
--   (el folio).
--
--   `codigo_lote` NO se digita: lo asigna el backend al crear, como el
--   consecutivo del año (LT-2026-0001, LT-2026-0002...), y despues no
--   cambia. Lo que identifica al lote ante el cliente son otros tres
--   datos: `numero_pedido`, `codigo_referencia` y `nombre_referencia`.
--   Segun la hoja que traiga cada cliente basta con que haya uno; el
--   backend lo exige (`backend/src/lib/lotes.js`) y por eso ninguno de los
--   tres es NOT NULL aqui: la regla cruza columnas. `codigo_lote`,
--   `codigo_referencia` y `numero_pedido` se guardan siempre en MAYUSCULAS.
--
--   `estado` cubre el ciclo de vida completo, del registro a la entrega:
--   es la union de los estados que tenian `lotes` y `pedidos` por
--   separado.
--
--   Sin `material_principal`, `fecha_pedido` ni `fecha_entrega_real`: no
--   los usaba ninguna vista, ruta ni pantalla mas alla del propio
--   formulario. Las fechas que si hacen falta son `fecha_recepcion`
--   (cuando llego la mercancia) y `fecha_entrega_programada` (el
--   compromiso con el cliente); cuando empieza y termina la produccion
--   vive en la orden (`fecha_inicio_programada` / `fecha_fin_programada`).
--
--   `sam_pactado` son los minutos que el cliente paga por prenda. Es la
--   linea de rentabilidad y lo que fija la meta de cada hora.
--
--   `valor_maquila_unidad` es lo que el cliente paga por esa prenda, en
--   pesos. Junto con el SAM arma la meta de facturacion de cada hora
--   (`meta_hora x valor_maquila_unidad`), y es obligatorio: sin el la
--   empresa mide unidades pero no sabe si el modulo genera plata.
--
--   `ruta_imagen` y `ruta_documento_pdf` apuntan a los archivos subidos
--   (ver POST /api/lotes/:id/ficha). Van separados porque son dos cosas
--   distintas: la foto de la prenda, que se reconoce de un vistazo, y el
--   PDF con el detalle, que se lee.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lotes` (
  `id_lote` BIGINT NOT NULL AUTO_INCREMENT,
  `codigo_lote` VARCHAR(50) NOT NULL,
  `numero_pedido` VARCHAR(50) DEFAULT NULL,
  `id_cliente` BIGINT NOT NULL,
  `codigo_referencia` VARCHAR(50) DEFAULT NULL,
  `nombre_referencia` VARCHAR(120) DEFAULT NULL,
  `id_tipo_prenda` BIGINT DEFAULT NULL,
  `sam_pactado` DECIMAL(10,2) DEFAULT NULL,
  `valor_maquila_unidad` DECIMAL(14,2) DEFAULT NULL,
  `ruta_imagen` VARCHAR(500) DEFAULT NULL,
  `ruta_documento_pdf` VARCHAR(500) DEFAULT NULL,
  `fecha_recepcion` DATE NOT NULL,
  `fecha_entrega_programada` DATE DEFAULT NULL,
  `cantidad_programada` INT NOT NULL DEFAULT '0',
  `cantidad_recibida` INT NOT NULL DEFAULT '0',
  `observaciones` VARCHAR(500) DEFAULT NULL,
  -- Solo tres valores: Pendiente y En proceso los mueve una persona o el
  -- primer registro de produccion; Finalizado NO se escoge, lo pone solo
  -- `captura.routes.js` cuando lo producido alcanza la cantidad
  -- programada de la orden. "Borrado" es la columna `activo` de abajo,
  -- no un cuarto estado: son dos preguntas distintas.
  `estado` ENUM('PENDIENTE', 'EN_PROCESO', 'FINALIZADO') NOT NULL DEFAULT 'PENDIENTE',
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_lote`),
  UNIQUE INDEX `uq_lotes_codigo` (`codigo_lote`),
  -- MySQL admite varios NULL en un indice unico: el folio no se repite,
  -- pero un lote sin pedido formal se registra igual.
  UNIQUE INDEX `uq_lotes_numero_pedido` (`numero_pedido`),
  INDEX `fk_lotes_cliente` (`id_cliente`),
  INDEX `fk_lotes_tipo_prenda` (`id_tipo_prenda`),
  INDEX `idx_lotes_estado_fecha` (`estado`, `fecha_recepcion`),
  INDEX `idx_lotes_referencia` (`codigo_referencia`),
  CONSTRAINT `fk_lotes_cliente`
    FOREIGN KEY (`id_cliente`) REFERENCES `clientes` (`id_cliente`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_lotes_tipo_prenda`
    FOREIGN KEY (`id_tipo_prenda`) REFERENCES `tipos_prenda` (`id_tipo_prenda`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_lotes_cantidades` CHECK (`cantidad_programada` >= 0 AND `cantidad_recibida` >= 0),
  CONSTRAINT `chk_lotes_sam` CHECK (`sam_pactado` IS NULL OR `sam_pactado` > 0),
  CONSTRAINT `chk_lotes_valor_maquila` CHECK (`valor_maquila_unidad` IS NULL OR `valor_maquila_unidad` > 0)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `lote_detalle_talla_color`
--   Desglose OPCIONAL del lote por talla y color. Cero filas es un
--   estado valido: el negocio todavia no decide si lo va a usar, y
--   exigirlo bloquearia el registro del lote por un dato que a veces no
--   viene en la hoja del cliente.
--
--   La captura horaria SI la toca: `registro_detalle_talla_color` valida
--   cada hora contra lo que aqui se asigno, y una combinacion que ya se
--   completo no deja capturar mas.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lote_detalle_talla_color` (
  `id_detalle` BIGINT NOT NULL AUTO_INCREMENT,
  `id_lote` BIGINT NOT NULL,
  `id_talla` BIGINT DEFAULT NULL,
  `id_color` BIGINT DEFAULT NULL,
  `cantidad` INT DEFAULT NULL,
  PRIMARY KEY (`id_detalle`),
  -- La misma talla y color dos veces son dos numeros para el mismo
  -- casillero: el segundo taparia al primero en cualquier reporte. El
  -- backend ya lo rechaza; aqui queda garantizado tambien para las cargas
  -- por SQL, como la de la migracion.
  UNIQUE INDEX `uq_detalle_lote_talla_color` (`id_lote`, `id_talla`, `id_color`),
  INDEX `fk_detalle_lote` (`id_lote`),
  INDEX `fk_detalle_talla` (`id_talla`),
  INDEX `fk_detalle_color` (`id_color`),
  CONSTRAINT `fk_detalle_lote`
    FOREIGN KEY (`id_lote`) REFERENCES `lotes` (`id_lote`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_detalle_talla`
    FOREIGN KEY (`id_talla`) REFERENCES `tallas` (`id_talla`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_detalle_color`
    FOREIGN KEY (`id_color`) REFERENCES `colores` (`id_color`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `rol_permiso`
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rol_permiso` (
  `id_rol` BIGINT NOT NULL,
  `id_permiso` BIGINT NOT NULL,
  `fecha_asignacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_rol`, `id_permiso`),
  INDEX `fk_rol_permiso_permiso` (`id_permiso`),
  CONSTRAINT `fk_rol_permiso_permiso`
    FOREIGN KEY (`id_permiso`) REFERENCES `permisos` (`id_permiso`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_rol_permiso_rol`
    FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `usuarios`
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id_usuario` BIGINT NOT NULL AUTO_INCREMENT,
  `id_rol` BIGINT NOT NULL,
  `tipo_documento` ENUM('CC', 'CE', 'TI', 'NIT', 'PASAPORTE', 'OTRO') NOT NULL DEFAULT 'CC',
  `numero_documento` VARCHAR(30) NOT NULL,
  `nombres` VARCHAR(100) NOT NULL,
  `apellidos` VARCHAR(100) NOT NULL,
  `correo` VARCHAR(150) NOT NULL,
  `telefono` VARCHAR(30) DEFAULT NULL,
  `clave_hash` VARCHAR(255) NOT NULL,
  `estado` ENUM('ACTIVO', 'INACTIVO', 'BLOQUEADO') NOT NULL DEFAULT 'ACTIVO',
  `intentos_fallidos` SMALLINT NOT NULL DEFAULT '0',
  `bloqueado_hasta` DATETIME DEFAULT NULL,
  `ultimo_acceso` DATETIME DEFAULT NULL,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_usuario`),
  UNIQUE INDEX `uq_usuarios_documento` (`tipo_documento`, `numero_documento`),
  UNIQUE INDEX `uq_usuarios_correo` (`correo`),
  INDEX `fk_usuarios_rol` (`id_rol`),
  CONSTRAINT `fk_usuarios_rol`
    FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `operarios`
--   El personal de planta. Es el catalogo del que la digitadora escoge
--   cuando quiere dejar registrado QUIEN esta en el modulo; si no lo
--   sabe o no hace falta, la operaria queda anonima en la jornada y
--   esta tabla ni se toca.
--
--   `cargo` ya no incluye SUPERVISOR: la configuracion de la jornada la
--   hace la digitadora desde la app, no una supervisora por modulo.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `operarios` (
  `id_operario` BIGINT NOT NULL AUTO_INCREMENT,
  `id_usuario` BIGINT DEFAULT NULL,
  `codigo_operario` VARCHAR(30) NOT NULL,
  `tipo_documento` ENUM('CC', 'CE', 'TI', 'PASAPORTE', 'OTRO') NOT NULL DEFAULT 'CC',
  `numero_documento` VARCHAR(30) NOT NULL,
  `nombres` VARCHAR(100) NOT NULL,
  `apellidos` VARCHAR(100) NOT NULL,
  `telefono` VARCHAR(30) DEFAULT NULL,
  `correo` VARCHAR(150) DEFAULT NULL,
  `fecha_ingreso` DATE NOT NULL,
  `cargo` ENUM('OPERARIO', 'MECANICO', 'OTRO') NOT NULL DEFAULT 'OPERARIO',
  `estado` ENUM('ACTIVO', 'INACTIVO', 'RETIRADO') NOT NULL DEFAULT 'ACTIVO',
  -- Eliminado con historial: no sale en ninguna pantalla (migracion `00m`).
  `eliminado_en` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id_operario`),
  UNIQUE INDEX `uq_operarios_codigo` (`codigo_operario`),
  UNIQUE INDEX `uq_operarios_documento` (`tipo_documento`, `numero_documento`),
  UNIQUE INDEX `uq_operarios_usuario` (`id_usuario`),
  CONSTRAINT `fk_operarios_usuario`
    FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `recuperacion_claves`
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `recuperacion_claves` (
  `id_recuperacion` BIGINT NOT NULL AUTO_INCREMENT,
  `id_usuario` BIGINT NOT NULL,
  `token_hash` VARCHAR(255) NOT NULL,
  `fecha_solicitud` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_expiracion` DATETIME NOT NULL,
  `fecha_uso` DATETIME DEFAULT NULL,
  `estado` ENUM('PENDIENTE', 'USADO', 'EXPIRADO', 'ANULADO') NOT NULL DEFAULT 'PENDIENTE',
  PRIMARY KEY (`id_recuperacion`),
  INDEX `idx_recuperacion_usuario` (`id_usuario`, `estado`),
  INDEX `idx_recuperacion_token` (`token_hash`),
  CONSTRAINT `fk_recuperacion_usuario`
    FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `sesiones_acceso`
--   Registro de accesos para control y auditoria.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sesiones_acceso` (
  `id_sesion` BIGINT NOT NULL AUTO_INCREMENT,
  `id_usuario` BIGINT DEFAULT NULL,
  `correo_intento` VARCHAR(150) NOT NULL,
  `evento` ENUM('LOGIN_EXITOSO', 'LOGIN_FALLIDO', 'LOGOUT', 'BLOQUEO', 'DESBLOQUEO', 'CAMBIO_CLAVE') NOT NULL,
  `direccion_ip` VARCHAR(45) DEFAULT NULL,
  `agente_usuario` VARCHAR(255) DEFAULT NULL,
  `detalle` VARCHAR(255) DEFAULT NULL,
  `fecha_evento` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_sesion`),
  INDEX `idx_sesiones_usuario_fecha` (`id_usuario`, `fecha_evento`),
  INDEX `idx_sesiones_evento_fecha` (`evento`, `fecha_evento`),
  CONSTRAINT `fk_sesiones_usuario`
    FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `ordenes_produccion`
--   El compromiso de produccion sobre un lote: cuanto hay que sacar,
--   para cuando y a que valor de maquila.
--
--   NO NOMBRA MODULO. La orden nace libre y se queda en el tablero hasta
--   que un modulo la toma, y eso pasa en un solo sitio: al abrir la
--   jornada. Desde ese momento ningun otro modulo puede tomarla.
--   El vinculo vive en `jornada_modulo.id_orden_produccion`, y
--   `vw_avance_orden` lo lee para decir quien la tiene ('LIBRE' o
--   'TOMADA').
--
--   Antes habia una columna `id_modulo NOT NULL`: obligaba a decidir el
--   modulo en el escritorio, dias antes, cuando quien sabe que modulo se
--   desocupa es la planta el mismo dia.
--
--   Ya no lleva `valor_maquila_unidad`: vive en `lotes`, junto al SAM
--   (ver la nota de "donde vive cada constante" al inicio del archivo).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ordenes_produccion` (
  `id_orden_produccion` BIGINT NOT NULL AUTO_INCREMENT,
  `numero_orden` VARCHAR(50) NOT NULL,
  `id_lote` BIGINT NOT NULL,
  `fecha_emision` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_inicio_programada` DATE DEFAULT NULL,
  `fecha_fin_programada` DATE DEFAULT NULL,
  `fecha_inicio_real` DATE DEFAULT NULL,
  `fecha_fin_real` DATE DEFAULT NULL,
  `cantidad_programada` INT NOT NULL,
  -- El supuesto de planeacion que German ajusta a mano por pedido (si el
  -- modulo ya hizo esa referencia, si la gente es experta...) para poder
  -- estimar cuando estaria listo. No es la eficiencia real -esa se mide
  -- sola en los indicadores- y puede quedar vacio o cambiar dia a dia.
  `eficiencia_esperada` DECIMAL(5,2) DEFAULT NULL,
  -- Con cuantas personas se calculo la entrega (las de la primera
  -- jornada, o las del ultimo ajuste de German), y para cuales ya dijo
  -- "dejar como esta". Si la ultima jornada declara otras, el panel avisa.
  `personas_entrega` SMALLINT DEFAULT NULL,
  `personas_aviso_visto` SMALLINT DEFAULT NULL,
  -- Ya no es BAJA/MEDIA/ALTA/URGENTE a elegir: es la posicion en la cola
  -- por fecha de recepcion del lote (el que llego primero es el #1). La
  -- renumera sola el plan de produccion (`backend/src/lib/plan.js`).
  `prioridad` INT NOT NULL DEFAULT 1,
  -- Igual que en `lotes.estado`: Pendiente/En proceso son manuales,
  -- Finalizado lo pone solo `captura.routes.js` al completarse la
  -- cantidad programada. Ya no existe Pausada ni Cancelada.
  `estado` ENUM('PENDIENTE', 'EN_PROCESO', 'FINALIZADO') NOT NULL DEFAULT 'PENDIENTE',
  `observaciones` VARCHAR(500) DEFAULT NULL,
  `creado_por` BIGINT NOT NULL,
  PRIMARY KEY (`id_orden_produccion`),
  UNIQUE INDEX `uq_ordenes_numero` (`numero_orden`),
  INDEX `fk_orden_lote` (`id_lote`),
  INDEX `fk_orden_creador` (`creado_por`),
  INDEX `idx_orden_estado_fecha` (`estado`, `fecha_emision`),
  INDEX `idx_orden_prioridad` (`prioridad`),
  CONSTRAINT `fk_orden_creador`
    FOREIGN KEY (`creado_por`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_orden_lote`
    FOREIGN KEY (`id_lote`) REFERENCES `lotes` (`id_lote`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_orden_cantidad` CHECK (`cantidad_programada` > 0),
  CONSTRAINT `chk_orden_eficiencia_esperada`
    CHECK (`eficiencia_esperada` IS NULL OR (`eficiencia_esperada` > 0 AND `eficiencia_esperada` <= 100))
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `dias_no_laborales`
--   El calendario de festivos y cierres. Antes el sistema solo sabia que
--   domingo no se trabaja (por la ausencia de fila en `jornada_dia`); un
--   25 de diciembre que cayera martes se contaba como dia normal. Esta
--   tabla son fechas sueltas que se restan del calculo de dias habiles
--   al estimar cuando estaria lista una orden.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `dias_no_laborales` (
  `fecha` DATE NOT NULL,
  `descripcion` VARCHAR(100) DEFAULT NULL,
  PRIMARY KEY (`fecha`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Tabla `jornada_modulo`   <- LO QUE LA DIGITADORA CONFIGURA AL ENTRAR
--
--   Una fila = un modulo trabajando un lote un dia. Es el resultado del
--   asistente de inicio de jornada: modulo, cantidad de operarias,
--   cliente y lote.
--
--   Reemplaza a `asignaciones_modulo`, que definia quien trabajaba en
--   cada modulo con rangos de fechas abiertos y un rol SUPERVISOR. Aquel
--   modelo respondia "quien esta asignado a este modulo en general"; el
--   dato que el sistema necesita es "quien esta HOY en este modulo",
--   que es lo unico que permite repartir la produccion de la hora.
--
--   `id_lote` es el lote que el modulo esta corriendo AHORA. Si a mitad
--   del dia cambia de referencia, se cambia aqui: las horas ya
--   capturadas conservan su propio `id_lote` y no se reescriben.
--
--   `cantidad_operarias` es la cifra que la digitadora declara al abrir.
--   No congela nada: cada franja guarda su `personas_presentes`, que
--   arranca en este numero y ella puede bajar si alguien falto. Asi la
--   meta sigue siendo dinamica, que es la razon de ser del tablero.
-- =====================================================================
CREATE TABLE IF NOT EXISTS `jornada_modulo` (
  `id_jornada_modulo` BIGINT NOT NULL AUTO_INCREMENT,
  `id_modulo` BIGINT NOT NULL,
  `fecha` DATE NOT NULL,
  `id_lote` BIGINT NOT NULL,
  `id_orden_produccion` BIGINT DEFAULT NULL,
  `cantidad_operarias` SMALLINT NOT NULL DEFAULT '0',
  `estado` ENUM('ABIERTA', 'CERRADA') NOT NULL DEFAULT 'ABIERTA',
  `abierta_por` BIGINT NOT NULL,
  `fecha_apertura` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_cierre` DATETIME DEFAULT NULL,
  `observaciones` VARCHAR(500) DEFAULT NULL,
  PRIMARY KEY (`id_jornada_modulo`),
  UNIQUE INDEX `uq_jornada_modulo_fecha` (`id_modulo`, `fecha`),
  INDEX `fk_jornada_modulo_lote` (`id_lote`),
  INDEX `fk_jornada_modulo_orden` (`id_orden_produccion`),
  INDEX `fk_jornada_modulo_usuario` (`abierta_por`),
  INDEX `idx_jornada_modulo_fecha` (`fecha`, `estado`),
  CONSTRAINT `fk_jornada_modulo_modulo`
    FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_jornada_modulo_lote`
    FOREIGN KEY (`id_lote`) REFERENCES `lotes` (`id_lote`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_jornada_modulo_orden`
    FOREIGN KEY (`id_orden_produccion`) REFERENCES `ordenes_produccion` (`id_orden_produccion`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_jornada_modulo_usuario`
    FOREIGN KEY (`abierta_por`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_jornada_modulo_operarias` CHECK (`cantidad_operarias` >= 0)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Tabla `jornada_operaria`
--
--   La nomina del modulo ese dia: una fila por puesto, numeradas de 1 a
--   `cantidad_operarias`.
--
--   `id_operario` NULL es una OPERARIA ANONIMA: el sistema sabe que hay
--   una persona ahi --y por lo tanto cuenta para los minutos
--   disponibles-- pero no quien es. Es el caso normal en planta: la
--   digitadora sabe que hay cinco maquinas andando mucho antes de saber
--   el nombre de las cinco. Exigir la identificacion habria obligado a
--   inventar operarias en el catalogo para poder arrancar el dia.
-- =====================================================================
CREATE TABLE IF NOT EXISTS `jornada_operaria` (
  `id_jornada_operaria` BIGINT NOT NULL AUTO_INCREMENT,
  `id_jornada_modulo` BIGINT NOT NULL,
  `numero` SMALLINT NOT NULL,
  `id_operario` BIGINT DEFAULT NULL,
  PRIMARY KEY (`id_jornada_operaria`),
  UNIQUE INDEX `uq_jornada_operaria_numero` (`id_jornada_modulo`, `numero`),
  -- MySQL admite varios NULL en un indice unico: por eso esto impide
  -- repetir a la misma operaria y no estorba a las anonimas.
  UNIQUE INDEX `uq_jornada_operaria_operario` (`id_jornada_modulo`, `id_operario`),
  INDEX `fk_jornada_operaria_operario` (`id_operario`),
  CONSTRAINT `fk_jornada_operaria_jornada`
    FOREIGN KEY (`id_jornada_modulo`) REFERENCES `jornada_modulo` (`id_jornada_modulo`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jornada_operaria_operario`
    FOREIGN KEY (`id_operario`) REFERENCES `operarios` (`id_operario`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_jornada_operaria_numero` CHECK (`numero` BETWEEN 1 AND 99)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Tabla `registros_horarios`  <- EL CORAZON DEL SISTEMA
--
--   Una fila = una celda del tablero = un modulo en una hora de la
--   jornada. El indice unico (id_modulo, fecha, hora_jornada) garantiza
--   que la rejilla no tenga celdas duplicadas.
--
--   `sam_aplicado`, `precio_aplicado` y `minutos_franja` se guardan CON
--   el registro (no se leen del lote ni de la orden al consultar) para
--   que el historico no cambie si manana se renegocia el SAM, la tarifa
--   o el horario.
--
--   `id_lote` es la misma idea: guarda que se estaba confeccionando en
--   esa hora, aunque el modulo cambie de lote mas tarde en el dia.
-- =====================================================================
CREATE TABLE IF NOT EXISTS `registros_horarios` (
  `id_registro` BIGINT NOT NULL AUTO_INCREMENT,
  `id_jornada_modulo` BIGINT NOT NULL,
  `id_modulo` BIGINT NOT NULL,
  `fecha` DATE NOT NULL,
  `hora_jornada` TINYINT NOT NULL,
  `minutos_franja` SMALLINT NOT NULL DEFAULT '60',
  `id_lote` BIGINT DEFAULT NULL,
  `id_orden_produccion` BIGINT DEFAULT NULL,
  `personas_presentes` SMALLINT NOT NULL DEFAULT '0',
  `unidades_producidas` INT NOT NULL DEFAULT '0',
  `unidades_defectuosas` INT NOT NULL DEFAULT '0',
  `sam_aplicado` DECIMAL(10,2) DEFAULT NULL,
  `precio_aplicado` DECIMAL(14,2) DEFAULT NULL,
  `id_causa` BIGINT DEFAULT NULL,
  `nota` VARCHAR(300) DEFAULT NULL,
  `registrado_por` BIGINT NOT NULL,
  `fecha_registro` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fecha_actualizacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `estado` ENUM('REGISTRADO', 'VALIDADO', 'ANULADO') NOT NULL DEFAULT 'REGISTRADO',
  PRIMARY KEY (`id_registro`),
  UNIQUE INDEX `uq_registro_celda` (`id_modulo`, `fecha`, `hora_jornada`),
  INDEX `idx_registro_fecha` (`fecha`),
  INDEX `idx_registro_jornada` (`id_jornada_modulo`),
  INDEX `idx_registro_lote` (`id_lote`),
  INDEX `idx_registro_orden` (`id_orden_produccion`),
  INDEX `idx_registro_causa` (`id_causa`),
  INDEX `fk_registro_usuario` (`registrado_por`),
  CONSTRAINT `fk_registro_jornada`
    FOREIGN KEY (`id_jornada_modulo`) REFERENCES `jornada_modulo` (`id_jornada_modulo`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_modulo`
    FOREIGN KEY (`id_modulo`) REFERENCES `modulos` (`id_modulo`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_lote`
    FOREIGN KEY (`id_lote`) REFERENCES `lotes` (`id_lote`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_orden`
    FOREIGN KEY (`id_orden_produccion`) REFERENCES `ordenes_produccion` (`id_orden_produccion`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_causa`
    FOREIGN KEY (`id_causa`) REFERENCES `causas_desviacion` (`id_causa`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_usuario`
    FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id_usuario`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_registro_hora` CHECK (`hora_jornada` BETWEEN 1 AND 24),
  CONSTRAINT `chk_registro_defectuosas` CHECK (`unidades_defectuosas` <= `unidades_producidas`),
  CONSTRAINT `chk_registro_personas` CHECK (`personas_presentes` >= 0)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Tabla `registro_minutos_perdidos`   <- LA INCIDENCIA DE LA HORA
--
--   Los minutos que el modulo estuvo detenido en esa hora, abiertos por
--   causa. Es lo que la digitadora responde cuando una hora se cae:
--   que paso, cuanto tiempo y --si la causa lo exige-- por que.
--
--   El tablero de la empresa trae tres columnas fijas (maquina, calidad,
--   montaje/insumos); aqui son N causas del catalogo, para que se pueda
--   agregar un motivo sin volver a tocar el esquema.
--
--   `minutos` son minutos DE MODULO: es lo que la digitadora observa
--   ("la maquina estuvo 20 minutos parada"). Multiplicados por las
--   personas presentes dan los minutos-persona perdidos, que es la
--   unidad comparable contra `minutos_disponibles`.
--
--   Registrar minutos NO baja la meta: la meta la fija la franja. Los
--   minutos perdidos explican el hueco, no lo perdonan.
--
--   Cada fila es UNA parada: de que hora a que hora (`hora_desde`,
--   `hora_hasta`) y por que causa. `minutos` lo calcula el backend de
--   esas dos horas; la digitadora no lo escribe. Una causa puede
--   repetirse en la misma hora (la maquina se trabo dos veces). Las
--   filas anteriores a este cambio tienen minutos y no tienen horas.
-- =====================================================================
CREATE TABLE IF NOT EXISTS `registro_minutos_perdidos` (
  `id_perdida` BIGINT NOT NULL AUTO_INCREMENT,
  `id_registro` BIGINT NOT NULL,
  `id_causa` BIGINT NOT NULL,
  `hora_desde` TIME DEFAULT NULL,
  `hora_hasta` TIME DEFAULT NULL,
  `minutos` SMALLINT NOT NULL,
  PRIMARY KEY (`id_perdida`),
  INDEX `fk_perdida_registro` (`id_registro`),
  INDEX `fk_perdida_causa` (`id_causa`),
  CONSTRAINT `fk_perdida_registro`
    FOREIGN KEY (`id_registro`) REFERENCES `registros_horarios` (`id_registro`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_perdida_causa`
    FOREIGN KEY (`id_causa`) REFERENCES `causas_desviacion` (`id_causa`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_perdida_minutos` CHECK (`minutos` > 0)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Tabla `registro_detalle_talla_color`
--
--   El reparto por talla y color de las unidades BUENAS de esa celda
--   (hora + modulo). `unidades_producidas` de `registros_horarios` ya no
--   se digita suelta: es la suma de estas filas. Las defectuosas no se
--   reparten aqui, siguen siendo un numero suelto con su causa.
--
--   Es reemplazo, no suma: al corregir una celda se borran sus filas y se
--   insertan las nuevas, igual que `registro_minutos_perdidos` y que el
--   desglose del lote.
--
--   Lo que valida el backend contra esto es que, sumando todas las horas
--   ya capturadas de un lote para una talla y color, no se pase de lo que
--   `lote_detalle_talla_color` asigno a esa combinacion: una vez se
--   completa una talla y color, no se puede volver a capturar de ella.
-- =====================================================================
CREATE TABLE IF NOT EXISTS `registro_detalle_talla_color` (
  `id_detalle` BIGINT NOT NULL AUTO_INCREMENT,
  `id_registro` BIGINT NOT NULL,
  `id_talla` BIGINT DEFAULT NULL,
  `id_color` BIGINT DEFAULT NULL,
  `cantidad` INT NOT NULL,
  PRIMARY KEY (`id_detalle`),
  UNIQUE INDEX `uq_registro_detalle_talla_color` (`id_registro`, `id_talla`, `id_color`),
  INDEX `fk_registro_detalle_talla` (`id_talla`),
  INDEX `fk_registro_detalle_color` (`id_color`),
  CONSTRAINT `fk_registro_detalle_registro`
    FOREIGN KEY (`id_registro`) REFERENCES `registros_horarios` (`id_registro`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_detalle_talla`
    FOREIGN KEY (`id_talla`) REFERENCES `tallas` (`id_talla`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_registro_detalle_color`
    FOREIGN KEY (`id_color`) REFERENCES `colores` (`id_color`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_registro_detalle_cantidad` CHECK (`cantidad` >= 0)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- ---------------------------------------------------------------------
-- Tabla `migraciones`
--   Deja constancia de los ajustes que solo pueden correr una vez.
--   `npm run db:setup` se ejecuta muchas veces sobre la misma base: sin
--   esta marca, una migracion de datos historicos se volveria a aplicar
--   y pisaria justo lo que se queria conservar.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `migraciones` (
  `clave` VARCHAR(80) NOT NULL,
  `aplicada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`clave`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4;

-- =====================================================================
-- Vistas
--
-- Todos los calculos viven aqui, no en el frontend: la pantalla puede
-- adelantar un numero mientras la digitadora escribe, pero el que queda
-- guardado siempre es el de la base.
-- =====================================================================

-- ---------------------------------------------------------------------
-- vw_horario_jornada
--   Cuanto dura de verdad un dia de planta, por patron de horario.
--
--   El tablero de la empresa trae "Horas dia" como celda VERDE, o sea
--   calculada, y aqui es lo mismo: la suma de `jornada_franjas`. Son
--   520 minutos de martes a viernes (8 franjas de 60 y una de 40) y 440
--   el sabado. Nadie escribe ese numero: si cambia el horario se
--   cambian filas de franjas y esta vista se mueve sola.
--
--   Antes cada modulo llevaba su propio `horas_jornada` digitado, que
--   decia 9 mientras la planta trabajaba 8.67. El horario es de la
--   planta, no del modulo.
--
--   Las subconsultas son a proposito: cruzar franjas y dias en un solo
--   JOIN multiplica las filas y los minutos salen contados una vez por
--   cada dia de la semana que usa el patron.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_horario_jornada` AS
SELECT
  j.id_jornada                                     AS id_jornada,
  j.codigo                                         AS codigo,
  j.nombre                                         AS nombre,
  j.estado                                         AS estado,
  (SELECT COUNT(*) FROM jornada_franjas f
    WHERE f.id_jornada = j.id_jornada)             AS franjas,
  (SELECT COALESCE(SUM(f.minutos), 0) FROM jornada_franjas f
    WHERE f.id_jornada = j.id_jornada)             AS minutos_totales,
  ROUND(
    (SELECT COALESCE(SUM(f.minutos), 0) FROM jornada_franjas f
      WHERE f.id_jornada = j.id_jornada) / 60.0, 2) AS horas_totales,
  (SELECT MIN(f.hora_inicio) FROM jornada_franjas f
    WHERE f.id_jornada = j.id_jornada)             AS hora_inicio,
  (SELECT MAX(f.hora_fin) FROM jornada_franjas f
    WHERE f.id_jornada = j.id_jornada)             AS hora_fin,
  (SELECT COUNT(*) FROM jornada_dia d
    WHERE d.id_jornada = j.id_jornada)             AS dias_que_lo_usan,
  (SELECT GROUP_CONCAT(d.dia_semana ORDER BY d.dia_semana) FROM jornada_dia d
    WHERE d.id_jornada = j.id_jornada)             AS dias_semana
FROM jornadas j;

-- ---------------------------------------------------------------------
-- vw_registro_horario
--   La rejilla con todos los calculos hechos. Es la vista base de la que
--   se derivan casi todas las demas.
--
--   La cadena hasta el producto es ahora directa: registro -> lote ->
--   cliente. Antes habia que pasar por orden -> ficha -> referencia ->
--   marca para la marca, y por orden -> pedido -> cliente para el
--   cliente; como el pedido era opcional, una orden sin pedido dejaba
--   el nombre del cliente en blanco en su propio tablero.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_registro_horario` AS
SELECT
  r.id_registro                                    AS id_registro,
  r.fecha                                          AS fecha,
  r.hora_jornada                                   AS hora_jornada,
  r.minutos_franja                                 AS minutos_franja,
  jf.etiqueta                                      AS etiqueta_franja,
  jf.hora_inicio                                   AS hora_inicio,
  jf.hora_fin                                      AS hora_fin,
  jd.id_jornada                                    AS id_jornada,
  j.codigo                                         AS codigo_jornada,
  r.id_modulo                                      AS id_modulo,
  m.codigo                                         AS codigo_modulo,
  m.nombre                                         AS nombre_modulo,
  m.umbral_cumplimiento                            AS umbral_cumplimiento,
  r.id_jornada_modulo                              AS id_jornada_modulo,
  r.id_lote                                        AS id_lote,
  lot.codigo_lote                                  AS codigo_lote,
  lot.codigo_referencia                            AS codigo_referencia,
  lot.nombre_referencia                            AS nombre_referencia,
  cli.id_cliente                                   AS id_cliente,
  cli.nombre                                       AS nombre_cliente,
  r.id_orden_produccion                            AS id_orden_produccion,
  o.numero_orden                                   AS numero_orden,
  r.personas_presentes                             AS personas_presentes,
  r.unidades_producidas                            AS unidades_producidas,
  r.unidades_defectuosas                           AS unidades_defectuosas,
  (r.unidades_producidas - r.unidades_defectuosas) AS unidades_conformes,
  r.sam_aplicado                                   AS sam_aplicado,
  r.precio_aplicado                                AS precio_aplicado,

  -- Minutos-persona que la empresa puso en esa franja. Manda el ancho
  -- real de la franja, no un 60 fijo.
  (r.personas_presentes * r.minutos_franja)        AS minutos_disponibles,

  -- Meta con dos decimales a proposito: el total del dia se arma
  -- sumando estas metas, y redondear cada hora desviaba el total.
  -- La pantalla redondea al mostrar la celda.
  ROUND(
    CASE WHEN COALESCE(r.sam_aplicado, 0) = 0 THEN 0
         ELSE (r.personas_presentes * r.minutos_franja) / r.sam_aplicado
    END, 2)                                        AS meta_hora,

  -- `cumplimiento` y `eficiencia` son el mismo numero: unidades sobre
  -- meta. El tablero de la empresa lo llama "% EFICIENCIA HORA REAL".
  -- Se dejan los dos nombres porque las dos palabras se usan en planta.
  ROUND(
    CASE WHEN COALESCE(r.sam_aplicado, 0) = 0 OR r.personas_presentes = 0 THEN 0
         ELSE r.unidades_producidas * r.sam_aplicado * 100.0
              / (r.personas_presentes * r.minutos_franja)
    END, 2)                                        AS cumplimiento,
  ROUND(
    CASE WHEN COALESCE(r.sam_aplicado, 0) = 0 OR r.personas_presentes = 0 THEN 0
         ELSE r.unidades_producidas * r.sam_aplicado * 100.0
              / (r.personas_presentes * r.minutos_franja)
    END, 2)                                        AS eficiencia,

  ROUND(r.unidades_producidas * COALESCE(r.sam_aplicado, 0), 2) AS minutos_ganados,
  ROUND(
    CASE WHEN r.unidades_producidas = 0 THEN NULL
         ELSE (r.personas_presentes * r.minutos_franja) / r.unidades_producidas
    END, 2)                                        AS sam_observado,

  -- Dinero. `precio_aplicado` sale de `lotes.valor_maquila_unidad`: lo
  -- que el cliente paga por prenda confeccionada.
  ROUND(
    CASE WHEN COALESCE(r.sam_aplicado, 0) = 0 THEN 0
         ELSE (r.personas_presentes * r.minutos_franja) / r.sam_aplicado
    END * COALESCE(r.precio_aplicado, 0), 2)       AS facturacion_meta,
  ROUND(r.unidades_producidas * COALESCE(r.precio_aplicado, 0), 2) AS facturacion_real,

  -- Meta y real de la MISMA franja. El tablero de pared divide contra la
  -- meta de la primera hora, y por eso una franja de 40 minutos le
  -- aparece en 48% cuando su eficiencia real es 72%.
  ROUND(
    CASE WHEN COALESCE(r.sam_aplicado, 0) = 0
           OR COALESCE(r.precio_aplicado, 0) = 0
           OR r.personas_presentes = 0 THEN NULL
         ELSE r.unidades_producidas * r.sam_aplicado * 100.0
              / (r.personas_presentes * r.minutos_franja)
    END, 2)                                        AS cumplimiento_facturacion,

  -- Tiempo perdido. `minutos_perdidos` es tiempo de modulo (lo que ve la
  -- digitadora); `minutos_perdidos_persona` lo lleva a minutos-persona,
  -- que es la unidad de `minutos_disponibles`.
  COALESCE(perd.minutos_perdidos, 0)               AS minutos_perdidos,
  COALESCE(perd.minutos_perdidos, 0) * r.personas_presentes AS minutos_perdidos_persona,
  COALESCE(perd.minutos_maquina, 0)                AS minutos_maquina,
  COALESCE(perd.minutos_calidad, 0)                AS minutos_calidad,
  COALESCE(perd.minutos_montaje, 0)                AS minutos_montaje,
  COALESCE(perd.minutos_otras, 0)                  AS minutos_otras,

  r.id_causa                                       AS id_causa,
  c.codigo                                         AS codigo_causa,
  COALESCE(c.descripcion, c.codigo)                AS nombre_causa,
  c.tipo                                           AS tipo_causa,
  r.nota                                           AS nota,
  r.estado                                         AS estado,
  r.registrado_por                                 AS registrado_por,
  CONCAT(u.nombres, ' ', u.apellidos)              AS nombre_registrador,
  r.fecha_registro                                 AS fecha_registro
FROM registros_horarios r
JOIN modulos  m   ON m.id_modulo = r.id_modulo
JOIN usuarios u   ON u.id_usuario = r.registrado_por
JOIN jornada_modulo jm ON jm.id_jornada_modulo = r.id_jornada_modulo
-- El lote de la hora; si no quedo foto, el que la jornada tenga ahora.
LEFT JOIN lotes lot ON lot.id_lote = COALESCE(r.id_lote, jm.id_lote)
LEFT JOIN clientes cli ON cli.id_cliente = lot.id_cliente
LEFT JOIN ordenes_produccion o ON o.id_orden_produccion = r.id_orden_produccion
LEFT JOIN causas_desviacion c ON c.id_causa = r.id_causa
-- WEEKDAY() devuelve 0 = lunes, y `jornada_dia` usa 1 = lunes.
LEFT JOIN jornada_dia jd ON jd.dia_semana = WEEKDAY(r.fecha) + 1
LEFT JOIN jornada_franjas jf
       ON jf.id_jornada = jd.id_jornada AND jf.orden_franja = r.hora_jornada
LEFT JOIN jornadas j ON j.id_jornada = jd.id_jornada
-- Los minutos perdidos llegan agregados por registro: las tres columnas
-- del tablero de pared salen del catalogo, no de columnas fijas, y
-- `minutos_otras` recoge cualquier causa que la empresa agregue despues.
LEFT JOIN (
  SELECT
    p.id_registro                                                        AS id_registro,
    SUM(p.minutos)                                                       AS minutos_perdidos,
    SUM(CASE WHEN cd.codigo = 'MAQUINA' THEN p.minutos ELSE 0 END)       AS minutos_maquina,
    SUM(CASE WHEN cd.codigo = 'CALIDAD' THEN p.minutos ELSE 0 END)       AS minutos_calidad,
    SUM(CASE WHEN cd.codigo IN ('MONTAJE', 'INSUMO') THEN p.minutos ELSE 0 END) AS minutos_montaje,
    SUM(CASE WHEN cd.codigo NOT IN ('MAQUINA', 'CALIDAD', 'MONTAJE', 'INSUMO')
             THEN p.minutos ELSE 0 END)                                  AS minutos_otras
  FROM registro_minutos_perdidos p
  JOIN causas_desviacion cd ON cd.id_causa = p.id_causa
  GROUP BY p.id_registro
) perd ON perd.id_registro = r.id_registro
WHERE r.estado <> 'ANULADO';

-- ---------------------------------------------------------------------
-- vw_estado_modulo_dia
--   Un renglon por modulo y dia: lo que ve el jefe de produccion.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_estado_modulo_dia` AS
SELECT
  v.fecha                                          AS fecha,
  v.id_modulo                                      AS id_modulo,
  v.codigo_modulo                                  AS codigo_modulo,
  v.nombre_modulo                                  AS nombre_modulo,
  COUNT(*)                                         AS horas_registradas,
  SUM(v.minutos_franja)                            AS minutos_jornada,
  SUM(v.unidades_producidas)                       AS unidades_producidas,
  SUM(v.unidades_defectuosas)                      AS unidades_defectuosas,
  SUM(v.unidades_conformes)                        AS unidades_conformes,
  ROUND(SUM(v.meta_hora), 2)                       AS meta_dia,
  SUM(v.minutos_disponibles)                       AS minutos_disponibles,
  SUM(v.minutos_ganados)                           AS minutos_ganados,
  ROUND(AVG(v.personas_presentes), 1)              AS promedio_personas,

  -- Minutos ganados sobre minutos puestos. Con un solo SAM en el dia da
  -- exactamente lo mismo que unidades/meta, que es como lo saca el
  -- tablero de pared; con dos lotes en el dia esta es la correcta,
  -- porque pesa cada hora por los minutos que realmente valia.
  ROUND(
    CASE WHEN SUM(v.minutos_disponibles) = 0 THEN 0
         ELSE SUM(v.minutos_ganados) * 100.0 / SUM(v.minutos_disponibles)
    END, 2)                                        AS eficiencia,

  ROUND(
    CASE WHEN SUM(v.unidades_producidas) = 0 THEN 0
         ELSE SUM(v.unidades_defectuosas) * 100.0 / SUM(v.unidades_producidas)
    END, 2)                                        AS porcentaje_defectos,
  ROUND(
    CASE WHEN SUM(v.unidades_producidas) = 0 THEN NULL
         ELSE SUM(v.minutos_disponibles) / SUM(v.unidades_producidas)
    END, 2)                                        AS sam_observado,
  ROUND(
    CASE WHEN SUM(v.minutos_disponibles) = 0 THEN 0
         ELSE SUM(v.unidades_producidas) * 60.0 / SUM(v.minutos_disponibles)
    END, 2)                                        AS prendas_por_hora,

  -- Cierre en pesos del dia: es la fila de totales del tablero.
  ROUND(SUM(v.facturacion_meta), 2)                AS facturacion_meta,
  ROUND(SUM(v.facturacion_real), 2)                AS facturacion_real,
  ROUND(
    CASE WHEN SUM(v.facturacion_meta) = 0 THEN NULL
         ELSE SUM(v.facturacion_real) * 100.0 / SUM(v.facturacion_meta)
    END, 2)                                        AS cumplimiento_facturacion,

  SUM(v.minutos_perdidos)                          AS minutos_perdidos,
  SUM(v.minutos_perdidos_persona)                  AS minutos_perdidos_persona,
  SUM(v.minutos_maquina)                           AS minutos_maquina,
  SUM(v.minutos_calidad)                           AS minutos_calidad,
  SUM(v.minutos_montaje)                           AS minutos_montaje,
  SUM(v.minutos_otras)                             AS minutos_otras
FROM vw_registro_horario v
GROUP BY v.fecha, v.id_modulo, v.codigo_modulo, v.nombre_modulo;

-- ---------------------------------------------------------------------
-- vw_estado_planta_hora
--   La foto de la planta hora por hora. Permite distinguir un problema
--   de un modulo de un problema general de la planta.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_estado_planta_hora` AS
SELECT
  v.fecha                                          AS fecha,
  v.hora_jornada                                   AS hora_jornada,
  MAX(v.etiqueta_franja)                           AS etiqueta_franja,
  MAX(v.minutos_franja)                            AS minutos_franja,
  COUNT(DISTINCT v.id_modulo)                      AS modulos_registrados,
  SUM(v.personas_presentes)                        AS personas_totales,
  SUM(v.unidades_producidas)                       AS unidades_producidas,
  SUM(v.unidades_defectuosas)                      AS unidades_defectuosas,
  ROUND(SUM(v.meta_hora), 2)                       AS meta_hora,
  SUM(v.minutos_disponibles)                       AS minutos_disponibles,
  SUM(v.minutos_ganados)                           AS minutos_ganados,
  SUM(v.minutos_perdidos_persona)                  AS minutos_perdidos_persona,
  ROUND(SUM(v.facturacion_meta), 2)                AS facturacion_meta,
  ROUND(SUM(v.facturacion_real), 2)                AS facturacion_real,
  ROUND(
    CASE WHEN SUM(v.minutos_disponibles) = 0 THEN 0
         ELSE SUM(v.minutos_ganados) * 100.0 / SUM(v.minutos_disponibles)
    END, 2)                                        AS eficiencia
FROM vw_registro_horario v
GROUP BY v.fecha, v.hora_jornada;

-- ---------------------------------------------------------------------
-- vw_avance_orden
--   Estado de cada orden de produccion con su avance real.
--
--   El SAM pactado ahora sale del lote, no de una ficha tecnica: es el
--   mismo dato, en el sitio donde la empresa lo recibe.
--
--   `dias_atraso` no pide nada nuevo: sale de `jornada_modulo`, que ya
--   se llena sola cada dia que la revisadora abre jornada con esa orden.
--   Es la diferencia entre el ultimo dia que HUBO jornada con la orden y
--   la fecha en la que debia estar lista; si sigue trabajandose despues
--   de esa fecha, el numero sube solo, dia a dia, sin que nadie marque
--   nada como "finalizada" ni digite una fecha de cierre.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_avance_orden` AS
SELECT
  o.id_orden_produccion                            AS id_orden_produccion,
  o.numero_orden                                   AS numero_orden,
  o.estado                                         AS estado,
  o.prioridad                                      AS prioridad,
  o.id_lote                                        AS id_lote,
  lot.codigo_lote                                  AS codigo_lote,
  lot.codigo_referencia                            AS codigo_referencia,
  lot.nombre_referencia                            AS nombre_referencia,
  lot.sam_pactado                                  AS sam_pactado,
  lot.numero_pedido                                AS numero_pedido,
  -- Cuando llego el lote a la planta. Es la fecha que se muestra como
  -- "Recepcion" en la orden: `fecha_emision` es solo cuando se digito la
  -- orden en el sistema, y mostrar las dos confundia.
  lot.fecha_recepcion                              AS fecha_recepcion,
  lot.fecha_entrega_programada                     AS fecha_entrega_programada,
  cli.id_cliente                                   AS id_cliente,
  cli.nombre                                       AS nombre_cliente,
  -- El modulo NO es un campo de la orden: es quien la tomo. Queda NULL
  -- mientras la orden esta libre.
  tom.id_modulo                                    AS id_modulo,
  mdl.codigo                                       AS codigo_modulo,
  mdl.nombre                                       AS nombre_modulo,
  CASE WHEN tom.id_modulo IS NULL THEN 'LIBRE' ELSE 'TOMADA' END AS asignacion,
  tom.tomada_el                                    AS tomada_el,
  o.cantidad_programada                            AS cantidad_programada,
  o.eficiencia_esperada                            AS eficiencia_esperada,
  o.personas_entrega                               AS personas_entrega,
  o.personas_aviso_visto                           AS personas_aviso_visto,
  -- Las personas de la ultima jornada con esta orden: si no coinciden con
  -- las de la entrega, German decide si ajusta (ver `lib/plan.js`).
  (SELECT jmu.cantidad_operarias FROM jornada_modulo jmu
    WHERE jmu.id_orden_produccion = o.id_orden_produccion
    ORDER BY jmu.fecha DESC, jmu.id_jornada_modulo DESC LIMIT 1) AS personas_ultima_jornada,
  COALESCE(p.unidades_producidas, 0)               AS unidades_producidas,
  COALESCE(p.unidades_defectuosas, 0)              AS unidades_defectuosas,
  GREATEST(o.cantidad_programada - COALESCE(p.unidades_producidas, 0), 0) AS unidades_restantes,
  ROUND(
    CASE WHEN o.cantidad_programada = 0 THEN 0
         ELSE COALESCE(p.unidades_producidas, 0) * 100.0 / o.cantidad_programada
    END, 2)                                        AS porcentaje_avance,
  COALESCE(p.horas_registradas, 0)                 AS horas_registradas,
  ROUND(
    CASE WHEN COALESCE(p.minutos_disponibles, 0) = 0 THEN 0
         ELSE p.minutos_ganados * 100.0 / p.minutos_disponibles
    END, 2)                                        AS eficiencia,
  ROUND(
    CASE WHEN COALESCE(p.unidades_producidas, 0) = 0 THEN NULL
         ELSE p.minutos_disponibles / p.unidades_producidas
    END, 2)                                        AS sam_observado,
  lot.valor_maquila_unidad                         AS valor_maquila_unidad,
  ROUND(
    CASE WHEN COALESCE(lot.sam_pactado, 0) = 0 THEN NULL
         ELSE lot.valor_maquila_unidad / lot.sam_pactado
    END, 2)                                        AS tarifa_minuto_pactada,
  ROUND(
    CASE WHEN COALESCE(p.unidades_producidas, 0) = 0 OR lot.valor_maquila_unidad IS NULL THEN NULL
         ELSE lot.valor_maquila_unidad / (p.minutos_disponibles / p.unidades_producidas)
    END, 2)                                        AS tarifa_minuto_real,
  o.fecha_emision                                  AS fecha_emision,
  o.fecha_inicio_programada                        AS fecha_inicio_programada,
  o.fecha_fin_programada                           AS fecha_fin_programada,
  o.fecha_inicio_real                              AS fecha_inicio_real,
  o.fecha_fin_real                                 AS fecha_fin_real,
  trab.ultimo_dia_trabajado                        AS ultimo_dia_trabajado,
  CASE WHEN o.fecha_fin_programada IS NULL OR trab.ultimo_dia_trabajado IS NULL THEN NULL
       ELSE GREATEST(DATEDIFF(trab.ultimo_dia_trabajado, o.fecha_fin_programada), 0)
  END                                               AS dias_atraso,
  o.creado_por                                     AS creado_por,
  CONCAT(usr.nombres, ' ', usr.apellidos)          AS nombre_creador,
  o.observaciones                                  AS observaciones
FROM ordenes_produccion o
JOIN lotes    lot ON lot.id_lote = o.id_lote
JOIN clientes cli ON cli.id_cliente = lot.id_cliente
JOIN usuarios usr ON usr.id_usuario = o.creado_por
-- Quien la tomo. La orden nace libre y la toma el modulo que abre su
-- jornada con ella; desde ese momento ningun otro puede tomarla, y eso
-- lo valida el backend al abrir la jornada.
--
-- MIN() es un desempate defensivo: si por lo que sea quedaran dos
-- modulos sobre la misma orden, la vista escoge uno y no duplica la fila
-- de la orden, que es lo que romperia los listados.
LEFT JOIN (
  SELECT id_orden_produccion,
         MIN(id_modulo)        AS id_modulo,
         MIN(fecha_apertura)   AS tomada_el
  FROM jornada_modulo
  WHERE id_orden_produccion IS NOT NULL
  GROUP BY id_orden_produccion
) tom ON tom.id_orden_produccion = o.id_orden_produccion
LEFT JOIN modulos mdl ON mdl.id_modulo = tom.id_modulo
-- El ultimo dia que un modulo abrio jornada con esta orden. No es
-- cuando se PRODUJO por ultima vez sino cuando se TRABAJO: un dia sin
-- unidades (montaje, incidencia) igual cuenta como dia de atraso si la
-- orden ya se paso de su fecha.
LEFT JOIN (
  SELECT id_orden_produccion, MAX(fecha) AS ultimo_dia_trabajado
  FROM jornada_modulo
  WHERE id_orden_produccion IS NOT NULL
  GROUP BY id_orden_produccion
) trab ON trab.id_orden_produccion = o.id_orden_produccion
LEFT JOIN (
  SELECT
    id_orden_produccion,
    COUNT(*)                            AS horas_registradas,
    SUM(unidades_producidas)            AS unidades_producidas,
    SUM(unidades_defectuosas)           AS unidades_defectuosas,
    -- Minutos-persona reales de cada franja. Antes decia
    -- `personas_presentes * 60`, que inflaba la franja de 40 y hacia
    -- ver la orden menos eficiente de lo que fue.
    SUM(personas_presentes * minutos_franja)             AS minutos_disponibles,
    SUM(unidades_producidas * COALESCE(sam_aplicado, 0)) AS minutos_ganados
  FROM registros_horarios
  WHERE estado <> 'ANULADO' AND id_orden_produccion IS NOT NULL
  GROUP BY id_orden_produccion
) p ON p.id_orden_produccion = o.id_orden_produccion;

-- ---------------------------------------------------------------------
-- vw_perdidas_por_causa
--   Pareto del tiempo perdido: cuantos minutos se fueron por cada
--   incidencia, y cuanto costaron.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_perdidas_por_causa` AS
SELECT
  v.fecha                                          AS fecha,
  v.id_modulo                                      AS id_modulo,
  v.codigo_modulo                                  AS codigo_modulo,
  cd.id_causa                                      AS id_causa,
  cd.codigo                                        AS codigo_causa,
  COALESCE(cd.descripcion, cd.codigo)              AS nombre_causa,
  cd.tipo                                          AS tipo_causa,
  resp.nombre                                      AS responsable,
  COUNT(*)                                         AS horas_afectadas,

  -- Minutos de modulo: lo que la digitadora anoto en el tablero.
  SUM(p.minutos)                                   AS minutos_modulo,

  -- Minutos-persona: la unidad comparable contra la capacidad. Es la
  -- columna "Total Minutos" del tablero, (maquina+calidad+montaje) x
  -- personas. Se llama `minutos_perdidos` porque es la que manda al
  -- Pareto y es la que cuesta plata.
  SUM(p.minutos * v.personas_presentes)            AS minutos_perdidos,

  -- Lo que esos minutos habrian producido y facturado al SAM y al
  -- precio que corria en esa hora.
  ROUND(SUM(
    CASE WHEN COALESCE(v.sam_aplicado, 0) = 0 THEN 0
         ELSE (p.minutos * v.personas_presentes) / v.sam_aplicado
    END), 2)                                       AS unidades_no_producidas,
  ROUND(SUM(
    CASE WHEN COALESCE(v.sam_aplicado, 0) = 0 THEN 0
         ELSE (p.minutos * v.personas_presentes) / v.sam_aplicado
              * COALESCE(v.precio_aplicado, 0)
    END), 2)                                       AS facturacion_no_realizada
FROM registro_minutos_perdidos p
JOIN vw_registro_horario v ON v.id_registro = p.id_registro
JOIN causas_desviacion cd  ON cd.id_causa = p.id_causa
LEFT JOIN responsables resp ON resp.id_responsable = cd.id_responsable
GROUP BY v.fecha, v.id_modulo, v.codigo_modulo,
         cd.id_causa, cd.codigo, cd.descripcion, cd.tipo, resp.nombre;

-- ---------------------------------------------------------------------
-- vw_tablero_modulo_dia
--   El tablero de pared de un modulo, franja por franja: es la hoja que
--   la empresa llena a mano, ya cuadrada.
--
--   Lo que aporta sobre `vw_registro_horario` son los acumulados: la
--   digitadora no quiere saber solo como le fue en la hora, quiere
--   saber como va el dia mientras todavia puede reaccionar. En la hoja
--   de calculo eso es una formula distinta en cada fila, que crece
--   sola y que nadie revisa; aqui es una ventana.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_tablero_modulo_dia` AS
SELECT
  v.fecha                                          AS fecha,
  v.id_modulo                                      AS id_modulo,
  v.codigo_modulo                                  AS codigo_modulo,
  v.hora_jornada                                   AS hora_jornada,
  v.etiqueta_franja                                AS etiqueta_franja,
  v.minutos_franja                                 AS minutos_franja,
  v.personas_presentes                             AS personas_presentes,
  v.sam_aplicado                                   AS sam_aplicado,
  v.precio_aplicado                                AS precio_aplicado,
  v.meta_hora                                      AS meta_hora,
  v.unidades_producidas                            AS unidades_producidas,
  v.eficiencia                                     AS eficiencia,

  ROUND(SUM(v.meta_hora) OVER dia, 2)              AS meta_acumulada,
  SUM(v.unidades_producidas) OVER dia              AS unidades_acumuladas,
  ROUND(
    CASE WHEN SUM(v.minutos_disponibles) OVER dia = 0 THEN 0
         ELSE SUM(v.minutos_ganados) OVER dia * 100.0
              / SUM(v.minutos_disponibles) OVER dia
    END, 2)                                        AS eficiencia_acumulada,

  v.facturacion_meta                               AS facturacion_meta,
  v.facturacion_real                               AS facturacion_real,
  v.cumplimiento_facturacion                       AS cumplimiento_facturacion,
  ROUND(SUM(v.facturacion_meta) OVER dia, 2)       AS facturacion_meta_acumulada,
  ROUND(SUM(v.facturacion_real) OVER dia, 2)       AS facturacion_real_acumulada,

  v.minutos_maquina                                AS minutos_maquina,
  v.minutos_calidad                                AS minutos_calidad,
  v.minutos_montaje                                AS minutos_montaje,
  v.minutos_otras                                  AS minutos_otras,
  v.minutos_perdidos                               AS minutos_perdidos,
  v.minutos_perdidos_persona                       AS minutos_perdidos_persona,

  v.id_causa                                       AS id_causa,
  v.nombre_causa                                   AS nombre_causa,
  v.nota                                           AS nota,
  v.numero_orden                                   AS numero_orden,
  v.codigo_lote                                    AS codigo_lote,
  v.codigo_referencia                              AS codigo_referencia,
  v.nombre_referencia                              AS nombre_referencia,
  v.nombre_cliente                                 AS nombre_cliente
FROM vw_registro_horario v
WINDOW dia AS (PARTITION BY v.id_modulo, v.fecha ORDER BY v.hora_jornada);

-- ---------------------------------------------------------------------
-- vw_curva_arranque
--   Eficiencia hora a hora desde que la orden arranco. Muestra cuanto
--   tarda un modulo en llegar a regimen con un lote nuevo.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_curva_arranque` AS
SELECT
  v.id_orden_produccion                            AS id_orden_produccion,
  v.numero_orden                                   AS numero_orden,
  v.codigo_referencia                              AS codigo_referencia,
  v.codigo_modulo                                  AS codigo_modulo,
  ROW_NUMBER() OVER (
    PARTITION BY v.id_orden_produccion
    ORDER BY v.fecha, v.hora_jornada
  )                                                AS hora_desde_inicio,
  v.fecha                                          AS fecha,
  v.hora_jornada                                   AS hora_jornada,
  v.unidades_producidas                            AS unidades_producidas,
  v.eficiencia                                     AS eficiencia,
  v.codigo_causa                                   AS codigo_causa
FROM vw_registro_horario v
WHERE v.id_orden_produccion IS NOT NULL;

-- ---------------------------------------------------------------------
-- vw_productividad_operario
--   Produccion ATRIBUIDA a cada operaria: el modulo se mide completo, y
--   su produccion se reparte entre las personas que estuvieron ese dia.
--   No es una medicion individual, es una atribucion proporcional.
--
--   Sale de la nomina de la jornada, que es una lista cerrada del dia.
--   Antes salia de `asignaciones_modulo`, con rangos de fechas abiertos:
--   una asignacion sin fecha de fin atribuia produccion para siempre,
--   incluso a quien ya no estaba en ese modulo.
--
--   Las operarias anonimas no aparecen: cuentan para los minutos
--   disponibles del modulo, pero no hay a quien atribuirles nada.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW `vw_productividad_operario` AS
SELECT
  v.fecha                                          AS fecha,
  jo.id_operario                                   AS id_operario,
  op.codigo_operario                               AS codigo_operario,
  CONCAT(op.nombres, ' ', op.apellidos)            AS nombre_operario,
  op.cargo                                         AS cargo,
  v.id_modulo                                      AS id_modulo,
  v.codigo_modulo                                  AS codigo_modulo,
  COUNT(*)                                         AS horas_participadas,
  ROUND(SUM(v.unidades_producidas / NULLIF(v.personas_presentes, 0)), 2) AS unidades_atribuidas,
  ROUND(AVG(v.eficiencia), 2)                      AS eficiencia_promedio
FROM vw_registro_horario v
JOIN jornada_operaria jo ON jo.id_jornada_modulo = v.id_jornada_modulo
JOIN operarios op ON op.id_operario = jo.id_operario
WHERE v.personas_presentes > 0
GROUP BY v.fecha, jo.id_operario, op.codigo_operario, op.nombres, op.apellidos,
         op.cargo, v.id_modulo, v.codigo_modulo;

SET FOREIGN_KEY_CHECKS = @OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS = @OLD_UNIQUE_CHECKS;
SET SQL_MODE = @OLD_SQL_MODE;
