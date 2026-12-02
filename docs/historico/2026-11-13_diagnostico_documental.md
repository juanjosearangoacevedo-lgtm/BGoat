# BGoat — Diagnóstico documental (Fases 1 a 6)

**Fecha:** 13 de noviembre de 2026
**Alcance:** solo lectura. No se modificó ningún archivo del proyecto, ni código ni documentos.
**Estado:** aprobado el mismo día. Se conserva como estaba al presentarlo.

> **Respuestas del responsable del proyecto a las dudas de la sección 8
> (13 de noviembre de 2026):**
>
> 1. No existen actas ni grabaciones de julio a octubre. Los cambios de esos
>    meses se documentan como implementados y pendientes de aprobación.
> 2. El nombre del cliente es **Confecciones God's Eyes SAS**.
> 3. Las actas no se modifican. El control de calidad del Acta 2 queda como
>    requerimiento pendiente.
> 4. Los entregables SENA se entregan como copias de los documentos
>    originales, ajustadas al código actual.
>
> **Cambio frente a la sección 9:** los entregables SENA y los documentos
> originales quedaron fuera del repositorio, en la carpeta
> `Documentacion SENA actualizada`, porque traen datos personales. El diseño
> conceptual y el resumen de septiembre se dejaron donde estaban.

## Fuentes contrastadas

| Fuente | Qué se revisó |
| --- | --- |
| Repositorio | `APP_BGoat`, rama `main`, commit `73e59e5` (21 oct 2026), 41 commits, sin cambios pendientes |
| Documentación histórica | Los 14 archivos del ZIP (abril a julio de 2026) |
| Actas del cliente | Las 2 actas del ZIP: 19 de mayo y 18 de junio de 2026 |
| Documentación del repositorio | 8 documentos Markdown (septiembre y octubre de 2026) |

**Cómo se marca la evidencia en este informe**

- **Acta**: decisión que consta en un acta firmada por el cliente.
- **Código**: comportamiento comprobado en el código o en la base de datos.
- **Comentario**: un comentario del código o un mensaje de commit atribuye la decisión a alguien (por ejemplo, "Reglas acordadas con Germán"). Demuestra que el equipo lo entendió así, no que el cliente lo aprobó formalmente.
- **Sin evidencia**: no hay acta ni comentario que respalde el cambio.

**Lo que no se revisó:** el prototipo de Figma y las grabaciones de las reuniones (son enlaces externos), y los criterios de aceptación de las 236 historias uno por uno; la reconciliación se hizo por subproceso.

---

## 1. Resumen del proyecto actual

BGoat es el sistema de control de producción de Confecciones God's Eyes SAS, una maquila de confección de Medellín con 12 módulos. Reemplaza el tablero de pared donde cada hora se anotaba la producción y se hacían las cuentas a mano.

El sistema gira alrededor de una rutina diaria: la digitadora abre la jornada de cada módulo, registra cada hora cuánto se produjo y el sistema calcula la meta, el cumplimiento, la eficiencia, el SAM observado y la facturación.

| Pieza | Tecnología | Dónde |
| --- | --- | --- |
| API | Node.js + Express + MySQL 8 (`mysql2`, sin ORM) | `backend/` |
| Panel web | React 18 + Vite + Tailwind 4 | `frontend/` |
| App móvil | Flutter + Provider, arquitectura limpia | `movil/` |
| Base de datos | 27 tablas, 9 vistas, 11 migraciones | `database/` |
| Despliegue | Docker Compose en un VPS (Nginx + backend + MySQL), respaldo nocturno | `docker-compose.yml`, `DESPLIEGUE.md` |

Roles: Administrador, Digitadora y Operario. Hay 51 permisos sobre 12 módulos, y el mismo catálogo filtra el menú y protege cada ruta de la API.

---

## 2. Estructura funcional actual

### 2.1 Panel web

| Grupo | Pantalla | Qué hace | Permiso |
| --- | --- | --- | --- |
| (suelto) | Panel | Tres pestañas: Resumen, Indicadores y Reportes | Panel |
| (suelto) | Tablero por módulo | El día de un módulo franja por franja, con acumulados | Captura |
| Producción | Lotes | El trabajo que llega del cliente: pedido, referencia, SAM, valor de maquila, ficha (foto y PDF) y desglose por talla y color | Lotes |
| Producción | Órdenes de producción | Programa un lote: prioridad, inicio, entrega y avance | Ordenes |
| Producción | Inicio de jornada | Asistente de cuatro pasos: módulo, cuántas operarias, quiénes, qué lote | Jornada |
| Producción | Registrar producción | Rejilla de módulos por franjas horarias | Captura |
| Planta | Clientes | Cliente y marca unificados | Clientes |
| Planta | Tallas, Colores | Catálogos del desglose del lote | Lotes |
| Planta | Módulos | Puestos y umbral de cumplimiento; muestra el tablero del día | Modulos |
| Planta | Operarias | Personal de planta | Operarios |
| Planta | Incidencias | Causas de desviación y sus responsables | Causas |
| Planta | Días no laborales | Festivos y cierres que descuenta la fecha de entrega | Ordenes |
| Configuración | Usuarios | Cuentas del sistema | Usuarios |
| Configuración | Roles y permisos | Roles y su matriz de permisos | Roles, Permisos |
| Público | Portada, ingreso, registro, recuperar y restablecer contraseña | Acceso | — |

### 2.2 App móvil

Lotes, Órdenes de producción, Inicio de jornada, Registro de producción, Tablero por módulo, un resumen del día (producción, eficiencia, jornadas en uso, franjas pendientes) y Ajustes (dirección del servidor). Usa los mismos permisos del rol. No exporta.

### 2.3 Roles

| Rol | Qué puede hacer |
| --- | --- |
| Administrador | Todo |
| Digitadora | Jornada, Captura, Lotes, Clientes, Operarios, Módulos, Incidencias y Panel completos; en Órdenes todo menos eliminar |
| Operario | Solo ver Panel, Órdenes y Jornada |

Una cuenta creada desde el registro público nace inactiva y con rol Operario; un administrador la activa y le asigna el rol.

### 2.4 Flujo principal

1. Llega un lote del cliente y se registra con su ficha y su desglose por talla y color.
2. Se crea la orden de producción del lote. Nace sin módulo.
3. Un módulo abre jornada con ese lote y en ese momento toma la orden. Ningún otro módulo puede tomarla.
4. Cada franja horaria se registran unidades, defectuosas, personas presentes y paradas.
5. El sistema calcula meta, cumplimiento, eficiencia, SAM observado y facturación, y alimenta el Panel.

### 2.5 Reglas de negocio vigentes en el código

| # | Regla | Dónde vive |
| --- | --- | --- |
| RN-01 | Sin jornada abierta no se puede registrar una hora | `captura.routes.js` |
| RN-02 | La meta no se digita: personas presentes × minutos de la franja ÷ SAM | vistas de `01_schema_bgoat.sql` |
| RN-03 | Bajo el umbral de cumplimiento del módulo, la incidencia es obligatoria | `captura.routes.js` |
| RN-04 | Las franjas no duran todas 60 minutos: 520 minutos de martes a viernes, 440 el sábado | `jornadas`, `jornada_franjas`, `jornada_dia` |
| RN-05 | El código del lote lo asigna el sistema (`LT-AAAA-NNNN`) | `lib/lotes.js` |
| RN-06 | Un lote necesita al menos uno de: número de pedido, código o nombre de referencia | `lib/lotes.js` |
| RN-07 | Toda fila del desglose lleva talla, color y cantidad; la cantidad del lote es la suma | `lotes.routes.js` |
| RN-08 | Un lote sin SAM no deja abrir la jornada | `jornada.routes.js` |
| RN-09 | Una orden la trabaja un solo módulo; si otro intenta tomarla, la API responde 409 | `jornada.routes.js` |
| RN-10 | Lote y orden tienen tres estados: Pendiente, En proceso y Finalizado. Finalizado lo pone el sistema | migración `00g` |
| RN-11 | La prioridad de la orden es su posición en la cola, por fecha de recepción del lote | `lib/plan.js` |
| RN-12 | El inicio de la orden es el día en que se abre la primera jornada; la entrega se calcula desde ahí y queda fija | `lib/plan.js` |
| RN-13 | La entrega solo se recalcula si cambian las personas y alguien decide ajustarla | `lib/plan.js`, `ordenes.routes.js` |
| RN-14 | Las operarias de una jornada pueden quedar anónimas: cuentan para la meta, no para la atribución individual | `jornada_operaria` |
| RN-15 | Cinco intentos fallidos bloquean la cuenta 15 minutos; cada acceso queda auditado | `auth.routes.js`, `sesiones_acceso` |

---

## 3. Módulos fusionados, modificados, eliminados y nuevos

| Planteamiento original | Hoy | Tipo de cambio |
| --- | --- | --- |
| Roles | Roles y permisos | Vigente |
| Permisos (subproceso propio) | Dentro de Roles y permisos, sin pantalla | Fusionado |
| Usuarios | Usuarios | Vigente |
| Acceso | Acceso, más registro público, bloqueo y auditoría | Vigente, ampliado |
| Clientes y Marcas (dos subprocesos) | Clientes | Fusionado |
| Lotes | Lotes: absorbe pedido, referencia, ficha técnica y prenda | Modificado, ampliado |
| Fichas técnicas de prendas | Foto y PDF adjuntos al lote, más el SAM | Simplificado y fusionado |
| Prendas | Sin módulo; quedan el tipo de prenda y el desglose por talla y color | Eliminado como módulo |
| Módulos | Módulos: solo puestos y umbral; lo demás se calcula | Modificado |
| Empleados (supervisores y operarios) | Operarias; el supervisor desaparece | Modificado |
| Asignación de personal operativo | Nómina diaria dentro de Inicio de jornada | Reemplazado |
| Órdenes de producción | Órdenes sin módulo, con número, prioridad y fechas automáticos | Modificado |
| Producción | Registrar producción (rejilla horaria) y Tablero por módulo | Modificado |
| Indicadores, Reportes y Dashboards | Panel, con tres pestañas | Fusionado |
| Gestión móvil (consulta de indicadores) | App de captura y consulta | Modificado |
| Gestión de máquinas (facilitación gráfica) | No existe | Descartado (Acta 1) |
| Rol Supervisor | Rol Digitadora | Modificado |

**Nuevos, sin equivalente en el planteamiento original:** Inicio de jornada, Incidencias con responsables, paradas con hora de inicio y fin, horario de planta por franjas, Tallas, Colores, Días no laborales, calculadora de SAM, plan de producción (prioridad, inicio y entrega), facturación por franja, recordatorio horario, portada pública y despliegue con respaldos.

---

## 4. Diferencias entre la documentación histórica y el estado actual

### 4.1 Inventario del ZIP

| # | Documento | Fecha | Contenido | Estado |
| --- | --- | --- | --- | --- |
| 1 | Ficha de proyecto v3.0 (PDF y Word) | 28 may y 4 jun 2026 | Problema, objetivos, alcance por subproceso, entregables por sprint | Aprobada por comité el 28/05/2026. Alcance desactualizado. PDF y Word con el mismo contenido en lo revisado |
| 2 | Facilitación gráfica (PNG) | 28 abr 2026 | Infografía "Sistema de gestión sector textil" | Desactualizada: incluye gestión de máquinas y logos de marcas que no son las del cliente |
| 3 | Story Mapping (Excel) | 9 jun 2026 | 15 columnas por 3 roles | Desactualizado |
| 4 | Matriz de historias de usuario (Excel) | 18 jun 2026 | 276 épicas, 236 historias con criterios | Desactualizada e incompleta |
| 5 | Prototipo Figma (Word) | 2 jul 2026 | Solo un enlace; el archivo se llama "Documento sin título" | Incompleto |
| 6 | Product Backlog (Excel) | 23 jun 2026 | 3 sprints, 58 ítems | Desactualizado e incompleto |
| 7 | Acta 1 y asistencia | 19 may 2026 | Reunión de inicio y levantamiento | Evidencia histórica; se conserva |
| 8 | Acta 2 y asistencia | 18 jun 2026 | Presentación del prototipo | Evidencia histórica; asistencia sin diligenciar del todo |
| 9 | Diagramas de casos de uso (Word) | 9 jun 2026 | 15 diagramas como imagen | Desactualizados |
| 10 | Documentación de casos de uso (Word) | 1 jul 2026 | 15 formatos | Desactualizada e incompleta |
| 11 | Manual técnico v01 (Word) | 2 jul 2026 | Plantilla SENA | Casi vacío |

### 4.2 Hallazgos por documento

**Ficha de proyecto**
- El cliente figura como "Sygo S.A.S" y la descripción habla de "Confecciones God's Eyes SAS".
- El alcance describe Marcas, Prendas y Fichas técnicas como subprocesos propios, supervisores, módulo asignado por empleado, órdenes con módulo y estado Cancelado, y exportación a PDF y Excel.
- La fecha de terminación es el 10/11/2026, ya vencida.
- Solo tiene visto bueno de Requisitos; Análisis, Modelado y Proyecto 1 están en blanco.
- Su propio control de cambios dice que la tabla de vistos buenos existe para "evitar cambios de alcance, sin previa autorización del cliente".

**Matriz de historias de usuario**
- Lotes y Fichas técnicas tienen 40 épicas y ninguna historia.
- Clientes y Permisos no aparecen, aunque están en la ficha.
- El título de la hoja de historias dice "PROYECTO NOMBRE DE PROYECTO".
- Las historias salen de una plantilla (la misma lista de acciones por módulo), con arrastres como "Ver detalle de marca" dentro de Roles y Usuarios.
- 80 de las 236 historias pertenecen a los roles Supervisor (60) y Operario (20), que hoy no existen con ese alcance.

**Product Backlog**
- Cubre Roles, Usuarios, Acceso, Marcas, Prendas y Operarios; faltan los demás módulos.
- Los 58 ítems están en "TODO - No iniciado", aunque Roles, Usuarios, Acceso y Operarios están construidos.
- Los sprints van del 1 de julio al 20 de octubre de 2026.

**Casos de uso**
- Los 15 formatos comparten la misma secuencia normal, las mismas excepciones, reglas y comentarios, copiados del caso "Gestión de Usuarios". Solo cambian el título, la descripción y los actores.
- Faltan casos para Clientes, Inicio de jornada, Incidencias y los demás módulos nuevos.

**Manual técnico**
- Portada sin completar ("Instructor Xxxxxx", "Día de mes de año").
- Vacíos: diagramas C4 de contenedor, componentes y despliegue, modelo de datos, script, seguridad, requerimientos mínimos y bibliografía.
- El diccionario de datos conserva el ejemplo de la plantilla (`IdVenta`, `IdVendedor`).
- El diagrama de contexto muestra los actores Supervisor y Operario y un "generador de reportes PDF y Excel" externo que no existe.

**Actas**
- Solo hay dos, aunque ambas acuerdan seguimiento mensual. No hay acta de julio, agosto, septiembre ni octubre, que es cuando ocurrieron casi todos los cambios.
- El campo "ACTA No." está vacío en las dos.
- La asistencia del Acta 2 no tiene fecha ni el nombre del proyecto, y no lista al cliente.

### 4.3 Documentación del repositorio

Es la más cercana al sistema real, pero también quedó atrás. Los hallazgos concretos:

| Documento | Qué no coincide |
| --- | --- |
| `RESUMEN_BGOAT.md` (18 sep) | 24 tablas (son 27); 8 recursos genéricos (son 10); no menciona la app móvil; menú viejo; pendientes ya resueltos |
| `database/04_mapeo_frontend_bd.md` | 24 tablas; no nombra `dias_no_laborales`, `registro_detalle_talla_color` ni `responsables`; describe 8 estados del lote (son 3) y el desglose como opcional (es obligatorio); dice que Tallas y Colores no tienen pantalla |
| `backend/README.md` | `db:setup` corre 13 archivos, no 4; 10 recursos genéricos, no 8; faltan `lib/correo.js`, `lib/plan.js` y las variables `SMTP_*` |
| `frontend/README.md` | El árbol omite Tallas, Colores y Días no laborales; desglose descrito como opcional; exportación descrita como inexistente |
| `README.md` | Repite los 4 archivos de `db:setup` |
| `DESPLIEGUE.md` | Dice "los trece" archivos y luego "los cinco"; no menciona las variables de correo |
| `movil/README.md` | No lista pantallas, pruebas ni lo agregado en octubre |
| `DISENO_CONCEPTUAL.md` (11 sep) | La tabla de estado dice que el núcleo "no existe"; afirma que no hay franjas de duración variable; dice que tallas y colores se eliminaron |

---

## 5. Matriz de trazabilidad

Los requerimientos originales salen de la ficha, el Story Mapping, la matriz de historias (HU) y los casos de uso (CU). El número entre paréntesis es la cantidad de historias del subproceso.

| ID | Requerimiento original | Decisión con el cliente | Funcionalidad actual | Módulo actual | Estado | Evidencia | Documentos a actualizar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | Gestión de roles (14 HU, CU01) | Sin cambio | CRUD de roles y matriz de permisos | Roles y permisos | Vigente | Código: `roles.routes.js` | HU, CU, diagrama |
| R-02 | Permisos como subproceso propio (ficha) | Sin acta | Sin pantalla; se consultan y editan desde cada rol | Roles y permisos | Fusionado | Comentario: commit `da24cc3`, "Correcciones del profesor" | Ficha, HU, CU |
| R-03 | Gestión de usuarios (11 HU, CU02) | Sin cambio | CRUD, activar e inactivar, contraseña con bcrypt | Usuarios | Vigente | Código: `usuarios.routes.js` | HU, CU |
| R-04 | Acceso: ingreso, cierre, recuperación, bloqueo y auditoría (14 HU, CU03) | Sin cambio | Implementado; el correo se envía si hay SMTP configurado | Acceso | Vigente | Código: `auth.routes.js`, `lib/correo.js` | HU, CU, manual técnico |
| R-05 | Verificación de cuenta (Story Mapping) | Sin evidencia | El registro crea la cuenta inactiva; un administrador la activa | Acceso | Modificado, por confirmar | Código: `auth.routes.js` | HU, CU |
| R-06 | Clientes (ficha) y Marcas (16 HU, CU04) | Sin acta | Una sola entidad cliente-marca | Clientes | Fusionado, por confirmar | Código: migración `00` | Ficha, HU, Story Mapping, CU, backlog |
| R-07 | Lotes (20 épicas sin HU, CU05) | Sin acta | Lote con pedido, referencia, SAM, valor de maquila, ficha y desglose obligatorio; código automático | Lotes | Modificado | Comentario: "Germán: toda producción se trabaja por talla y color" (`lotes.routes.js`) | Ficha, HU (crear), CU |
| R-08 | Fichas técnicas con materiales, operaciones, máquina y medidas (20 épicas, CU06) | Sin acta | Foto y PDF adjuntos al lote, más el SAM | Lotes | Simplificado y fusionado, por confirmar | Código: migración `00` | Ficha, HU, Story Mapping, CU |
| R-09 | Prendas (15 HU, CU07) | Sin acta | Sin módulo; tipo de prenda y desglose por talla y color | Lotes, Tallas, Colores | Eliminado como módulo, por confirmar | Código: migración `00` | Ficha, HU, Story Mapping, CU, backlog |
| R-10 | Módulos: nombre y ubicación (16 HU, CU09) | Sin acta | Puestos y umbral de cumplimiento; tablero del día | Módulos | Modificado | Código: migración `00b` | HU, CU |
| R-11 | Empleados: supervisores y operarios con módulo asignado (18 HU, CU08) | Acta 1: la productividad se mide por módulo | Catálogo de operarias sin módulo fijo ni especialidad | Operarias | Modificado | Acta 1; Código: migración `00k` | Ficha, HU, CU |
| R-12 | Asignación de personal operativo (18 HU, CU10) | Sin acta | Nómina diaria por jornada, con operarias anónimas | Inicio de jornada | Reemplazado, por confirmar | Código: `jornada.routes.js` | HU, Story Mapping, CU |
| R-13 | Órdenes con módulo asignado y estado Cancelado (27 HU, CU11) | Sin acta | Orden sin módulo; número, prioridad y fechas automáticos; tres estados; entrega fija | Órdenes de producción | Modificado, por confirmar | Comentario: "Reglas acordadas con Germán (revisión de octubre)" (`lib/plan.js`) | Ficha, HU, CU |
| R-14 | Registro de producción por módulo, fecha y turno (27 HU, CU12) | Acta 1: productividad por módulo | Rejilla por franja horaria con meta calculada, incidencia obligatoria y paradas | Registrar producción, Tablero por módulo | Modificado | Acta 1; Código: `captura.routes.js` | HU, CU |
| R-15 | El operario edita su propia producción (6 HU) | Acta 1: se simplifica la productividad individual | No existe; el rol Operario solo consulta | — | Eliminado, por confirmar | Acta 1; Código: seed | HU, Story Mapping, CU |
| R-16 | Indicadores (17 HU, CU13) | Acta 1: tablero de productividad diaria por módulo | Pestaña del Panel: eficiencia, cumplimiento, los dos SAM, causas, tendencia y órdenes en riesgo | Panel | Fusionado | Acta 1; Código: `indicadores.routes.js` | HU, CU |
| R-17 | Reportes con exportación a PDF y Excel (23 HU, CU14) | Sin cambio | Pestaña Reportes; solo exporta CSV | Panel | Implementado parcialmente | Código: `shared/utils/exportar.js` | Ficha o backlog, según se decida |
| R-18 | Gestión y reportes de máquinas (facilitación, Story Mapping) | Acta 1: se simplifica la gestión de máquinas | No existe | — | Descartado | Acta 1 | Facilitación, Story Mapping, HU |
| R-19 | Reportes y filtros por turno | Sin evidencia | No existe el turno; hay horario de planta por franjas | — | Eliminado, por confirmar | Código: `jornada_franjas` | HU, Story Mapping |
| R-20 | Control de calidad por operario o por operación | Acta 2: único ajuste pedido por el cliente | Unidades defectuosas por módulo y hora, porcentaje de defectos y la causa "Reproceso por calidad" | Registrar producción, Panel | Implementado parcialmente | Acta 2; Código: `registros_horarios.unidades_defectuosas` | Backlog, HU |
| R-21 | App móvil para consultar indicadores y exportar PDF (20 HU, CU15) | Acta 1: la usará sobre todo el administrador para consultar | App de captura: jornada, registro, tablero, lotes y órdenes; sin exportación | App móvil | Modificado, por confirmar | Acta 1; Código: `movil/lib` | Ficha, HU, CU |
| R-22 | Rol Supervisor (todos los documentos) | Sin acta | Rol Digitadora | Roles | Modificado, por confirmar | Código: seed, migración `00` | Todos |
| R-23 | Interfaz en tono claro | Acta 2: el dueño eligió tono claro | Tema claro, con modo oscuro opcional | Panel web | Vigente, ampliado | Acta 2; Código: commits del 9 y 10 de octubre | Manual técnico |
| R-24 | No eliminar registros con historial (ficha) | Sin cambio | No se verificó regla por regla | Varios | Por verificar | — | Reglas de negocio |
| R-25 | Alertas (objetivo específico de la ficha) | Sin cambio | Recordatorio horario, órdenes en riesgo y aviso de ajuste de entrega, todos en pantalla | Registrar producción, Panel | Implementado parcialmente | Código | Backlog |
| N-01 | — | Sin acta | Asistente de inicio de jornada | Inicio de jornada | Nuevo | Código | HU, CU, Story Mapping |
| N-02 | — | Sin acta | Incidencias con responsables y paradas con hora | Incidencias, Registrar producción | Nuevo | Comentario: commit `da24cc3` | HU, CU |
| N-03 | — | Sin acta | Horario de planta por franjas (sin pantalla) | Base de datos | Nuevo | Código | Modelo de datos |
| N-04 | — | Sin acta | Tallas y Colores con pantalla propia | Tallas, Colores | Nuevo | Código: `routes.js` | HU, CU |
| N-05 | — | Sin acta | Días no laborales | Días no laborales | Nuevo | Código: migración `00i` | HU, CU |
| N-06 | — | Sin acta | Calculadora de SAM a partir del precio pactado | Lotes | Nuevo | Comentario: cita el documento "Proyecto SENA-GODS EYES Septiembre 2026.xlsx" | HU, reglas de negocio |
| N-07 | — | Sin acta | Plan de producción: prioridad, inicio, entrega fija y aviso de ajuste | Órdenes de producción | Nuevo | Comentario: `lib/plan.js` | HU, reglas de negocio |
| N-08 | — | Sin acta | Facturación meta y real por franja | Registrar producción, Panel | Nuevo | Código: vistas | HU |
| N-09 | — | Sin evidencia | Registro público de cuenta y portada | Acceso | Nuevo | Código | HU, CU |

---

## 6. Documentos que deben actualizarse

| Documento | Qué necesita |
| --- | --- |
| Ficha de proyecto | Versión 4: cliente, alcance por subproceso, roles, fecha de terminación, control de cambios. La v3 aprobada se conserva intacta |
| Matriz de historias de usuario | Nueva versión: retirar o marcar las historias de Marcas, Prendas, Asignación, máquinas y turno; reescribir las de Supervisor como Digitadora; agregar Clientes, Lotes, Jornada, Incidencias y los demás nuevos |
| Story Mapping | Nueva versión con los módulos y roles actuales |
| Product Backlog | Estados reales por ítem, módulos que faltan y pendientes verdaderos |
| Diagramas y documentación de casos de uso | Rehacer: actores, casos de los módulos actuales y secuencias propias de cada caso |
| Manual técnico | Versión 2: completar arquitectura, modelo de datos, diccionario, seguridad y requerimientos |
| Facilitación gráfica | Rehacer o conservar solo como histórica |
| Los 6 documentos del repositorio | Corregir las cifras y descripciones de la sección 4.3 |
| `DISENO_CONCEPTUAL.md` | No reescribir: agregar una sección fechada con lo que se resolvió y lo que cambió |

---

## 7. Documentos nuevos que deben crearse

| Documento | Para qué |
| --- | --- |
| Documento maestro del sistema | Cómo funciona BGoat hoy: módulos, flujos, roles, reglas. Reemplaza a `RESUMEN_BGOAT.md` |
| Evolución del proyecto | Del planteamiento inicial al estado actual, con el control de cambios y decisiones, fechado y con su evidencia |
| Requerimientos y reglas de negocio | Requerimientos funcionales, no funcionales y reglas en un solo lugar |
| Matriz de trazabilidad | La de la sección 5, mantenida como documento |
| Arquitectura | Diagramas C4 (contexto, contenedores, componentes) y despliegue |
| Modelo de datos | Diagrama entidad-relación y diccionario de las 27 tablas y 9 vistas |
| Borrador de acta de cambios de alcance | Para que el cliente revise y firme los cambios que hoy no tienen acta. No se da por aprobado nada hasta que lo firme |

El manual de usuario, la documentación de pruebas y el informe de calidad figuran como entregables de los sprints 10 y 11 de la ficha. No existen todavía; quedan fuera de esta propuesta salvo que se pidan.

---

## 8. Contradicciones y dudas pendientes

**Bloquean la actualización**

1. **Faltan las actas de julio a octubre.** Casi todos los cambios (fusiones, flujo de jornada, órdenes sin módulo, tres estados, desglose obligatorio, plan de entrega) solo tienen como respaldo comentarios del código y mensajes de commit. ¿Existen actas, grabaciones o mensajes que no vinieron en el ZIP?
2. **Dos orígenes de los cambios de octubre.** El commit del 6 de octubre se titula "Correcciones del profesor" y los comentarios del mismo código hablan de reglas "acordadas con Germán". Hay que separar qué pidió el instructor y qué aprobó el dueño.
3. **Nombre del cliente.** La ficha dice "Sygo S.A.S"; el resto dice "Confecciones God's Eyes SAS".
4. **Control de calidad (Acta 2).** El cliente pidió calidad por operario o por operación. Hoy solo hay defectuosas por módulo y hora. ¿Está pendiente o se descartó?
5. **Uso de la app móvil (Acta 1).** Se acordó que sería sobre todo para que el administrador consultara indicadores. Hoy es el instrumento de captura. ¿Lo aprobó el cliente?
6. **Formato de entrega.** Los documentos SENA son Word y Excel; los del repositorio son Markdown. Hay que decidir en qué formato se entrega cada uno.

**No bloquean, pero cambian el contenido**

7. **Rol Operario.** Los documentos originales le dan 20 historias; hoy solo consulta. ¿Las operarias van a usar el sistema?
8. **Supervisor por Digitadora.** No hay acta del cambio de rol.
9. **Exportación.** La ficha pide PDF y Excel; existe solo CSV. ¿Queda como pendiente o se acepta?
10. **Fecha de terminación.** La ficha dice 10/11/2026.
11. **Product Backlog.** No se puede saber desde el código quién hizo cada ítem ni en qué sprint.
12. **Horario del lunes.** El tablero de la empresa dice "martes a viernes"; el lunes usa hoy ese mismo horario sin confirmación.
13. **Términos y condiciones.** El caso de uso de ejemplo del manual exige aceptarlos al crear un usuario. No está implementado y parece texto de la plantilla.

**Observaciones sobre el código (se registran, no se corrigen)**

- `endpoints.js` comenta que Tallas y Colores no tienen pantalla propia; sí la tienen.
- El commit `da24cc3` nombra la migración `00j_migracion_correcciones_octubre.sql`; el archivo es `00k`.
- Días no laborales se protege con el permiso de Órdenes, y Tallas y Colores con el de Lotes. Es intencional, pero no se deduce del menú.
- La credencial inicial del administrador aparece en cinco documentos del repositorio.
- Producción se sirve por HTTP sin cifrar (lo registra `DESPLIEGUE.md`).
- Pruebas automáticas: 11 en el backend (solo reglas del lote), tres archivos en la app móvil, ninguna en el panel web.

---

## 9. Propuesta de estructura documental definitiva

```text
APP_BGoat/
  README.md                         entrada: qué es y cómo arrancarlo
  DESPLIEGUE.md                     operación del servidor
  backend/README.md                 cómo correr y extender la API
  frontend/README.md                cómo correr y extender el panel
  movil/README.md                   cómo correr y extender la app
  database/04_mapeo_frontend_bd.md  pantalla → endpoint → tabla
  docs/
    README.md                       índice de toda la documentación
    01_documento_maestro.md         cómo funciona BGoat hoy
    02_evolucion_del_proyecto.md    historia y control de cambios
    03_requerimientos_y_reglas.md   funcionales, no funcionales y reglas
    04_matriz_de_trazabilidad.md    requerimiento → decisión → estado
    05_arquitectura.md              C4 y despliegue
    06_modelo_de_datos.md           entidad-relación y diccionario
    sena/                           entregables en formato institucional
      Ficha de proyecto v4.docx
      Matriz de historias de usuario v3.xlsx
      Story Mapping v2.xlsx
      Product Backlog v2.xlsx
      Casos de uso v2.docx
      Manual técnico v2.docx
      Borrador - Acta de cambios de alcance.docx
    historico/                      el ZIP tal como está, sin tocar
      DISENO_CONCEPTUAL.md          con su sección de estado añadida
```

**Reglas para que no se vuelva a desincronizar**

- Cada dato vive en un solo documento; los demás enlazan. Los README dicen cómo correr cada pieza; el documento maestro dice cómo funciona el negocio.
- Los entregables SENA se derivan de `docs/`: primero se corrige la fuente y después el formato institucional.
- `historico/` no se edita. Las decisiones nuevas se registran en la evolución del proyecto con su fecha y su evidencia.
- Lo que no tenga acta firmada se documenta como implementado y pendiente de aprobación, no como aprobado.
- Cada documento abre con su versión y su fecha de actualización.

`RESUMEN_BGOAT.md` se retira: su contenido vigente pasa al documento maestro y su parte histórica a la evolución del proyecto.
