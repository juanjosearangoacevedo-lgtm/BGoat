# Documentación de BGoat

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Código de referencia:** commit `73e59e5`

Este índice dice qué documento responde cada pregunta. Cada dato vive en un
solo documento; los demás lo enlazan.

## Por dónde empezar

| Si quieres saber… | Lee |
| --- | --- |
| Qué es BGoat y cómo funciona hoy | [01 · Documento maestro](01_documento_maestro.md) |
| Por qué el sistema es distinto al planteamiento inicial | [02 · Evolución del proyecto](02_evolucion_del_proyecto.md) |
| Qué debe hacer el sistema y bajo qué reglas | [03 · Requerimientos y reglas de negocio](03_requerimientos_y_reglas.md) |
| Qué pasó con cada requerimiento original | [04 · Matriz de trazabilidad](04_matriz_de_trazabilidad.md) |
| Cómo está construido y desplegado | [05 · Arquitectura](05_arquitectura.md) |
| Qué tablas hay y qué guarda cada columna | [06 · Modelo de datos](06_modelo_de_datos.md) |

## Cómo poner a andar cada pieza

Estos documentos viven junto al código que describen:

| Documento | Contenido |
| --- | --- |
| [`../README.md`](../README.md) | Qué es el proyecto y arranque rápido |
| [`../backend/README.md`](../backend/README.md) | Instalar, configurar y extender la API |
| [`../frontend/README.md`](../frontend/README.md) | Instalar y extender el panel web |
| [`../movil/README.md`](../movil/README.md) | Instalar y correr la app móvil |
| [`../DESPLIEGUE.md`](../DESPLIEGUE.md) | Operación del servidor: actualizar, migrar, respaldar |
| [`../database/04_mapeo_frontend_bd.md`](../database/04_mapeo_frontend_bd.md) | Qué pantalla usa qué endpoint y qué tabla |

## Documentos históricos

| Documento | Qué es |
| --- | --- |
| [Diagnóstico documental del 13 de noviembre de 2026](historico/2026-11-13_diagnostico_documental.md) | La comparación entre la documentación inicial, las actas y el código, hecha antes de esta actualización |
| `DISENO_CONCEPTUAL.md` (fuera del repositorio, en la carpeta que contiene `APP_BGoat`) | El análisis del problema del que salió el modelo. Se conserva con una sección que indica qué cambió después |
| `RESUMEN_BGOAT.md` (misma carpeta) | Estado del proyecto al 18 de septiembre de 2026. Lo reemplaza el documento maestro |

## Entregables institucionales (SENA)

La ficha de proyecto, las historias de usuario, el Story Mapping, el Product
Backlog, los casos de uso y el manual técnico se entregan en Word y Excel con
el formato del SENA. Viven **fuera del repositorio**, en la carpeta
`Documentacion SENA actualizada` junto a `APP_BGoat`, por dos razones: son
archivos binarios, y traen datos personales (documentos de identidad y
teléfonos) que no deben terminar en un repositorio remoto.

Las actas originales del cliente están en esa misma carpeta, sin modificar.

## Reglas para mantener esta documentación

1. **Un dato, un lugar.** Los README explican cómo correr cada pieza; el
   documento maestro explica cómo funciona el negocio; el modelo de datos
   describe las tablas. Si un dato ya está en otro documento, se enlaza.
2. **El cambio de comportamiento lleva su documento.** El mismo commit que
   cambia una regla actualiza dónde está descrita.
3. **Las decisiones se registran con su evidencia.** Cada cambio de alcance
   entra en la [evolución del proyecto](02_evolucion_del_proyecto.md) con
   fecha, motivo y el respaldo que tiene: acta firmada, comentario del código
   o ninguno.
4. **Sin acta no hay aprobación.** Lo que el cliente no ha firmado se
   documenta como implementado y pendiente de aprobación.
5. **Lo histórico no se edita.** Las actas y los documentos aprobados se
   conservan como están; lo nuevo se registra en documentos nuevos.
6. **Cada documento abre con su versión y su fecha.**
