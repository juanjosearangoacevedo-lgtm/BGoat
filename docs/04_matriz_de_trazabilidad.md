# BGoat — Matriz de trazabilidad

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Código de referencia:** commit `73e59e5`

Esta matriz sigue cada requerimiento del planteamiento inicial hasta lo que
existe hoy: qué decidió el cliente, qué se implementó, en qué módulo quedó y
con qué respaldo.

## Cómo leerla

- **Requerimiento original.** Sale de la ficha de proyecto, el Story Mapping,
  la matriz de historias de usuario (HU) y los casos de uso (CU) de la
  documentación inicial. El número entre paréntesis es la cantidad de
  historias del subproceso en esa matriz.
- **Decisión con el cliente.** Solo cuenta lo que consta en las dos actas
  (A1 = 19 de mayo de 2026, A2 = 18 de junio de 2026). "Sin acta" significa
  que el cambio se hizo sin aprobación escrita.
- **Cambio.** Remite al registro de cambios de la
  [evolución del proyecto](02_evolucion_del_proyecto.md).
- **Estado.** Vigente, Modificado, Fusionado, Simplificado, Eliminado,
  Descartado, Parcial, Pendiente o Nuevo.
- **Aprobación.** "Aprobado" si consta en acta; "Por aprobar" si no.

---

## 1. Requerimientos del planteamiento inicial

| ID | Requerimiento original | Decisión con el cliente | Funcionalidad actual | Módulo actual | Estado | Aprobación | Cambio | Evidencia en el código |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | Gestión de roles (14 HU, CU01) | Sin cambio | CRUD de roles y matriz de permisos | Roles y permisos | Vigente | Aprobado (A2) | — | `roles.routes.js` |
| R-02 | Permisos como subproceso propio (ficha) | Sin acta | Sin pantalla; se ven y editan dentro de cada rol | Roles y permisos | Fusionado | Por aprobar | C-24 | `roles.routes.js`, commit `da24cc3` |
| R-03 | Gestión de usuarios (11 HU, CU02) | Sin cambio | CRUD, activar e inactivar, contraseña cifrada | Usuarios | Vigente | Aprobado (A2) | — | `usuarios.routes.js` |
| R-04 | Acceso: ingreso, cierre, recuperación (14 HU, CU03) | Sin cambio | Implementado, con bloqueo, auditoría y correo | Acceso | Vigente | Aprobado (A2) | C-25 | `auth.routes.js`, `lib/correo.js` |
| R-05 | Verificación de cuenta (Story Mapping) | Sin acta | El registro crea la cuenta inactiva; un administrador la activa | Acceso | Modificado | Por aprobar | — | `auth.routes.js` |
| R-06 | Clientes (ficha) y Marcas (16 HU, CU04) | Sin acta | Una sola entidad cliente-marca | Clientes | Fusionado | Por aprobar | C-05 | Migración `00` |
| R-07 | Lotes (20 épicas sin historia, CU05) | Sin acta | Lote con pedido, referencia, SAM, valor de maquila, ficha y desglose obligatorio | Lotes | Modificado | Por aprobar | C-06, C-18, C-20 | `lib/lotes.js`, `lotes.routes.js` |
| R-08 | Fichas técnicas con materiales, operaciones, máquina y medidas (20 épicas, CU06) | Sin acta | Foto y PDF adjuntos al lote, más el SAM | Lotes | Simplificado y fusionado | Por aprobar | C-07 | Migración `00` |
| R-09 | Prendas (15 HU, CU07) | Sin acta | Sin módulo; quedan el tipo de prenda y el desglose | Lotes, Tallas, Colores | Eliminado como módulo | Por aprobar | C-06 | Migración `00` |
| R-10 | Módulos: nombre y ubicación (16 HU, CU09) | Sin acta | Puestos y umbral de cumplimiento; tablero del día | Módulos | Modificado | Por aprobar | C-11 | Migración `00b` |
| R-11 | Empleados: supervisores y operarios con módulo asignado (18 HU, CU08) | A1: la productividad se mide por módulo | Catálogo de operarias sin módulo fijo ni especialidad | Operarias | Modificado | Parcial (A1) | C-08, C-23 | Migración `00k` |
| R-12 | Asignación de personal operativo (18 HU, CU10) | Sin acta | Nómina diaria por jornada, con operarias anónimas | Inicio de jornada | Reemplazado | Por aprobar | C-08 | `jornada.routes.js` |
| R-13 | Órdenes con módulo asignado y estado Cancelado (27 HU, CU11) | Sin acta | Orden sin módulo; número, prioridad y fechas automáticos; tres estados | Órdenes de producción | Modificado | Por aprobar | C-12, C-15, C-16, C-21 | `lib/plan.js`, `ordenes.routes.js` |
| R-14 | Registro de producción por módulo, fecha y turno (27 HU, CU12) | A1: productividad por módulo | Rejilla por franja con meta calculada, incidencia obligatoria y paradas | Registrar producción, Tablero por módulo | Modificado | Parcial (A1) | C-01 a C-04, C-22 | `captura.routes.js` |
| R-15 | El operario edita su propia producción (6 HU) | A1: se simplifica la productividad individual | No existe; el rol Operario solo consulta | — | Eliminado | Parcial (A1) | C-01 | `02_seed_bgoat.sql` |
| R-16 | Indicadores (17 HU, CU13) | A1: tablero de productividad diaria por módulo | Eficiencia, cumplimiento, los dos SAM, causas, tendencia y órdenes en riesgo | Panel | Fusionado | Parcial (A1) | C-10, C-27 | `indicadores.routes.js` |
| R-17 | Reportes con exportación a PDF y Excel (23 HU, CU14) | Sin cambio | Reportes dentro del Panel; exporta solo CSV | Panel | Parcial | — | C-10 | `shared/utils/exportar.js` |
| R-18 | Gestión y reportes de máquinas (facilitación gráfica, Story Mapping) | A1: se simplifica la gestión de máquinas | No existe | — | Descartado | Aprobado (A1) | — | — |
| R-19 | Reportes y filtros por turno | Sin acta | No existe el turno; hay horario de planta por franjas | — | Eliminado | Por aprobar | C-04 | `jornada_franjas` |
| R-20 | Control de calidad por operario o por operación | A2: único ajuste pedido por el cliente | Unidades defectuosas por módulo y franja; causa "Reproceso por calidad" | Registrar producción, Panel | Pendiente | Aprobado (A2) | — | `registros_horarios.unidades_defectuosas` |
| R-21 | App móvil para consultar indicadores y exportar PDF (20 HU, CU15) | A1: la usará sobre todo el administrador para consultar | App de captura: jornada, registro, tablero, lotes y órdenes; sin exportación | App móvil | Modificado | Por aprobar | C-08 | `movil/lib/` |
| R-22 | Rol Supervisor (todos los documentos) | Sin acta | Rol Digitadora | Roles | Modificado | Por aprobar | C-09 | `02_seed_bgoat.sql` |
| R-23 | Interfaz en tono claro | A2: el dueño eligió tono claro | Tema claro, con modo oscuro opcional | Panel web | Vigente | Aprobado (A2) | C-26 | `shared/styles/paleta.css` |
| R-24 | No eliminar registros con historial (ficha) | Sin cambio | Los catálogos se desactivan; una orden con producción no se elimina | Varios | Vigente | — | — | `config/resources.js`, `ordenes.routes.js` |
| R-25 | Alertas (objetivo específico de la ficha) | Sin cambio | Recordatorio horario, órdenes en riesgo y aviso de ajuste de entrega, en pantalla | Registrar producción, Panel | Parcial | — | — | `useRecordatorioHora`, `OrdenesRiesgo.jsx` |

---

## 2. Funcionalidades nuevas

No tienen equivalente en el planteamiento inicial. Ninguna tiene acta.

| ID | Funcionalidad | Módulo actual | Cambio | Evidencia en el código |
| --- | --- | --- | --- | --- |
| N-01 | Asistente de inicio de jornada con operarias anónimas | Inicio de jornada | C-08 | `jornada.routes.js` |
| N-02 | Incidencias con tipo y responsable | Incidencias | C-03, C-23 | `causas_desviacion`, `responsables` |
| N-03 | Paradas con hora de inicio y fin | Registrar producción | C-22 | `registro_minutos_perdidos` |
| N-04 | Horario de planta por franjas de duración real | Base de datos | C-04 | `jornadas`, `jornada_franjas`, `jornada_dia` |
| N-05 | Tallas y Colores con pantalla propia | Tallas, Colores | C-18 | `routes.js` del panel |
| N-06 | Desglose y captura por talla y color | Lotes, Registrar producción | C-18 | `lote_detalle_talla_color`, `registro_detalle_talla_color` |
| N-07 | Días no laborales | Días no laborales | C-19 | Migración `00i` |
| N-08 | Calculadora de SAM | Lotes | C-17 | `CalculadoraSamModal.jsx` |
| N-09 | Plan de producción: prioridad, inicio, entrega fija y aviso de ajuste | Órdenes de producción | C-21 | `lib/plan.js` |
| N-10 | Facturación meta y real por franja | Registrar producción, Panel | C-13 | Vistas de `01_schema_bgoat.sql` |
| N-11 | Recordatorio de franjas vencidas | Registrar producción | — | `GET /captura/pendientes` |
| N-12 | Registro público de cuenta y portada | Acceso | — | `auth.routes.js`, `features/landing` |
| N-13 | Curva de arranque de una orden | Órdenes de producción | — | `vw_curva_arranque` |

---

## 3. Resumen

| Estado | Requerimientos |
| --- | --- |
| Vigente | R-01, R-03, R-04, R-23, R-24 |
| Modificado o reemplazado | R-05, R-07, R-10, R-11, R-12, R-13, R-14, R-21, R-22 |
| Fusionado | R-02, R-06, R-08, R-16 |
| Eliminado o descartado | R-09, R-15, R-18, R-19 |
| Parcial | R-17, R-25 |
| Pendiente | R-20 |

De los 25 requerimientos originales, 13 cambiaron sin acta y están por
aprobar. El único requerimiento pedido por el cliente que no se ha construido
es el control de calidad por operario o por operación (R-20).

---

## 4. Registro de este documento

| Versión | Fecha | Cambio |
| --- | --- | --- |
| 1.0 | 13 nov 2026 | Primera versión, a partir del diagnóstico documental |
