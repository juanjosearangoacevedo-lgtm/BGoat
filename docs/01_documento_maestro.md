# BGoat — Documento maestro

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Código de referencia:** commit `73e59e5`

Este documento explica cómo funciona BGoat hoy. Describe lo que está
implementado, no lo que se planeó: la historia de cómo se llegó aquí está en
[Evolución del proyecto](02_evolucion_del_proyecto.md).

---

## 1. Qué es BGoat

BGoat es el sistema de control de producción de **Confecciones God's Eyes
SAS**, una empresa de Medellín que confecciona prendas para terceros
(maquila). La planta trabaja en módulos de confección; el proyecto se planteó
para 12.

Antes del sistema, cada módulo tenía un tablero de pared donde se anotaba cada
hora cuánto se produjo, y la meta y el porcentaje se calculaban a mano. El
tablero se borraba cada noche.

BGoat reemplaza ese tablero. Una persona registra cada hora las unidades de
cada módulo y el sistema calcula la meta, el cumplimiento, la eficiencia, el
tiempo real por prenda y la facturación, y los conserva.

> **El sistema, en una frase:** BGoat existe para que una empresa de
> confección por maquila sepa cuánta capacidad productiva real tiene y pueda
> venderla sin equivocarse.

### Las tres piezas

| Pieza | Para qué | Dónde |
| --- | --- | --- |
| API | Guarda los datos y aplica todas las reglas de negocio | `backend/` |
| Panel web | Administración completa y captura desde un computador | `frontend/` |
| App móvil | Captura y consulta en planta, desde el celular | `movil/` |

El panel y la app hablan con la misma API y no repiten reglas: lo que la API
rechaza, lo rechaza para los dos. La arquitectura está en
[Arquitectura](05_arquitectura.md).

---

## 2. Quién lo usa

| Rol | Quién es | Qué hace en el sistema |
| --- | --- | --- |
| **Administrador** | El dueño o quien administre la planta | Todo: configura usuarios y roles, mantiene los catálogos y consulta el Panel |
| **Digitadora** | Quien lleva la producción del día | Registra lotes y clientes, abre la jornada de cada módulo y captura cada hora. No puede eliminar órdenes ni entrar a Configuración |
| **Operario** | Rol base de consulta | Solo ve el Panel, las órdenes y las jornadas |

Los roles y sus permisos se pueden cambiar desde el panel. Los tres anteriores
son los que crea la instalación.

Un permiso es la combinación de un **módulo** y una **acción** (`VER`,
`CREAR`, `EDITAR`, `ELIMINAR`, `EXPORTAR`). Hay 51 permisos sobre 12 módulos.
El mismo permiso oculta la entrada del menú y protege la ruta de la API.

| Módulo de permiso | Acciones | Protege |
| --- | --- | --- |
| Panel | Ver, Exportar | El Panel y todos los indicadores |
| Jornada | Ver, Crear, Editar | Inicio de jornada |
| Captura | Ver, Crear, Editar | Registrar producción y Tablero por módulo |
| Lotes | Las cinco | Lotes, Tallas, Colores y tipos de prenda |
| Ordenes | Las cinco | Órdenes de producción y Días no laborales |
| Clientes | Las cinco | Clientes |
| Operarios | Las cinco | Operarias |
| Modulos | Las cinco | Módulos |
| Causas | Las cinco | Incidencias y sus responsables |
| Usuarios | Las cinco | Usuarios |
| Roles | Las cinco | Roles |
| Permisos | Ver, Crear, Editar | Ver y guardar los permisos de un rol |

**Operaria y usuario son cosas distintas.** Una operaria es una persona de
planta registrada en el catálogo de Operarias para poder nombrarla en una
jornada; no necesita cuenta ni entra al sistema.

---

## 3. El flujo del día

```mermaid
flowchart TD
    A[Llega un lote del cliente] --> B[Se registra el lote<br/>ficha, SAM y desglose por talla y color]
    B --> C[Se crea la orden de producción<br/>nace sin módulo]
    C --> D[Un módulo abre jornada con ese lote<br/>y toma la orden]
    D --> E[Cada franja horaria se registra<br/>unidades, defectuosas, personas y paradas]
    E --> F[El sistema calcula meta, cumplimiento,<br/>eficiencia, SAM observado y facturación]
    F --> G[Panel y Tablero por módulo]
    E -->|se completa la cantidad| H[Orden y lote pasan a Finalizado]
```

1. **Llega el lote.** El cliente entrega la mercancía con su hoja. Se registra
   el lote con el cliente, la referencia, el SAM pactado, el valor de maquila,
   la ficha técnica (foto y PDF) y el desglose por talla y color.
2. **Se crea la orden.** La orden programa ese lote. No nombra módulo: espera
   en la cola hasta que alguno la tome.
3. **Se abre la jornada.** Al empezar el día, la digitadora indica para cada
   módulo cuántas operarias hay, quiénes son (o las deja anónimas) y qué lote
   va a trabajar. En ese momento el módulo toma la orden.
4. **Se captura cada hora.** Al cierre de cada franja se registran las
   unidades por talla y color, las defectuosas, las personas presentes y las
   paradas con su causa.
5. **El sistema calcula.** Meta, cumplimiento, eficiencia, SAM observado y
   facturación salen de la base de datos; nadie los digita.
6. **Se consulta.** El Panel muestra la planta; el Tablero muestra un módulo.

---

## 4. Los conceptos del negocio

| Término | Qué significa |
| --- | --- |
| **Módulo** | Un equipo de operarias con sus máquinas que trabaja un lote a la vez |
| **Lote** | El trabajo que entrega el cliente: una referencia, una cantidad y una ficha técnica |
| **SAM pactado** | Los minutos por prenda que el cliente paga. Se negocia y llega con el lote |
| **SAM observado** | Los minutos por prenda que el módulo realmente gastó. Lo calcula el sistema |
| **Valor de maquila** | Lo que el cliente paga por cada prenda confeccionada |
| **Orden de producción** | El compromiso de producir un lote: prioridad, inicio y entrega |
| **Jornada** | El día de trabajo de un módulo: qué lote corre y con cuántas operarias |
| **Franja** | Cada tramo horario de captura. No todas duran 60 minutos |
| **Meta** | Las unidades que el módulo debería sacar en la franja con la gente que tiene |
| **Cumplimiento** | Unidades producidas frente a la meta de la franja |
| **Eficiencia** | Minutos ganados (unidades × SAM) frente a minutos disponibles |
| **Umbral** | El porcentaje de cumplimiento bajo el cual el sistema exige explicar qué pasó |
| **Incidencia** | La causa por la que una franja no alcanzó la meta |
| **Parada** | Un tramo con hora de inicio y fin en que el módulo estuvo detenido |

### Los cálculos

Todos los hace la base de datos, en sus vistas:

```text
minutos_disponibles = personas_presentes × minutos_de_la_franja
meta                = minutos_disponibles ÷ SAM
cumplimiento        = unidades_producidas ÷ meta
eficiencia          = (unidades_producidas × SAM) ÷ minutos_disponibles
SAM_observado       = minutos_disponibles ÷ unidades_producidas
facturación_meta    = meta × valor_de_maquila
facturación_real    = unidades_producidas × valor_de_maquila
```

Dentro de una misma franja, cumplimiento y eficiencia dan el mismo número,
porque ambas fórmulas se reducen a `unidades × SAM ÷ minutos disponibles`.

Cada registro guarda una copia del SAM, del valor de maquila y de los minutos
de la franja en el momento de la captura. Así, renegociar una tarifa o cambiar
el horario no altera lo que ya se midió.

### El horario de la planta

| Horario | Franjas | Minutos al día |
| --- | --- | --- |
| Lunes a viernes | 8 de 60 minutos y 1 de 40 | 520 |
| Sábado | 7 de 60 minutos y 1 de 20 | 440 |

El domingo no se trabaja. El horario son filas de la base de datos
(`jornadas`, `jornada_franjas`, `jornada_dia`); hoy no hay pantalla para
cambiarlo. El lunes usa el mismo horario de martes a viernes, lo que está
pendiente de confirmar con la empresa.

---

## 5. Los módulos del sistema

### 5.1 Menú del panel web

| Grupo | Pantalla | Permiso |
| --- | --- | --- |
| — | Panel | Panel |
| — | Tablero por módulo | Captura |
| Producción | Lotes | Lotes |
| Producción | Órdenes de producción | Ordenes |
| Producción | Inicio de jornada | Jornada |
| Producción | Registrar producción | Captura |
| Planta | Clientes | Clientes |
| Planta | Tallas | Lotes |
| Planta | Colores | Lotes |
| Planta | Módulos | Modulos |
| Planta | Operarias | Operarios |
| Planta | Incidencias | Causas |
| Planta | Días no laborales | Ordenes |
| Configuración | Usuarios | Usuarios |
| Configuración | Roles y permisos | Roles |

Las páginas públicas son la portada, el ingreso, el registro, y recuperar y
restablecer la contraseña.

### 5.2 Lotes

El lote es la única entidad del producto. Reúne lo que en el planteamiento
inicial eran el pedido, la referencia, la ficha técnica y la prenda.

| Dato | Quién lo pone |
| --- | --- |
| Cliente y fecha de recepción | Se digitan; son obligatorios |
| Número de pedido, código de referencia, nombre de la referencia | Se digitan; hace falta al menos uno |
| Tipo de prenda, observaciones | Se digitan; opcionales |
| SAM pactado y valor de maquila | Salen de la calculadora de SAM |
| Código de lote (`LT-2026-0001`) | El sistema, al crear. Reinicia cada año y no cambia |
| Cantidad | El sistema: es la suma del desglose |
| Estado | El sistema: Pendiente, En proceso o Finalizado |
| Fecha de entrega | El plan de producción, cuando la orden inicia |
| Foto y PDF de la ficha | Se suben como archivo, hasta 8 MB cada uno |

**El desglose por talla y color** define la cantidad del lote. Cada fila lleva
talla, color y una cantidad mayor que cero. Sin desglose no se puede crear la
orden ni iniciar la jornada, y no se puede reducir por debajo de lo ya
producido.

**La calculadora de SAM** parte del precio pactado con el cliente: descuenta
la retención en la fuente, convierte el precio neto a minutos con el valor del
minuto de la empresa y resta lo que toman terminación y empaque. Lo que queda
es el SAM del módulo de confección. Las dos constantes de la empresa están
fijas en el código.

El número de pedido y los códigos se guardan en mayúsculas. Eliminar un lote
lo desactiva; no lo borra.

- Web: `frontend/src/features/Admin/Lotes/` · Móvil: `lotes_screen.dart`, `lote_form_screen.dart`
- API: `/lotes`, `/lotes/:id/ficha`, `/lotes/:id/detalle` · Reglas: `backend/src/lib/lotes.js`
- Tablas: `lotes`, `lote_detalle_talla_color`, `tipos_prenda`, `tallas`, `colores`

### 5.3 Órdenes de producción

Una orden programa un lote. Casi todo lo calcula el sistema:

| Dato | Cómo se obtiene |
| --- | --- |
| Número de orden | Consecutivo automático |
| Cantidad | Se hereda del lote |
| Prioridad | Posición en la cola según la fecha de recepción del lote. La número 1 es la siguiente |
| Estado | Pendiente al crearse, En proceso con la primera hora capturada, Finalizado al completar la cantidad |
| Inicio | El día en que un módulo abre jornada con la orden por primera vez |
| Entrega | Se calcula desde el inicio y queda fija |
| Eficiencia esperada | Se digita: es el supuesto con el que se estima la entrega |

**Cómo se calcula la entrega.** Desde el día de inicio se suman las prendas
que salen cada día hábil:

```text
prendas_del_día = minutos_del_día × personas ÷ SAM × eficiencia_esperada
```

Se usan las personas de la primera jornada y se saltan los domingos y los días
no laborales. La fecha resultante es el compromiso con el cliente y no se
mueve sola. Si en una jornada posterior cambia el número de personas, el
sistema avisa y ofrece dos opciones: ajustar la entrega o dejarla como está.
El atraso frente a esa fecha se mide aparte.

Sin eficiencia esperada o sin SAM no hay fecha de entrega.

Una orden con producción registrada no se puede eliminar. El detalle de la
orden muestra el avance y la curva de arranque (cómo sube el cumplimiento hora
a hora con una referencia nueva).

- Web: `frontend/src/features/Admin/Ordenes/` · Móvil: `ordenes_screen.dart`, `orden_form_screen.dart`
- API: `/ordenes-produccion`, `/:id/curva`, `/:id/entrega` · Reglas: `backend/src/lib/plan.js`
- Tablas: `ordenes_produccion`, `dias_no_laborales` · Vistas: `vw_avance_orden`, `vw_curva_arranque`

### 5.4 Inicio de jornada

Un asistente de cuatro pasos, una pregunta por pantalla:

1. En qué módulo.
2. Cuántas operarias.
3. Quiénes son, o dejarlas anónimas.
4. Qué se va a producir: cliente y lote.

Las operarias anónimas cuentan para la meta igual que las identificadas; solo
no reciben atribución individual. Se pueden identificar después.

Al iniciar la jornada el módulo **toma la orden** del lote. Si otro módulo ya
la tomó, la API responde con un conflicto.

Un módulo tiene una sola jornada por día. La jornada se puede editar, cerrar y
reabrir. El sistema no deja abrirla si:

- el lote no tiene SAM pactado;
- el desglose por talla y color no suma la cantidad del lote;
- el módulo no está activo o el lote está desactivado;
- la fecha es futura.

- Web: `frontend/src/features/Admin/Jornada/` · Móvil: `jornada_screen.dart`, `asistente_jornada.dart`
- API: `/jornada`, `/jornada/opciones`, `/jornada/modulo/:idModulo`, `/jornada/horario`, `/:id/cerrar`, `/:id/reabrir`
- Tablas: `jornada_modulo`, `jornada_operaria`

### 5.5 Registrar producción

Es el núcleo del sistema: una rejilla de módulos por franjas horarias. Cada
celda es un módulo en una franja.

| Dato de la celda | Quién lo pone |
| --- | --- |
| Personas presentes | Se digita; viene precargado con la jornada o con la hora anterior |
| Unidades buenas | Se digitan repartidas por talla y color; el total es su suma |
| Unidades defectuosas | Se digitan; no pueden superar las producidas |
| Paradas | Causa, hora de inicio y hora de fin; los minutos se calculan |
| Incidencia y nota | Solo si el cumplimiento cae bajo el umbral |
| Lote, orden, SAM, valor y minutos de la franja | El sistema, desde la jornada |

Reglas de la captura:

- Un módulo sin jornada abierta no acepta registros; aparece en gris con el
  botón para abrirla.
- Bajo el umbral del módulo, la API rechaza el guardado sin incidencia. Si la
  incidencia exige nota, también hay que escribirla.
- Las paradas deben caer dentro de la franja y no pueden cruzarse.
- Las unidades de cada talla y color no pueden pasar de lo asignado al lote.
- Se puede registrar una franja anterior del mismo día, pero no una fecha
  futura.
- Con el primer registro la orden pasa a En proceso. Al completar la cantidad
  programada, la orden y el lote pasan a Finalizado.

**El recordatorio horario** revisa cada dos minutos qué franjas vencieron sin
registro y avisa solo cuando aparece una nueva.

- Web: `frontend/src/features/Admin/Captura/` · Móvil: `captura_screen.dart`, `celda_captura.dart`
- API: `GET /captura`, `PUT /captura`, `DELETE /captura/:id`, `GET /captura/pendientes`
- Tablas: `registros_horarios`, `registro_detalle_talla_color`, `registro_minutos_perdidos` · Vista: `vw_registro_horario`

### 5.6 Tablero por módulo

Muestra el día de un módulo franja por franja con los acumulados: lo que el
tablero de pared mostraba, más lo que el sistema calcula.

- API: `GET /captura/modulo/:id` · Vistas: `vw_tablero_modulo_dia`, `vw_estado_modulo_dia`
- Móvil: `tablero_screen.dart`

### 5.7 Panel

Es la pantalla de entrada y tiene dos pestañas:

| Pestaña | Qué muestra |
| --- | --- |
| Resumen | Indicadores del día y el estado de cada módulo |
| Indicadores y Reportes | Eficiencia por módulo, tendencia, SAM pactado frente a observado, minutos perdidos por causa, órdenes en riesgo y la tabla de producción, con un filtro de fechas compartido y exportación |

- Web: `frontend/src/features/Admin/Panel/`
- API: `/indicadores/resumen`, `/estado-modulos`, `/productividad-modulo`, `/causas`, `/sam`, `/tendencia`, `/ordenes-riesgo`, `/curva-arranque/:idOrden`

### 5.8 Catálogos de planta

| Pantalla | Qué guarda | Notas |
| --- | --- | --- |
| Clientes | Para quién se confecciona | Cliente y marca son una sola entidad. El nombre es único |
| Tallas | Tallas del desglose | Tienen un orden de presentación |
| Colores | Colores del desglose | Guardan su código de color |
| Módulos | Los módulos de confección | Solo se configuran los puestos y el umbral; estado Activo, Inactivo o Mantenimiento |
| Operarias | Personal de planta | Cargo Operario, Mecánico u Otro; estado Activo, Inactivo o Retirado |
| Incidencias | Causas por las que una hora no alcanza la meta | Tipo Planeada, Interna o Externa; responsable; indica si exige nota |
| Días no laborales | Festivos y cierres | Se descuentan al calcular la entrega |

La instalación crea 10 incidencias y 5 responsables (Producción,
Mantenimiento, Comercial, Talento humano y Calidad). El tipo **Externa** marca
el tiempo perdido atribuible al cliente, como la falta de material.

Todos los catálogos comparten el mismo comportamiento: buscar, filtrar,
paginar, crear, editar y desactivar. Eliminar desactiva el registro; no lo
borra. Los días no laborales sí se borran.

- API: `/clientes`, `/tallas`, `/colores`, `/tipos-prenda`, `/modulos`, `/operarios`, `/causas`, `/responsables`, `/dias-no-laborales`
- Definición: `backend/src/config/resources.js`

### 5.9 Configuración

**Usuarios.** Cuentas del sistema con su rol y su estado (Activo, Inactivo o
Bloqueado). La contraseña se guarda cifrada.

**Roles y permisos.** Cada rol tiene su matriz de permisos. No hay una
pantalla aparte para permisos: se ven y se editan dentro de cada rol.

### 5.10 Acceso

| Función | Comportamiento |
| --- | --- |
| Ingreso | Correo y contraseña; la sesión dura 8 horas |
| Bloqueo | 5 intentos fallidos bloquean la cuenta 15 minutos |
| Auditoría | Cada ingreso, fallo, salida y bloqueo queda registrado |
| Registro | La cuenta nace inactiva y con rol Operario; un administrador la activa y le asigna su rol |
| Recuperar contraseña | Envía un enlace por correo si el servidor tiene correo configurado; si no, el enlace se escribe en la consola del servidor |

- API: `/auth/login`, `/perfil`, `/logout`, `/registro`, `/recuperar`, `/restablecer`
- Tablas: `usuarios`, `recuperacion_claves`, `sesiones_acceso`

---

## 6. La app móvil

La app es el instrumento de planta. Tiene:

- Resumen del día: producción, eficiencia, jornadas en uso y franjas pendientes.
- Lotes: consulta y registro.
- Órdenes de producción: consulta y registro.
- Inicio de jornada.
- Registro de producción.
- Tablero por módulo.
- Ajustes: la dirección del servidor.

Usa los mismos permisos del rol que el panel web. No tiene Panel completo,
catálogos, configuración ni exportación.

---

## 7. Lo que el sistema no hace todavía

| Pendiente | Estado actual |
| --- | --- |
| Control de calidad por operario o por operación | Pedido por el cliente en el Acta 2. Hoy solo se registran unidades defectuosas por módulo y franja |
| Exportación a PDF y a Excel | Solo se exporta a CSV, que Excel abre |
| Captura sin conexión | La rejilla necesita conexión |
| Alertas fuera de la app | Los avisos solo se ven en pantalla |
| Pantalla para el horario de planta | El horario solo se cambia en la base de datos |
| Conexión cifrada en producción | El servidor atiende por HTTP |

El detalle de cada pendiente y su origen está en
[Requerimientos y reglas](03_requerimientos_y_reglas.md).

---

## 8. Dónde seguir

- Reglas de negocio, una por una: [Requerimientos y reglas](03_requerimientos_y_reglas.md)
- Por qué cambió cada módulo: [Evolución del proyecto](02_evolucion_del_proyecto.md)
- Tablas y columnas: [Modelo de datos](06_modelo_de_datos.md)
- Cómo instalarlo: [`../README.md`](../README.md)
