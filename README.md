# BGoat

Sistema de gestión de producción textil para **Confecciones God's Eyes SAS**
(maquila de confección, Medellín). Proyecto de formación del SENA — Tecnología
en Análisis y Desarrollo de Software.

> **Qué es este sistema, en una frase:**
> BGoat existe para que una empresa de confección por maquila sepa cuánta
> capacidad productiva real tiene y pueda venderla sin equivocarse.

---

## El problema

Cada módulo de la planta tiene un tablero de pared donde se anota, franja por
franja, cuánto se produjo, y **se hacen las cuentas a mano**. Con 12 módulos y
una jornada de 520 minutos son cerca de 200 operaciones aritméticas al día — y
el tablero se borra cada noche.

El sistema reemplaza ese tablero. La digitadora solo digita unidades, personas
y los minutos de parada; el resto lo calcula la base de datos:

```
minutos_disponibles = personas_presentes × minutos_franja
meta_hora           = minutos_disponibles / sam_pactado
cumplimiento        = unidades_producidas / meta_hora
sam_observado       = minutos_disponibles / unidades_producidas
facturacion_real    = unidades_producidas × precio_aplicado
```

Comparar el **SAM pactado** (lo que el cliente paga por prenda) contra el
**SAM observado** (lo que de verdad cuesta) es el producto principal: dice en
qué contratos la empresa gana y en cuáles pierde.

---

## El día de la digitadora

Todo el sistema está ordenado alrededor de una sola persona y una sola rutina:

```
INICIA SESIÓN
      ↓
ABRE LA JORNADA DEL MÓDULO   →  módulo · cuántas operarias · quiénes
      ↓                          (identificadas o anónimas)
ESCOGE CLIENTE Y LOTE        →  el lote trae la referencia, el SAM,
      ↓                          su ficha técnica y su desglose por
      ↓                          talla y color
INICIA PRODUCCIÓN            →  el módulo toma la orden del lote
      ↓
CADA HORA  →  unidades por talla y color + paradas e incidencia si las hubo
      ↓
PANEL: RESUMEN, INDICADORES Y REPORTES
```

Eso es `jornada_modulo` + `jornada_operaria` + `registros_horarios`. Una hora
solo se puede registrar si su módulo tiene jornada abierta: la jornada es la
que dice qué lote corre y con cuántas operarias, y de ahí sale el SAM.

**Las operarias pueden quedar anónimas.** A primera hora la digitadora sabe que
hay cinco máquinas andando mucho antes de saber el nombre de las cinco;
exigirle la identificación la obligaría a inventar operarias en el catálogo
para poder arrancar el día. Una operaria anónima cuenta igual para los minutos
disponibles, solo no recibe atribución individual de producción.

---

## Estructura

| Carpeta | Qué contiene |
| --- | --- |
| [`database/`](database) | Migración, esquema MySQL 8, catálogos base, datos de demostración y el mapeo con el frontend |
| [`backend/`](backend) | API en Node + Express + MySQL — ver [README](backend/README.md) |
| [`frontend/`](frontend) | Panel web en React + Vite + Tailwind — ver [README](frontend/README.md) |
| [`movil/`](movil) | App móvil en Flutter para planta — ver [README](movil/README.md) |
| [`docs/`](docs) | Documentación del sistema: cómo funciona, cómo evolucionó, requerimientos, arquitectura y modelo de datos — ver [índice](docs/README.md) |

---

## Puesta en marcha

Necesitas **MySQL 8** corriendo y **Node 18+**.

```bash
cd backend && npm install
```

Copia `backend/.env.example` a `backend/.env` y completa `DB_PASSWORD` con tu
contraseña de MySQL y `JWT_SECRET` con una cadena larga y aleatoria. Las
variables `SMTP_*` son opcionales: sin ellas, el enlace para recuperar la
contraseña se escribe en la consola del backend en vez de enviarse por correo.

```bash
cd backend && npm run db:setup -- --demo
```

```bash
cd backend && npm run dev
```

```bash
cd frontend && npm install && npm run dev
```

El panel queda en http://localhost:5173 y la API en http://localhost:4000/api.
El seed crea el usuario administrador inicial; las credenciales están en
[`backend/README.md`](backend/README.md) y **deben cambiarse en el primer
ingreso**.

`db:setup` corre los archivos de `database/` en orden: las once
**migraciones** (`00` a `00k`), el esquema, los catálogos y —con `--demo`— los
datos de prueba. Las migraciones se detectan solas: en una base nueva no hacen
nada, y en una base con un modelo anterior la convierten una sola vez (cada
una queda anotada en `migraciones`). **Saca un respaldo antes de correrlas
sobre datos reales**: `./backup.sh`.

---

## Notas

- Los archivos `.env` no se versionan. Los `.env.example` sí, sin valores reales.
- Las fichas técnicas que se suben con cada lote viven en `backend/uploads/` y
  tampoco se versionan. En producción son un volumen de Docker: sin él, un
  `docker compose up --build` se las llevaría por delante.
- Cómo funciona el sistema hoy, por qué cambió frente al planteamiento inicial
  y qué guarda cada tabla está en [`docs/`](docs/README.md).
- El análisis del problema del que salió el modelo está en el documento de
  diseño conceptual, que se mantiene fuera de este repositorio.
