# BGoat — Requerimientos y reglas de negocio

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Código de referencia:** commit `73e59e5`

Este documento lista qué hace el sistema (requerimientos funcionales), con qué
características (no funcionales) y bajo qué reglas. Es la referencia única de
las reglas: los demás documentos las citan por su código.

**Estados**

| Estado | Significado |
| --- | --- |
| Implementado | Existe y funciona en el código |
| Parcial | Existe una parte; se indica cuál falta |
| Pendiente | No existe |

Que un requerimiento esté implementado no significa que el cliente lo haya
aprobado. La aprobación de cada cambio está en la
[evolución del proyecto](02_evolucion_del_proyecto.md).

---

## 1. Requerimientos funcionales

### Acceso y seguridad

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-01 | Ingresar con correo y contraseña | Implementado |
| RF-02 | Cerrar sesión | Implementado |
| RF-03 | Bloquear la cuenta tras varios intentos fallidos | Implementado |
| RF-04 | Registrar cada acceso, fallo y bloqueo | Implementado |
| RF-05 | Recuperar la contraseña con un enlace enviado por correo | Implementado; requiere correo configurado en el servidor |
| RF-06 | Crear una cuenta desde la página pública, sujeta a activación | Implementado |
| RF-07 | Mostrar a cada usuario solo lo que su rol permite | Implementado |

### Configuración

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-08 | Crear, consultar, editar y eliminar roles | Implementado |
| RF-09 | Asignar permisos a un rol por módulo y acción | Implementado |
| RF-10 | Crear, consultar, editar y desactivar usuarios | Implementado |

### Catálogos de planta

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-11 | Gestionar clientes | Implementado |
| RF-12 | Gestionar tallas y colores | Implementado |
| RF-13 | Gestionar módulos de confección con sus puestos y su umbral | Implementado |
| RF-14 | Gestionar operarias | Implementado |
| RF-15 | Gestionar incidencias y sus responsables | Implementado |
| RF-16 | Gestionar días no laborales | Implementado |
| RF-17 | Buscar, filtrar y paginar cada listado | Implementado |
| RF-18 | Cambiar el horario de planta desde el sistema | Pendiente: solo se cambia en la base de datos |

### Lotes y órdenes

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-19 | Registrar un lote con su cliente, referencia, SAM y valor de maquila | Implementado |
| RF-20 | Adjuntar la foto y el PDF de la ficha técnica | Implementado |
| RF-21 | Desglosar el lote por talla y color | Implementado |
| RF-22 | Calcular el SAM a partir del precio pactado | Implementado |
| RF-23 | Crear la orden de producción de un lote | Implementado |
| RF-24 | Asignar automáticamente número, prioridad, inicio y entrega de la orden | Implementado |
| RF-25 | Avisar cuando cambian las personas y permitir ajustar la entrega | Implementado |
| RF-26 | Ver el avance de una orden y su curva de arranque | Implementado |

### Producción

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-27 | Abrir la jornada de un módulo con sus operarias y su lote | Implementado |
| RF-28 | Dejar operarias sin identificar | Implementado |
| RF-29 | Cerrar y reabrir una jornada | Implementado |
| RF-30 | Registrar la producción de cada franja por talla y color | Implementado |
| RF-31 | Registrar unidades defectuosas | Implementado, por módulo y franja |
| RF-32 | Registrar paradas con su causa y su duración | Implementado |
| RF-33 | Recordar las franjas vencidas sin registro | Implementado, solo en pantalla |
| RF-34 | Ver el tablero del día de un módulo | Implementado |
| RF-35 | Registrar el control de calidad por operario o por operación | **Pendiente.** Pedido en el Acta 2 |
| RF-36 | Capturar sin conexión y sincronizar después | Pendiente |

### Indicadores y reportes

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-37 | Ver el resumen del día y el estado de cada módulo | Implementado |
| RF-38 | Ver eficiencia, cumplimiento y tendencia | Implementado |
| RF-39 | Comparar el SAM pactado con el observado | Implementado |
| RF-40 | Ver los minutos perdidos por causa | Implementado |
| RF-41 | Ver las órdenes en riesgo de no cumplir la entrega | Implementado |
| RF-42 | Ver la facturación meta y real | Implementado |
| RF-43 | Exportar listados y reportes | Parcial: exporta a CSV. Faltan PDF y Excel nativo |
| RF-44 | Notificar alertas fuera de la aplicación | Pendiente |

### App móvil

| Código | Requerimiento | Estado |
| --- | --- | --- |
| RF-45 | Abrir la jornada desde el celular | Implementado |
| RF-46 | Registrar la producción desde el celular | Implementado |
| RF-47 | Consultar y registrar lotes y órdenes | Implementado |
| RF-48 | Ver el resumen del día y el tablero de un módulo | Implementado |
| RF-49 | Exportar reportes desde el celular | Pendiente |

---

## 2. Requerimientos no funcionales

| Código | Requerimiento | Cómo se cumple |
| --- | --- | --- |
| RNF-01 | Las contraseñas no se guardan en claro | Se cifran con bcrypt |
| RNF-02 | La sesión se valida en cada petición | Token JWT con vencimiento |
| RNF-03 | Cada ruta verifica el permiso del rol | `requierePermiso` en el backend |
| RNF-04 | Las consultas no admiten inyección de SQL | Consultas parametrizadas; los nombres de tabla y columna no vienen del cliente |
| RNF-05 | Solo los orígenes autorizados consumen la API | CORS con lista blanca |
| RNF-06 | La lógica de negocio vive en un solo lugar | Los cálculos están en la base de datos y las reglas en la API |
| RNF-07 | El historial no cambia al renegociar o reconfigurar | Cada registro copia el SAM, el valor y los minutos de la franja |
| RNF-08 | La fecha se calcula en la hora de Colombia | `lib/fechas.js` usa hora local, no UTC |
| RNF-09 | Los errores tienen una sola forma | La API responde `{ error, detalle }` y los clientes muestran `error` |
| RNF-10 | El despliegue es reproducible | Docker Compose con tres servicios |
| RNF-11 | Los datos se respaldan | Respaldo nocturno con retención de 14 días |
| RNF-12 | Las dependencias no cambian solas | Versiones fijas en el backend y el panel web |
| RNF-13 | La comunicación va cifrada | **Pendiente:** producción atiende por HTTP |
| RNF-14 | Los respaldos sobreviven a la pérdida del servidor | **Pendiente:** no hay copia fuera del servidor |
| RNF-15 | El código tiene pruebas automáticas | Parcial: reglas del lote en el backend y modelos en la app móvil; el panel web no tiene |

---

## 3. Reglas de negocio

### Acceso

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-01 | Cinco intentos fallidos bloquean la cuenta 15 minutos. Los dos valores son configurables | `auth.routes.js` |
| RN-02 | Una cuenta registrada desde la página pública nace inactiva y con rol Operario | `auth.routes.js` |
| RN-03 | El permiso que oculta una pantalla es el mismo que protege su ruta | `middleware/auth.js` |
| RN-04 | Tallas, colores y tipos de prenda se protegen con el permiso de Lotes; los responsables, con el de Incidencias; los días no laborales, con el de Órdenes | `config/resources.js` |

### Lotes

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-05 | El código del lote lo asigna el sistema como consecutivo del año (`LT-2026-0001`) y no cambia | `lib/lotes.js` |
| RN-06 | Un lote necesita al menos uno de: número de pedido, código de referencia o nombre de referencia | `lib/lotes.js` |
| RN-07 | El número de pedido y el código de referencia se guardan en mayúsculas | `lib/lotes.js` |
| RN-08 | Cada fila del desglose lleva talla, color y una cantidad mayor que cero | `lotes.routes.js` |
| RN-09 | La cantidad del lote es la suma de su desglose; no se digita | `lotes.routes.js` |
| RN-10 | El desglose no puede reducirse por debajo de lo ya producido | `lotes.routes.js` |
| RN-11 | Eliminar un lote lo desactiva; su estado de producción se conserva | `config/resources.js` |

### Órdenes

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-12 | No se crea una orden para un lote sin desglose | `ordenes.routes.js` |
| RN-13 | El número de orden y la cantidad no se digitan | `ordenes.routes.js` |
| RN-14 | La prioridad es la posición en la cola, por fecha de recepción del lote; si coinciden, por orden de registro | `lib/plan.js` |
| RN-15 | El inicio de la orden es el día en que un módulo abre jornada con ella por primera vez | `lib/plan.js` |
| RN-16 | La entrega se calcula día por día desde el inicio, sin domingos ni días no laborales, y queda fija | `lib/plan.js` |
| RN-17 | La entrega solo se recalcula si cambian las personas y se decide ajustarla | `lib/plan.js`, `ordenes.routes.js` |
| RN-18 | Sin eficiencia esperada o sin SAM no hay fecha de entrega | `lib/plan.js` |
| RN-19 | Lote y orden tienen tres estados: Pendiente, En proceso y Finalizado | Migración `00g` |
| RN-20 | Finalizado lo pone el sistema cuando lo producido alcanza la cantidad programada | `captura.routes.js` |
| RN-21 | Una orden con producción registrada no se elimina | `ordenes.routes.js` |

### Jornada

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-22 | Un módulo tiene una sola jornada por día | Índice único de `jornada_modulo` |
| RN-23 | Una orden la trabaja un solo módulo. Si otro intenta tomarla, la API responde con conflicto | `jornada.routes.js` |
| RN-24 | No se abre jornada con un lote sin SAM pactado | `jornada.routes.js` |
| RN-25 | No se abre jornada si el desglose no suma la cantidad del lote | `jornada.routes.js` |
| RN-26 | No se abre jornada en una fecha futura, con un módulo inactivo ni con un lote desactivado | `jornada.routes.js` |
| RN-27 | Una operaria sin identificar cuenta para la meta, pero no recibe atribución individual | `jornada_operaria` |
| RN-28 | Una misma operaria no ocupa dos puestos del mismo módulo | `jornada.routes.js` |

### Captura

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-29 | Sin jornada abierta no se registra producción | `captura.routes.js` |
| RN-30 | La meta se calcula: personas presentes × minutos de la franja ÷ SAM | Vistas de la base de datos |
| RN-31 | La meta usa los minutos reales de la franja, no 60 fijos | `jornada_franjas` |
| RN-32 | Bajo el umbral de cumplimiento del módulo, la incidencia es obligatoria | `captura.routes.js` |
| RN-33 | Si la incidencia exige nota, la nota es obligatoria | `captura.routes.js` |
| RN-34 | Las unidades defectuosas no superan las producidas | `captura.routes.js` |
| RN-35 | Las unidades por talla y color no superan lo asignado al lote | `captura.routes.js` |
| RN-36 | Cada parada lleva causa, hora de inicio y hora de fin, dentro de la franja y sin cruzarse con otra | `captura.routes.js` |
| RN-37 | Registrar minutos perdidos no reduce la meta | Vistas de la base de datos |
| RN-38 | No se registra producción de una fecha futura | `captura.routes.js` |
| RN-39 | Cada registro guarda el SAM, el valor de maquila y los minutos vigentes al capturar | `registros_horarios` |

### Catálogos

| Código | Regla | Dónde se aplica |
| --- | --- | --- |
| RN-40 | Eliminar un registro de catálogo lo desactiva; no lo borra | `config/resources.js` |
| RN-41 | Del módulo solo se configuran los puestos y el umbral; lo demás se calcula | `config/resources.js` |
| RN-42 | Las incidencias se clasifican en Planeada, Interna o Externa | `causas_desviacion` |

---

## 4. Registro de este documento

| Versión | Fecha | Cambio |
| --- | --- | --- |
| 1.0 | 13 nov 2026 | Primera versión, a partir del código y del diagnóstico documental |
