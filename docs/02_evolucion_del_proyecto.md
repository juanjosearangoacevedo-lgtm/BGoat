# BGoat — Evolución del proyecto

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026

Este documento cuenta cómo pasó BGoat del planteamiento inicial al sistema que
existe hoy, y registra cada cambio de alcance con el respaldo que tiene. Cómo
funciona el sistema actual está en el
[documento maestro](01_documento_maestro.md).

## Cómo leer el respaldo de cada cambio

| Respaldo | Qué significa |
| --- | --- |
| **Acta** | La decisión consta en un acta firmada por el cliente |
| **Comentario** | Un comentario del código o un mensaje de commit atribuye la decisión a alguien. Muestra cómo lo entendió el equipo; no es una aprobación formal |
| **Código** | El cambio se ve en el código o en una migración, sin atribución |

**Solo existen dos actas con el cliente**: la del 19 de mayo y la del 18 de
junio de 2026. No hay actas de julio a octubre, que es cuando ocurrieron casi
todos los cambios. Por eso la mayoría figura como **pendiente de aprobación
del cliente**, aunque esté implementada y funcionando.

---

## 1. Línea de tiempo

| Fecha | Hecho | Fuente |
| --- | --- | --- |
| 10 feb 2025 | Fecha de inicio del proyecto formativo | Ficha de proyecto |
| 28 abr 2026 | Facilitación gráfica | Archivo |
| 19 may 2026 | **Acta 1**: reunión de inicio y levantamiento de requerimientos | Acta |
| 28 may 2026 | El comité aprueba la ficha de proyecto (fase de Requisitos) | Ficha de proyecto |
| 9 jun 2026 | Story Mapping y diagramas de casos de uso | Archivos |
| 18 jun 2026 | **Acta 2**: presentación del prototipo. Matriz de historias de usuario | Acta, archivo |
| 23 jun 2026 | Product Backlog | Archivo |
| 1–2 jul 2026 | Documentación de casos de uso y manual técnico v01 | Archivos |
| 27 ago 2026 | Tablero de producción de la empresa, usado como referencia del modelo | Citado en `RESUMEN_BGOAT.md` |
| 1 sep 2026 | Primer sistema completo en el repositorio: base de datos, API y panel web | Commit `f3cd94c` |
| 11 sep 2026 | Diseño conceptual | `DISENO_CONCEPTUAL.md` |
| Septiembre 2026 | Cambio al flujo de jornada; módulos calculados; órdenes sin módulo | Migraciones `00`, `00b`, `00c` |
| 18 sep 2026 | Limpieza del código sin uso | `RESUMEN_BGOAT.md` |
| 22–23 sep 2026 | Rediseño de portada e ingreso; despliegue en el servidor | Commits `02962d2`, `d507b89` |
| 28 sep 2026 | App móvil en el repositorio | Commits `8a4122e`, `30c9a27` |
| 1–2 oct 2026 | Tres estados, numeración automática, desglose obligatorio, estimación de entrega | Commits del 1 y 2 de octubre |
| 6 oct 2026 | Revisión de octubre: plan de producción, paradas, incidencias, menú | Commit `da24cc3` |
| 9–10 oct 2026 | Recuperación de contraseña por correo, modo oscuro, tipografía única | Commits del 9 y 10 de octubre |
| 21 oct 2026 | Último commit del código documentado aquí | Commit `73e59e5` |
| 10 nov 2026 | Fecha de terminación prevista en la ficha | Ficha de proyecto |
| 13 nov 2026 | Diagnóstico y actualización documental | [Diagnóstico](historico/2026-11-13_diagnostico_documental.md) |

---

## 2. El planteamiento inicial

La ficha de proyecto aprobada describía una aplicación web y móvil con cinco
procesos:

| Proceso | Subprocesos |
| --- | --- |
| Configuración | Roles, Permisos |
| Usuarios | Gestión de usuarios, Gestión de acceso |
| Gestión de producción | Clientes, Marcas, Lotes, Fichas técnicas de prendas, Prendas, Módulos, Empleados (supervisores y operarios), Indicadores, Órdenes de producción |
| Desempeño organizacional | Reportes y dashboards |
| Gestión móvil | Indicadores, Reportes y dashboards |

Los actores eran Administrador, Supervisor y Operario. La matriz de historias
tenía 236 historias de usuario, generadas con la misma lista de acciones para
cada módulo: registrar, listar, editar, eliminar, activar, filtrar, ver
detalle, ordenar, paginar y exportar.

El planteamiento trataba el sistema como un conjunto de catálogos. El registro
de la producción hora a hora, que es lo que la empresa hacía a mano en el
tablero, era una historia más dentro del subproceso de Producción.

---

## 3. Decisiones que constan en acta

### Acta 1 — 19 de mayo de 2026

| # | Decisión | Estado hoy |
| --- | --- | --- |
| A1-1 | La productividad se mide por módulo y no por operario individual | Vigente: la captura es por módulo y franja |
| A1-2 | Se simplifica la gestión de máquinas | Vigente: no existe el módulo de máquinas |
| A1-3 | El tablero principal muestra la productividad diaria por módulo | Vigente: pestaña Resumen del Panel |
| A1-4 | La app móvil la usará principalmente el administrador para consultar indicadores en tiempo real | Cambió: la app es hoy el instrumento de captura (ver C-08) |
| A1-5 | Seguimiento mensual del proyecto | No hay actas posteriores a junio |

### Acta 2 — 18 de junio de 2026

| # | Decisión | Estado hoy |
| --- | --- | --- |
| A2-1 | El cliente aprueba el prototipo: estructura, navegación y módulos | Los módulos cambiaron después (ver sección 4) |
| A2-2 | Paleta de colores en tono claro | Vigente; se agregó un modo oscuro opcional |
| A2-3 | Incorporar control de calidad por operario o por operación | **Pendiente de implementar.** Hoy se registran unidades defectuosas por módulo y franja |

---

## 4. Registro de cambios posteriores a las actas

Todos los cambios de esta sección están implementados. Ninguno tiene acta.

| # | Fecha | Cambio | Motivo registrado | Respaldo |
| --- | --- | --- | --- | --- |
| C-01 | Sep 2026 | El registro horario por módulo (`registros_horarios`) reemplaza al registro de producción por operario y prenda | La planta mide el módulo por hora; pedir operario y prenda en cada registro hacía inviable la captura | Código: `04_mapeo_frontend_bd.md` §7 |
| C-02 | Sep 2026 | La meta deja de guardarse y se calcula | Guardarla a mano la dejaba desactualizada | Código |
| C-03 | Sep 2026 | Catálogo de incidencias y registro de minutos perdidos | Sin causa, un porcentaje bajo no se puede corregir | Código |
| C-04 | Sep 2026 | Horario de planta por franjas de duración real | La última franja del día no dura 60 minutos; con 60 fijo la meta quedaba inflada | Código |
| C-05 | Sep 2026 | **Clientes y Marcas se fusionan** en una sola entidad | No había relación entre las dos tablas; en planta el lote se nombra por la marca | Código: migración `00` |
| C-06 | Sep 2026 | **Pedido, referencia, ficha técnica y prenda se fusionan en el lote** | El trabajo llega en una sola hoja; registrarlo obligaba a pasar por cinco formularios | Código: migración `00` |
| C-07 | Sep 2026 | La ficha técnica pasa a ser una foto y un PDF adjuntos al lote. Se retiran las operaciones, materiales y medidas | Cada lote trae su propia ficha y se usa una sola vez | Código: migración `00` |
| C-08 | Sep 2026 | **La asignación de personal se reemplaza por la jornada diaria**, con operarias anónimas. La app móvil pasa a capturar | Lo que el sistema necesita saber es quién está hoy en el módulo | Código: migración `00`, `movil/` |
| C-09 | Sep 2026 | **El rol Supervisor pasa a ser Digitadora** | La jornada la configura quien digita, no una supervisora por módulo | Código: migración `00` |
| C-10 | Sep 2026 | **Dashboard, Indicadores y Reportes se fusionan en el Panel** | Las tres pantallas leían los mismos datos | Código |
| C-11 | 17 sep 2026 | Del módulo se retiran las horas de jornada, las horas semanales y la eficiencia esperada | Eran resultados que se digitaban y contradecían lo calculado | Código: migración `00b` |
| C-12 | 17 sep 2026 | **La orden deja de tener módulo asignado**; lo toma el módulo que abre jornada | Quién se desocupa se sabe en planta el mismo día, no al crear la orden | Código: migración `00c` |
| C-13 | Sep 2026 | El valor de maquila pasa de la orden al lote | Es un dato del acuerdo con el cliente, igual que el SAM | Código: migración `00e` |
| C-14 | Sep 2026 | Se retiran del lote fechas y campos sin uso | Ninguna pantalla ni cálculo los leía | Código: migraciones `00d`, `00f` |
| C-15 | 1 oct 2026 | **Lote y orden pasan a tres estados**: Pendiente, En proceso y Finalizado. Desaparece Cancelado | Finalizado lo pone el sistema; desactivar un lote es una pregunta aparte de su estado | Código: migración `00g` |
| C-16 | 1 oct 2026 | El número de orden y la prioridad los asigna el sistema | La prioridad pasa a ser la posición en la cola | Código: migración `00h` |
| C-17 | 1 oct 2026 | Calculadora de SAM a partir del precio pactado | Sigue el procedimiento de la empresa | Comentario: cita el documento "Proyecto SENA-GODS EYES Septiembre 2026.xlsx" |
| C-18 | 2 oct 2026 | **El desglose por talla y color pasa a ser obligatorio** y define la cantidad del lote. La captura se reparte por talla y color | "Toda producción, sin excepción, se trabaja por talla y color" | Comentario: atribuido a Germán en `lotes.routes.js` |
| C-19 | 2 oct 2026 | Eficiencia esperada por orden y calendario de días no laborales | Permite estimar la fecha de entrega | Comentario: migración `00i`, atribuido a Germán |
| C-20 | 6 oct 2026 | El código de lote lo asigna el sistema; códigos en mayúsculas | Evitar duplicados y diferencias de escritura | Código: migración `00j` |
| C-21 | 6 oct 2026 | **Plan de producción**: prioridad por fecha de recepción, inicio al abrir la primera jornada, entrega fija y aviso para ajustarla | "Reglas acordadas con Germán (revisión de octubre)" | Comentario: `lib/plan.js` |
| C-22 | 6 oct 2026 | Las paradas se registran con hora de inicio y fin | Los minutos se calculan en vez de digitarse | Comentario: commit `da24cc3` |
| C-23 | 6 oct 2026 | Incidencias con código, descripción y responsable de un catálogo; operarias sin especialidad | El responsable era texto libre y se repetía con distintas escrituras | Comentario: commit `da24cc3` |
| C-24 | 6 oct 2026 | Se retira la pantalla de consulta de permisos; se reordena el menú | Los permisos se ven dentro de cada rol | Comentario: commit `da24cc3` |
| C-25 | 9 oct 2026 | La recuperación de contraseña envía el enlace por correo | Antes el enlace solo salía en la consola del servidor | Código: `lib/correo.js` |
| C-26 | 9–10 oct 2026 | Modo oscuro, tipografía única, logo oficial | Presentación | Código |
| C-27 | Oct 2026 | El Panel queda en dos pestañas: Resumen, e Indicadores y Reportes. Se retiran "Top operarias" y "Producción por cliente" | Indicadores y Reportes repetían los mismos datos | Comentario: `PanelPage.jsx` |

### Sobre el origen de los cambios de octubre

El commit del 6 de octubre que agrupa los cambios C-20 a C-24 se titula
"Correcciones del profesor". Los comentarios del mismo código describen las
reglas del plan de producción como "acordadas con Germán". Con lo que hay en
el repositorio no se puede separar qué pidió el instructor y qué aprobó el
dueño de la empresa.

---

## 5. Qué pasó con cada módulo

| Planteamiento inicial | Hoy | Cambio |
| --- | --- | --- |
| Roles | Roles y permisos | Sin cambio |
| Permisos | Dentro de Roles y permisos | Fusionado (C-24) |
| Usuarios | Usuarios | Sin cambio |
| Acceso | Acceso | Ampliado: registro, bloqueo, auditoría, correo (C-25) |
| Clientes, Marcas | Clientes | Fusionados (C-05) |
| Lotes | Lotes | Ampliado (C-06, C-18, C-20) |
| Fichas técnicas de prendas | Adjuntos del lote | Simplificado y fusionado (C-07) |
| Prendas | Tipo de prenda y desglose del lote | Eliminado como módulo (C-06) |
| Módulos | Módulos | Simplificado (C-11) |
| Empleados | Operarias | Sin supervisores ni módulo fijo (C-08, C-09, C-23) |
| Asignación de personal | Inicio de jornada | Reemplazado (C-08) |
| Órdenes de producción | Órdenes de producción | Rediseñado (C-12, C-15, C-16, C-21) |
| Producción | Registrar producción, Tablero por módulo | Rediseñado (C-01, C-22) |
| Indicadores, Reportes y dashboards | Panel | Fusionados (C-10, C-27) |
| Gestión móvil | App móvil | De consulta a captura (C-08) |
| Gestión de máquinas | — | Descartado (A1-2) |
| — | Incidencias | Nuevo (C-03, C-23) |
| — | Tallas, Colores | Nuevos (C-18) |
| — | Días no laborales | Nuevo (C-19) |

---

## 6. Qué falta formalizar

1. **Los cambios C-01 a C-27 no tienen acta.** Para cerrar el proyecto con el
   alcance real hace falta que el cliente los revise y los firme. En la
   carpeta de entregables SENA hay un borrador de acta con la lista.
2. **El cambio de uso de la app móvil** contradice lo acordado en el Acta 1
   (A1-4).
3. **El control de calidad del Acta 2** (A2-3) sigue sin implementar.
4. **La ficha de proyecto aprobada** describe el alcance inicial. Su propio
   control de cambios indica que el alcance no se modifica sin autorización
   del cliente; la versión actualizada queda pendiente de visto bueno.
5. **El horario del lunes** usa el de martes a viernes sin confirmación de la
   empresa.

---

## 7. Registro de este documento

| Versión | Fecha | Cambio |
| --- | --- | --- |
| 1.0 | 13 nov 2026 | Primera versión, a partir del diagnóstico documental |
