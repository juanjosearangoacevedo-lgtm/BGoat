# BGoat — Modelo de datos

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Fuente:** `database/01_schema_bgoat.sql` (commit `73e59e5`)

Este documento describe la base de datos de BGoat: MySQL 8, con 27 tablas, 9 vistas y 202 columnas.
Los tipos, los valores por defecto y las llaves se tomaron del esquema; si el esquema cambia, este
documento se vuelve a generar.

Qué pantalla usa cada tabla está en
[`../database/04_mapeo_frontend_bd.md`](../database/04_mapeo_frontend_bd.md).

---

## 1. Cómo se organiza

| Grupo | Tablas |
| --- | --- |
| Seguridad y acceso | `roles`, `permisos`, `rol_permiso`, `usuarios`, `recuperacion_claves`, `sesiones_acceso` |
| Catálogos de planta | `clientes`, `modulos`, `operarios`, `tallas`, `colores`, `tipos_prenda`, `responsables`, `causas_desviacion`, `dias_no_laborales` |
| Horario de la planta | `jornadas`, `jornada_franjas`, `jornada_dia` |
| Producto y programación | `lotes`, `lote_detalle_talla_color`, `ordenes_produccion` |
| Operación diaria | `jornada_modulo`, `jornada_operaria`, `registros_horarios`, `registro_detalle_talla_color`, `registro_minutos_perdidos` |
| Control interno | `migraciones` |

Tres ideas explican casi todo el modelo:

1. **El lote es la única entidad del producto.** Trae el pedido, la referencia, el SAM, el valor de
   maquila y la ficha técnica. La orden solo lo programa.
2. **La jornada une al módulo con su lote cada día.** `jornada_modulo` dice qué lote corre un módulo,
   con cuántas operarias, y qué orden tomó.
3. **El registro horario es el dato del que sale todo.** Cada fila de `registros_horarios` es un
   módulo en una franja; las vistas calculan sobre ella la meta, el cumplimiento y la facturación.

---

## 2. Diagrama entidad-relación

### Producción

```mermaid
erDiagram
    clientes ||--o{ lotes : "id_cliente"
    tipos_prenda |o--o{ lotes : "id_tipo_prenda"
    lotes ||--o{ lote_detalle_talla_color : "id_lote"
    tallas |o--o{ lote_detalle_talla_color : "id_talla"
    colores |o--o{ lote_detalle_talla_color : "id_color"
    lotes ||--o{ ordenes_produccion : "id_lote"
    modulos ||--o{ jornada_modulo : "id_modulo"
    lotes ||--o{ jornada_modulo : "id_lote"
    ordenes_produccion |o--o{ jornada_modulo : "id_orden_produccion"
    jornada_modulo ||--o{ jornada_operaria : "id_jornada_modulo"
    operarios |o--o{ jornada_operaria : "id_operario"
    jornada_modulo ||--o{ registros_horarios : "id_jornada_modulo"
    modulos ||--o{ registros_horarios : "id_modulo"
    lotes |o--o{ registros_horarios : "id_lote"
    ordenes_produccion |o--o{ registros_horarios : "id_orden_produccion"
    causas_desviacion |o--o{ registros_horarios : "id_causa"
    registros_horarios ||--o{ registro_detalle_talla_color : "id_registro"
    tallas |o--o{ registro_detalle_talla_color : "id_talla"
    colores |o--o{ registro_detalle_talla_color : "id_color"
    registros_horarios ||--o{ registro_minutos_perdidos : "id_registro"
    causas_desviacion ||--o{ registro_minutos_perdidos : "id_causa"
    responsables |o--o{ causas_desviacion : "id_responsable"
```

### Seguridad y horario

```mermaid
erDiagram
    permisos ||--o{ rol_permiso : "id_permiso"
    roles ||--o{ rol_permiso : "id_rol"
    roles ||--o{ usuarios : "id_rol"
    usuarios ||--o{ recuperacion_claves : "id_usuario"
    usuarios |o--o{ sesiones_acceso : "id_usuario"
    jornadas ||--o{ jornada_franjas : "id_jornada"
    jornadas ||--o{ jornada_dia : "id_jornada"
```

Las tablas de producción también guardan el usuario que hizo cada acción (`creado_por`,
`abierta_por`, `registrado_por`); esas relaciones con `usuarios` se omiten del primer diagrama para
que se pueda leer. `dias_no_laborales` y `migraciones` no se relacionan con ninguna tabla.

---

## 3. Diccionario de datos

En la columna **Nulo**, "Sí" indica que el dato puede quedar vacío.

### Seguridad y acceso

#### `roles`

Los roles del sistema. La instalación crea Administrador, Digitadora y Operario.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_rol` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(60) | No |  | Nombre del rol; es único |
| `descripcion` | VARCHAR(255) | Sí |  | Descripción |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |
| `fecha_creacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se creó el registro |
| `fecha_actualizacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se modificó por última vez |

#### `permisos`

El catálogo de permisos: una fila por cada combinación de módulo y acción.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_permiso` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(100) | No |  | Identificador del permiso, de la forma `modulo.accion` |
| `modulo` | VARCHAR(80) | No |  | Módulo que protege: Panel, Jornada, Captura, Lotes... |
| `accion` | ENUM | No | `VER` | Acción permitida |
| `descripcion` | VARCHAR(255) | Sí |  | Descripción |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

- Único: la combinación de `modulo`, `accion`.

#### `rol_permiso`

Qué permisos tiene cada rol.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_rol` **(PK)** | BIGINT | No |  | Referencia a `roles` |
| `id_permiso` **(PK)** | BIGINT | No |  | Referencia a `permisos` |
| `fecha_asignacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se concedió el permiso |

- Llave primaria compuesta: `id_rol`, `id_permiso`.
- `id_permiso` → `permisos.id_permiso`.
- `id_rol` → `roles.id_rol`.

#### `usuarios`

Las cuentas que ingresan al sistema.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_usuario` **(PK)** | BIGINT | No |  | Identificador |
| `id_rol` | BIGINT | No |  | Rol del usuario |
| `tipo_documento` | ENUM | No | `CC` | Tipo de documento de identidad |
| `numero_documento` | VARCHAR(30) | No |  | Número de documento |
| `nombres` | VARCHAR(100) | No |  | Nombres |
| `apellidos` | VARCHAR(100) | No |  | Apellidos |
| `correo` | VARCHAR(150) | No |  | Correo con el que ingresa; es único |
| `telefono` | VARCHAR(30) | Sí |  | Teléfono |
| `clave_hash` | VARCHAR(255) | No |  | Contraseña cifrada con bcrypt |
| `estado` | ENUM | No | `ACTIVO` | ACTIVO, INACTIVO o BLOQUEADO |
| `intentos_fallidos` | SMALLINT | No | `0` | Intentos fallidos seguidos; los administra la API |
| `bloqueado_hasta` | DATETIME | Sí |  | Hasta cuándo dura el bloqueo temporal |
| `ultimo_acceso` | DATETIME | Sí |  | Último ingreso exitoso |
| `fecha_creacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se creó el registro |
| `fecha_actualizacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se modificó por última vez |

- Único: la combinación de `tipo_documento`, `numero_documento`.
- `id_rol` → `roles.id_rol`.

#### `recuperacion_claves`

Las solicitudes para restablecer la contraseña. El token se guarda como hash.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_recuperacion` **(PK)** | BIGINT | No |  | Identificador |
| `id_usuario` | BIGINT | No |  | Quién pidió restablecer la contraseña |
| `token_hash` | VARCHAR(255) | No |  | Hash del token enviado por correo |
| `fecha_solicitud` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se pidió |
| `fecha_expiracion` | DATETIME | No |  | Hasta cuándo sirve el enlace |
| `fecha_uso` | DATETIME | Sí |  | Cuándo se usó |
| `estado` | ENUM | No | `PENDIENTE` | PENDIENTE, USADO, EXPIRADO o ANULADO |

- `id_usuario` → `usuarios.id_usuario`.

#### `sesiones_acceso`

Auditoría de accesos: ingresos, fallos, salidas y bloqueos.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_sesion` **(PK)** | BIGINT | No |  | Identificador |
| `id_usuario` | BIGINT | Sí |  | Usuario del evento; vacío si el correo no existe |
| `correo_intento` | VARCHAR(150) | No |  | Correo con el que se intentó ingresar |
| `evento` | ENUM | No |  | Qué pasó: ingreso, fallo, salida, bloqueo, desbloqueo o cambio de clave |
| `direccion_ip` | VARCHAR(45) | Sí |  | Dirección desde la que se hizo la petición |
| `agente_usuario` | VARCHAR(255) | Sí |  | Navegador o aplicación |
| `detalle` | VARCHAR(255) | Sí |  | Detalle del evento |
| `fecha_evento` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo ocurrió |

- `id_usuario` → `usuarios.id_usuario`; queda vacío si se borra el registro referido.

### Catálogos de planta

#### `clientes`

Para quién se confecciona. Cliente y marca son una sola entidad.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_cliente` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(120) | No |  | Como la planta nombra al cliente, casi siempre la marca; es único |
| `descripcion` | VARCHAR(255) | Sí |  | Descripción |
| `razon_social` | VARCHAR(160) | Sí |  | Razón social |
| `tipo_documento` | ENUM | No | `NIT` | Tipo de documento de identidad |
| `numero_documento` | VARCHAR(30) | Sí |  | NIT o documento; no es único: un cliente con varias marcas son varias filas |
| `telefono` | VARCHAR(30) | Sí |  | Teléfono |
| `correo` | VARCHAR(150) | Sí |  | Correo electrónico |
| `direccion` | VARCHAR(200) | Sí |  | Dirección |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |
| `fecha_creacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se creó el registro |

#### `modulos`

Los módulos de confección de la planta.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_modulo` **(PK)** | BIGINT | No |  | Identificador |
| `codigo` | VARCHAR(30) | No |  | Código corto del módulo; es único |
| `nombre` | VARCHAR(100) | No |  | Nombre |
| `ubicacion` | VARCHAR(150) | Sí |  | Ubicación dentro de la planta |
| `capacidad_operarios` | SMALLINT | No | `1` | Puestos del módulo: el tope al armar la jornada |
| `umbral_cumplimiento` | DECIMAL(5,2) | No | `85.00` | Porcentaje de cumplimiento bajo el cual se exige la incidencia |
| `orden_visual` | SMALLINT | No | `1` | Posición en que se muestra en las listas |
| `estado` | ENUM | No | `ACTIVO` | ACTIVO, INACTIVO o MANTENIMIENTO |
| `observaciones` | VARCHAR(500) | Sí |  | Notas libres |

#### `operarios`

El personal de planta. Es el catálogo del que se escoge a quién nombrar en una jornada.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_operario` **(PK)** | BIGINT | No |  | Identificador |
| `id_usuario` | BIGINT | Sí |  | Cuenta de usuario de la persona, si tiene |
| `codigo_operario` | VARCHAR(30) | No |  | Código interno; es único |
| `tipo_documento` | ENUM | No | `CC` | Tipo de documento de identidad |
| `numero_documento` | VARCHAR(30) | No |  | Número de documento |
| `nombres` | VARCHAR(100) | No |  | Nombres |
| `apellidos` | VARCHAR(100) | No |  | Apellidos |
| `telefono` | VARCHAR(30) | Sí |  | Teléfono |
| `correo` | VARCHAR(150) | Sí |  | Correo electrónico |
| `fecha_ingreso` | DATE | No |  | Fecha de ingreso a la empresa |
| `cargo` | ENUM | No | `OPERARIO` | OPERARIO, MECANICO u OTRO |
| `estado` | ENUM | No | `ACTIVO` | ACTIVO, INACTIVO o RETIRADO |

- Único: la combinación de `tipo_documento`, `numero_documento`.
- `id_usuario` → `usuarios.id_usuario`; queda vacío si se borra el registro referido.

#### `tallas`

Tallas que se usan en el desglose del lote y en la captura.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_talla` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(20) | No |  | Nombre de la talla; es único |
| `orden_visual` | SMALLINT | No | `1` | Posición en que se muestra en las listas |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

#### `colores`

Colores que se usan en el desglose del lote y en la captura.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_color` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(50) | No |  | Nombre del color; es único |
| `codigo_hex` | CHAR(7) | Sí |  | Código del color para mostrarlo en pantalla |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

#### `tipos_prenda`

Tipos de prenda. Se escogen dentro del formulario del lote.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_tipo_prenda` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(80) | No |  | Nombre del tipo de prenda; es único |
| `descripcion` | VARCHAR(255) | Sí |  | Descripción |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

#### `responsables`

Quién responde por una incidencia (Producción, Mantenimiento, Comercial...).

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_responsable` **(PK)** | BIGINT | No |  | Identificador |
| `nombre` | VARCHAR(80) | No |  | Nombre del responsable; es único |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

#### `causas_desviacion`

El catálogo de incidencias: los motivos por los que una franja no alcanza la meta.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_causa` **(PK)** | BIGINT | No |  | Identificador |
| `codigo` | VARCHAR(100) | No |  | El nombre de la incidencia; es único |
| `descripcion` | VARCHAR(255) | Sí |  | Explicación larga, opcional |
| `tipo` | ENUM | No | `INTERNA` | PLANEADA, INTERNA (de la empresa) o EXTERNA (del cliente) |
| `id_responsable` | BIGINT | Sí |  | Quién responde por esta incidencia |
| `requiere_nota` | TINYINT(1) | No | `0` | Si es 1, la captura exige una explicación escrita |
| `orden_visual` | SMALLINT | No | `1` | Posición en que se muestra en las listas |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

- `id_responsable` → `responsables.id_responsable`.

#### `dias_no_laborales`

Festivos y cierres. Se descuentan al calcular la fecha de entrega de una orden.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `fecha` **(PK)** | DATE | No |  | El día que no se trabaja; es la llave |
| `descripcion` | VARCHAR(100) | Sí |  | Motivo: festivo, cierre... |

### Horario de la planta

#### `jornadas`

Los horarios de la planta. Ojo con el nombre: el día de trabajo de un módulo es `jornada_modulo`.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_jornada` **(PK)** | BIGINT | No |  | Identificador |
| `codigo` | VARCHAR(30) | No |  | Código del horario, por ejemplo `MAR_VIE` o `SABADO` |
| `nombre` | VARCHAR(100) | No |  | Nombre del horario |
| `estado` | ENUM | No | `ACTIVO` | Estado del registro |

#### `jornada_franjas`

Las franjas de cada horario, con su duración real. Cada franja es una columna de la rejilla de captura.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_franja` **(PK)** | BIGINT | No |  | Identificador |
| `id_jornada` | BIGINT | No |  | Horario al que pertenece la franja |
| `orden_franja` | TINYINT | No |  | Número de la franja dentro del día |
| `hora_inicio` | TIME | No |  | Hora en que empieza |
| `hora_fin` | TIME | No |  | Hora en que termina |
| `minutos` | SMALLINT | No |  | Duración real; es el dato que fija la meta |
| `etiqueta` | VARCHAR(40) | No |  | Texto que se muestra en la rejilla |

- Único: la combinación de `id_jornada`, `orden_franja`.
- `id_jornada` → `jornadas.id_jornada`.

#### `jornada_dia`

Qué horario rige cada día de la semana. Un día sin fila no se trabaja.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `dia_semana` **(PK)** | TINYINT | No |  | Día de la semana: 1 es lunes y 7 es domingo |
| `id_jornada` | BIGINT | No |  | Horario que rige ese día |

- `id_jornada` → `jornadas.id_jornada`.

### Producto y programación

#### `lotes`

El trabajo que entrega el cliente. Reúne el pedido, la referencia, el SAM, el valor de maquila y la ficha técnica.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_lote` **(PK)** | BIGINT | No |  | Identificador |
| `codigo_lote` | VARCHAR(50) | No |  | Consecutivo del año que asigna el sistema (`LT-2026-0001`); es único |
| `numero_pedido` | VARCHAR(50) | Sí |  | Número de pedido del cliente, en mayúsculas; es único |
| `id_cliente` | BIGINT | No |  | Cliente dueño del lote |
| `codigo_referencia` | VARCHAR(50) | Sí |  | Código de la referencia, en mayúsculas |
| `nombre_referencia` | VARCHAR(120) | Sí |  | Nombre de la referencia |
| `id_tipo_prenda` | BIGINT | Sí |  | Tipo de prenda |
| `sam_pactado` | DECIMAL(10,2) | Sí |  | Minutos por prenda que paga el cliente; con él se calcula la meta |
| `valor_maquila_unidad` | DECIMAL(14,2) | Sí |  | Lo que paga el cliente por prenda; con él se calcula la facturación |
| `ruta_imagen` | VARCHAR(500) | Sí |  | Foto de la ficha técnica; la escribe la API al subir el archivo |
| `ruta_documento_pdf` | VARCHAR(500) | Sí |  | PDF de la ficha técnica; lo escribe la API al subir el archivo |
| `fecha_recepcion` | DATE | No |  | Día en que el cliente entregó el lote; define la prioridad de su orden |
| `fecha_entrega_programada` | DATE | Sí |  | Fecha de entrega; la escribe el plan de producción |
| `cantidad_programada` | INT | No | `0` | Unidades del lote; es la suma del desglose |
| `cantidad_recibida` | INT | No | `0` | Unidades recibidas; igual a la suma del desglose |
| `observaciones` | VARCHAR(500) | Sí |  | Notas libres |
| `estado` | ENUM | No | `PENDIENTE` | PENDIENTE, EN_PROCESO o FINALIZADO; lo mueve el sistema |
| `activo` | TINYINT(1) | No | `1` | 1 si el lote se sigue ofreciendo; 0 si se desactivó |
| `fecha_creacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se creó el registro |

- `id_cliente` → `clientes.id_cliente`.
- `id_tipo_prenda` → `tipos_prenda.id_tipo_prenda`.

#### `lote_detalle_talla_color`

El desglose del lote por talla y color. Su suma es la cantidad del lote.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_detalle` **(PK)** | BIGINT | No |  | Identificador |
| `id_lote` | BIGINT | No |  | Lote al que pertenece la fila |
| `id_talla` | BIGINT | Sí |  | Talla |
| `id_color` | BIGINT | Sí |  | Color |
| `cantidad` | INT | Sí |  | Unidades de esa talla y color |

- Único: la combinación de `id_lote`, `id_talla`, `id_color`.
- `id_lote` → `lotes.id_lote`.
- `id_talla` → `tallas.id_talla`.
- `id_color` → `colores.id_color`.

#### `ordenes_produccion`

El compromiso de producir un lote: prioridad, inicio y entrega. No nombra módulo.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_orden_produccion` **(PK)** | BIGINT | No |  | Identificador |
| `numero_orden` | VARCHAR(50) | No |  | Consecutivo que asigna el sistema; es único |
| `id_lote` | BIGINT | No |  | Lote que programa la orden |
| `fecha_emision` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se creó la orden |
| `fecha_inicio_programada` | DATE | Sí |  | Inicio: el día de la primera jornada con la orden |
| `fecha_fin_programada` | DATE | Sí |  | Entrega calculada; queda fija |
| `fecha_inicio_real` | DATE | Sí |  | Día del primer registro de producción |
| `fecha_fin_real` | DATE | Sí |  | Día en que se completó la cantidad |
| `cantidad_programada` | INT | No |  | Unidades a producir; se copia del lote |
| `eficiencia_esperada` | DECIMAL(5,2) | Sí |  | Supuesto de planeación con el que se estima la entrega |
| `personas_entrega` | SMALLINT | Sí |  | Con cuántas personas se calculó la entrega |
| `personas_aviso_visto` | SMALLINT | Sí |  | Personas para las que ya se decidió dejar la entrega como está |
| `prioridad` | INT | No | `1` | Posición en la cola; la asigna el sistema |
| `estado` | ENUM | No | `PENDIENTE` | PENDIENTE, EN_PROCESO o FINALIZADO; lo mueve el sistema |
| `observaciones` | VARCHAR(500) | Sí |  | Notas libres |
| `creado_por` | BIGINT | No |  | Usuario que creó la orden |

- `creado_por` → `usuarios.id_usuario`.
- `id_lote` → `lotes.id_lote`.

### Operación diaria

#### `jornada_modulo`

El día de trabajo de un módulo: qué lote corre, con cuántas operarias y qué orden tomó.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_jornada_modulo` **(PK)** | BIGINT | No |  | Identificador |
| `id_modulo` | BIGINT | No |  | Módulo que trabaja |
| `fecha` | DATE | No |  | Día de la jornada |
| `id_lote` | BIGINT | No |  | Lote que corre el módulo ese día |
| `id_orden_produccion` | BIGINT | Sí |  | Orden que tomó el módulo; puede quedar vacía |
| `cantidad_operarias` | SMALLINT | No | `0` | Operarias al abrir la jornada; valor inicial de cada franja |
| `estado` | ENUM | No | `ABIERTA` | ABIERTA o CERRADA |
| `abierta_por` | BIGINT | No |  | Usuario que abrió la jornada |
| `fecha_apertura` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se abrió |
| `fecha_cierre` | DATETIME | Sí |  | Cuándo se cerró |
| `observaciones` | VARCHAR(500) | Sí |  | Notas libres |

- Único: la combinación de `id_modulo`, `fecha`.
- `id_modulo` → `modulos.id_modulo`.
- `id_lote` → `lotes.id_lote`.
- `id_orden_produccion` → `ordenes_produccion.id_orden_produccion`; queda vacío si se borra el registro referido.
- `abierta_por` → `usuarios.id_usuario`.

#### `jornada_operaria`

La nómina del módulo ese día: una fila por puesto.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_jornada_operaria` **(PK)** | BIGINT | No |  | Identificador |
| `id_jornada_modulo` | BIGINT | No |  | Jornada a la que pertenece el puesto |
| `numero` | SMALLINT | No |  | Número del puesto, de 1 a la cantidad de operarias |
| `id_operario` | BIGINT | Sí |  | Operaria del puesto; vacío es una operaria anónima |

- Único: la combinación de `id_jornada_modulo`, `numero`.
- Único: la combinación de `id_jornada_modulo`, `id_operario`.
- `id_jornada_modulo` → `jornada_modulo.id_jornada_modulo`.
- `id_operario` → `operarios.id_operario`; queda vacío si se borra el registro referido.

#### `registros_horarios`

El centro del sistema: una fila es un módulo en una franja de un día.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_registro` **(PK)** | BIGINT | No |  | Identificador |
| `id_jornada_modulo` | BIGINT | No |  | Jornada dentro de la cual se registró |
| `id_modulo` | BIGINT | No |  | Módulo |
| `fecha` | DATE | No |  | Día |
| `hora_jornada` | TINYINT | No |  | Número de la franja |
| `minutos_franja` | SMALLINT | No | `60` | Copia de la duración de la franja al capturar |
| `id_lote` | BIGINT | Sí |  | Copia del lote que se estaba produciendo |
| `id_orden_produccion` | BIGINT | Sí |  | Copia de la orden que se estaba produciendo |
| `personas_presentes` | SMALLINT | No | `0` | Personas que trabajaron en esa franja; fija la meta |
| `unidades_producidas` | INT | No | `0` | Unidades buenas; es la suma del reparto por talla y color |
| `unidades_defectuosas` | INT | No | `0` | Unidades defectuosas de la franja |
| `sam_aplicado` | DECIMAL(10,2) | Sí |  | Copia del SAM del lote al capturar |
| `precio_aplicado` | DECIMAL(14,2) | Sí |  | Copia del valor de maquila al capturar |
| `id_causa` | BIGINT | Sí |  | Incidencia principal, obligatoria bajo el umbral |
| `nota` | VARCHAR(300) | Sí |  | Explicación de la incidencia |
| `registrado_por` | BIGINT | No |  | Usuario que registró |
| `fecha_registro` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se registró |
| `fecha_actualizacion` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se modificó por última vez |
| `estado` | ENUM | No | `REGISTRADO` | REGISTRADO, VALIDADO o ANULADO |

- Único: la combinación de `id_modulo`, `fecha`, `hora_jornada`.
- `id_jornada_modulo` → `jornada_modulo.id_jornada_modulo`.
- `id_modulo` → `modulos.id_modulo`.
- `id_lote` → `lotes.id_lote`; queda vacío si se borra el registro referido.
- `id_orden_produccion` → `ordenes_produccion.id_orden_produccion`; queda vacío si se borra el registro referido.
- `id_causa` → `causas_desviacion.id_causa`; queda vacío si se borra el registro referido.
- `registrado_por` → `usuarios.id_usuario`.

#### `registro_detalle_talla_color`

El reparto por talla y color de las unidades buenas de un registro horario.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_detalle` **(PK)** | BIGINT | No |  | Identificador |
| `id_registro` | BIGINT | No |  | Registro horario al que pertenece |
| `id_talla` | BIGINT | Sí |  | Talla |
| `id_color` | BIGINT | Sí |  | Color |
| `cantidad` | INT | No |  | Unidades buenas de esa talla y color |

- Único: la combinación de `id_registro`, `id_talla`, `id_color`.
- `id_registro` → `registros_horarios.id_registro`.
- `id_talla` → `tallas.id_talla`.
- `id_color` → `colores.id_color`.

#### `registro_minutos_perdidos`

Las paradas de un registro horario, cada una con su causa y su duración.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `id_perdida` **(PK)** | BIGINT | No |  | Identificador |
| `id_registro` | BIGINT | No |  | Registro horario al que pertenece la parada |
| `id_causa` | BIGINT | No |  | Causa de la parada |
| `hora_desde` | TIME | Sí |  | Hora en que empezó la parada |
| `hora_hasta` | TIME | Sí |  | Hora en que terminó |
| `minutos` | SMALLINT | No |  | Duración de la parada, en minutos de módulo |

- `id_registro` → `registros_horarios.id_registro`.
- `id_causa` → `causas_desviacion.id_causa`.

### Control interno

#### `migraciones`

Deja constancia de las migraciones que ya se aplicaron, para que no corran dos veces.

| Columna | Tipo | Nulo | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `clave` **(PK)** | VARCHAR(80) | No |  | Identificador de la migración |
| `aplicada` | DATETIME | No | `CURRENT_TIMESTAMP` | Cuándo se aplicó |

---

## 4. Vistas

Las vistas hacen todos los cálculos. El panel y la app leen sus resultados; no recalculan.

| Vista | Responde a |
| --- | --- |
| `vw_horario_jornada` | Cuánto dura un día de planta: suma las franjas de cada horario |
| `vw_registro_horario` | Cada registro con su meta, cumplimiento, eficiencia, SAM observado y facturación ya calculados. Es la base de las demás |
| `vw_estado_modulo_dia` | Cómo le fue a cada módulo en un día |
| `vw_estado_planta_hora` | Cómo le fue a toda la planta en cada franja |
| `vw_avance_orden` | Cuánto lleva cada orden, si está libre o tomada y si llega a la fecha |
| `vw_perdidas_por_causa` | Minutos perdidos agrupados por causa |
| `vw_tablero_modulo_dia` | El día de un módulo franja por franja, con acumulados |
| `vw_curva_arranque` | Cómo sube el cumplimiento de un módulo con una referencia nueva |
| `vw_productividad_operario` | Producción atribuida a cada operaria identificada en la jornada |

Las fórmulas están en el [documento maestro](01_documento_maestro.md#los-cálculos).

---

## 5. Archivos de `database/`

`npm run db:setup` los ejecuta en este orden:

| Archivo | Qué hace |
| --- | --- |
| `00_migracion_flujo_jornada.sql` | Pasa al flujo de jornada: fusiona clientes y marcas, lleva pedido, referencia y ficha al lote, y crea `jornada_modulo` |
| `00b_migracion_modulos_calculados.sql` | Retira del módulo las horas y la eficiencia que se digitaban |
| `00c_migracion_ordenes_libres.sql` | La orden deja de tener módulo; el vínculo pasa a la jornada |
| `00d_migracion_lote_fechas_muertas.sql` | Retira del lote fechas sin uso |
| `00e_migracion_lote_valor_maquila.sql` | El valor de maquila pasa de la orden al lote |
| `00f_migracion_lote_campos_muertos.sql` | Retira del lote campos sin uso |
| `00g_migracion_estados_tres.sql` | Lote y orden quedan en tres estados; el lote gana la columna `activo` |
| `00h_migracion_prioridad_consecutivo.sql` | La prioridad pasa a ser la posición en la cola |
| `00i_migracion_eficiencia_y_festivos.sql` | Eficiencia esperada por orden y tabla de días no laborales |
| `00j_migracion_lote_mayusculas.sql` | Sube a mayúsculas los códigos ya guardados del lote |
| `00k_migracion_correcciones_octubre.sql` | Responsables, paradas con hora, operarias sin especialidad y columnas del plan de producción |
| `01_schema_bgoat.sql` | Crea las tablas y las vistas |
| `02_seed_bgoat.sql` | Carga roles, permisos, incidencias, responsables y horarios |
| `03_demo_bgoat.sql` | Datos de demostración; solo con `--demo` |

Cada migración corre una sola vez y queda anotada en `migraciones`. En una base nueva no hacen nada,
porque el esquema ya crea las tablas en su forma actual.

---

## 6. Registro de este documento

| Versión | Fecha | Cambio |
| --- | --- | --- |
| 1.0 | 13 nov 2026 | Primera versión, generada a partir del esquema |
