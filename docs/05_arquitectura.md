# BGoat — Arquitectura

**Versión:** 1.0 · **Actualizado:** 13 de noviembre de 2026 · **Código de referencia:** commit `73e59e5`

Este documento describe cómo está construido BGoat: sus piezas, cómo se
comunican, cómo se organiza el código de cada una y cómo se despliega. Los
diagramas siguen el modelo C4 (contexto, contenedores, componentes).

Cómo instalar cada pieza está en su README; cómo operar el servidor, en
[`../DESPLIEGUE.md`](../DESPLIEGUE.md).

---

## 1. Contexto

Quién usa el sistema y con qué se conecta.

```mermaid
flowchart LR
    admin([Administrador<br/>configura y consulta])
    digit([Digitadora<br/>abre jornadas y captura])
    oper([Operario<br/>consulta])
    bgoat[BGoat<br/>Control de producción<br/>de confección]
    correo[(Servicio de correo SMTP<br/>externo)]

    admin --> bgoat
    digit --> bgoat
    oper --> bgoat
    bgoat -->|enlace para restablecer<br/>la contraseña| correo
```

El único sistema externo es el servicio de correo, que se usa para recuperar
la contraseña. Los reportes se generan dentro del propio panel web.

---

## 2. Contenedores

Las piezas que se ejecutan y cómo se hablan.

```mermaid
flowchart TB
    subgraph cliente[Dispositivos de los usuarios]
        nav[Navegador<br/>Panel web · React 18]
        app[App móvil<br/>Flutter]
    end

    subgraph servidor[Servidor · Docker Compose · proyecto bgoat]
        web[web · Nginx<br/>sirve el panel compilado<br/>y enruta /api]
        api[backend · Node 22 + Express<br/>API REST · puerto interno 3000]
        db[(db · MySQL 8<br/>27 tablas · 9 vistas)]
        fichas[(volumen fichas<br/>fotos y PDF de los lotes)]
    end

    smtp[(Correo SMTP)]

    nav -->|HTTP · puerto público 8080| web
    app -->|HTTP · /api| web
    web -->|/api| api
    api -->|mysql2| db
    api --> fichas
    api -->|nodemailer| smtp
```

| Contenedor | Tecnología | Responsabilidad |
| --- | --- | --- |
| Panel web | React 18, Vite 6, Tailwind 4 | Interfaz de administración y captura |
| App móvil | Flutter, Provider | Captura y consulta en planta |
| `web` | Nginx | Sirve el panel compilado y reenvía `/api` al backend |
| `backend` | Node.js 22, Express 4 | Autenticación, permisos y reglas de negocio |
| `db` | MySQL 8 | Datos y cálculos (vistas) |
| Volumen `fichas` | Sistema de archivos | Fotos y PDF de las fichas técnicas |

Solo `web` está expuesto. La base de datos no publica ningún puerto.

**Dónde vive cada cosa.** Los cálculos (meta, cumplimiento, eficiencia, SAM
observado, facturación) están en las vistas de MySQL. Las reglas de negocio
están en la API. El panel y la app muestran y envían datos; no recalculan ni
repiten reglas.

---

## 3. Componentes

### 3.1 API (`backend/`)

```mermaid
flowchart TB
    server[server.js<br/>CORS · JSON · /api · 404 · manejo de errores]
    index[routes/index.js<br/>monta todas las rutas]
    auth[middleware/auth.js<br/>requiereAuth · requierePermiso]
    propias[Rutas con lógica propia<br/>auth · usuarios · roles · ordenes<br/>jornada · captura · indicadores · lotes]
    crud[lib/crud.js<br/>fábrica de rutas REST]
    recursos[config/resources.js<br/>10 recursos declarados]
    lib[lib/<br/>http · lotes · plan · filtros · fechas · correo]
    dbjs[config/db.js<br/>pool de conexiones]
    mysql[(MySQL)]

    server --> index
    index --> auth
    index --> propias
    index --> crud
    recursos --> crud
    propias --> lib
    crud --> lib
    propias --> dbjs
    crud --> dbjs
    lib --> dbjs
    dbjs --> mysql
```

```text
backend/
  src/
    server.js              arranque, CORS, manejador central de errores
    config/
      env.js               variables de entorno con validación
      db.js                pool de MySQL: query, execute, transaction
      resources.js         definición declarativa de los recursos CRUD
    lib/
      http.js              ApiError, asyncHandler, traducción de errores de MySQL
      crud.js              construye un router REST a partir de resources.js
      lotes.js             reglas del lote: consecutivo, mayúsculas, identificación
      plan.js              plan de producción: prioridad, inicio y entrega
      filtros.js           el WHERE de un listado: buscar y filtros de igualdad
      fechas.js            la fecha de hoy en hora local
      correo.js            envío de correo
    middleware/
      auth.js              verificación del token y de los permisos
    routes/
      index.js             monta las rutas y aplica el CRUD genérico
      auth.routes.js       ingreso, perfil, salida, registro, recuperación
      usuarios.routes.js   usuarios
      roles.routes.js      roles y matriz de permisos
      ordenes.routes.js    órdenes de producción
      jornada.routes.js    jornada del módulo y su nómina
      captura.routes.js    rejilla horaria
      indicadores.routes.js indicadores del Panel
      lotes.routes.js      ficha técnica y desglose del lote
  scripts/
    setup-db.js            ejecuta los .sql de database/ en orden
    hash.js                genera un hash bcrypt
  test/
    lotes.test.js          reglas del lote
```

**Dos formas de exponer un recurso**

- **CRUD genérico.** Diez recursos comparten el mismo comportamiento REST y
  se declaran en `config/resources.js`: clientes, lotes, tallas, colores,
  tipos de prenda, operarios, módulos, causas, responsables y días no
  laborales. Agregar uno no requiere un archivo nuevo.
- **Rutas propias.** Lo que tiene lógica particular tiene su archivo en
  `routes/`: son 50 rutas en ocho archivos.

Después de cada escritura en captura, órdenes, jornada o lotes, la API
actualiza el plan de producción (`lib/plan.js`).

**Forma de los errores.** La API responde `{ error, detalle }`. El texto de
`error` ya está escrito para el usuario y los clientes lo muestran tal cual.

### 3.2 Panel web (`frontend/`)

```text
frontend/src/
  index.js  App.js  routes.js      las rutas se registran en un solo mapa
  features/
    landing/                       portada pública
    auth/                          ingreso, registro, recuperar y restablecer
    Admin/
      Layout/                      marco del panel: menú, cabecera, migas
      Panel/                       Resumen · Indicadores y Reportes
      Jornada/                     asistente de inicio de jornada
      Captura/                     rejilla horaria y tablero por módulo
      Lotes/  Ordenes/             producción
      Clientes/  Tallas/  Colores/ catálogos de planta
      Modulos/  Operarios/  Causas/  DiasNoLaborales/
      Usuarios/  Roles/            configuración
  shared/
    components/                    interfaz reutilizable
    hooks/                         useCrudResource, useCatalogo, useRecordatorioHora
    services/                      apiClient.js, endpoints.js
    contexts/                      AuthContext, DarkModeContext
    validations/                   reglas de validación reutilizables
    utils/                         formatters.js, exportar.js
    styles/                        paleta de colores y tema
```

Cada módulo de `features/Admin/` tiene la misma forma:

| Carpeta | Contenido |
| --- | --- |
| `pages/` | La página: compone, no tiene lógica |
| `components/` | Tabla, formulario, tarjetas |
| `hooks/` | Estado y llamadas a la API |
| `validations/` | Esquema de validación del formulario |
| `services/`, `utils/` | Contenido y cálculos propios del módulo (opcionales) |

Reglas de la capa:

- Ningún componente llama a `fetch`: todo pasa por `apiClient` y `endpoints`.
- Se usan los nombres de columna reales de la base de datos.
- Los colores salen de `shared/styles/paleta.css`; ningún componente escribe
  un código de color.
- La navegación no usa un enrutador externo: `routes.js` asocia el nombre de
  cada página con su componente.

### 3.3 App móvil (`movil/`)

```mermaid
flowchart LR
    pres[presentation<br/>screens · providers · widgets]
    dom[domain<br/>entities · contratos de repositorio]
    data[data<br/>models · implementaciones]
    core[core<br/>cliente HTTP · conversiones · tema]
    api[(API)]

    pres --> dom
    data --> dom
    data --> core
    pres --> core
    core --> api
```

```text
movil/lib/
  main.dart                 registra cada repositorio y su provider
  core/                     api_cliente, api_error, conversiones, fechas, formato, tema
  domain/
    entities/               clases puras del negocio, sin JSON
    repositories/           contratos abstractos
  data/
    models/                 extienden la entidad; leen y escriben JSON
    repositories/           implementaciones que llaman a la API
  presentation/
    providers/              estado: cargando, guardando, error
    screens/                pantallas
    widgets/                piezas reutilizables
movil/test/                 pruebas de modelos, formato y formulario de lote
```

- `domain` no importa nada de `data`, `presentation` ni Flutter.
- Los providers dependen del contrato del repositorio, no de su implementación.
- El JSON se lee con los ayudantes de `core/conversiones.dart`.
- La dirección del servidor se cambia desde Ajustes dentro de la app.

Repositorios: autenticación, captura, jornada, lotes, órdenes y resumen.

---

## 4. Base de datos

MySQL 8, con 27 tablas, 9 vistas y 11 migraciones. El detalle está en
[Modelo de datos](06_modelo_de_datos.md).

`npm run db:setup` ejecuta los archivos de `database/` en este orden: las 11
migraciones (`00` a `00k`), el esquema (`01`), los catálogos base (`02`) y,
con `--demo`, los datos de demostración (`03`). Cada migración corre una sola
vez y queda anotada en la tabla `migraciones`; en una base nueva no hace nada.

---

## 5. Seguridad

| Mecanismo | Dónde |
| --- | --- |
| Contraseñas cifradas con bcrypt | `auth.routes.js`, `usuarios.routes.js` |
| Sesión con token JWT de vigencia configurable | `middleware/auth.js` |
| Permiso por módulo y acción en cada ruta | `requierePermiso` |
| Bloqueo temporal por intentos fallidos | `auth.routes.js` |
| Auditoría de accesos | Tabla `sesiones_acceso` |
| Token de recuperación guardado como hash y con vencimiento | Tabla `recuperacion_claves` |
| Consultas parametrizadas | Todas las consultas |
| Nombres de tabla y columna definidos en el código, nunca por el cliente | `config/resources.js` |
| CORS con lista de orígenes | `server.js` |
| Archivos de ficha limitados a imagen o PDF de hasta 8 MB | `lotes.routes.js` |
| Secretos solo en `.env`, fuera del repositorio | `.env.example` versionado |

---

## 6. Despliegue

```mermaid
flowchart LR
    internet((Internet)) -->|puerto 8080| web
    subgraph vps[Servidor · /opt/bgoat]
        web[web<br/>Nginx] --> backend[backend<br/>Node + Express]
        backend --> db[(db<br/>MySQL 8)]
        db --- v1[(volumen db_data)]
        backend --- v2[(volumen fichas)]
        cron[cron · backup.sh<br/>respaldo nocturno] --> db
    end
```

El sistema corre en un servidor virtual con Docker Compose, como el proyecto
`bgoat`. Tiene tres servicios (`web`, `backend`, `db`) y dos volúmenes (los
datos de MySQL y las fichas técnicas). Un respaldo de la base corre cada noche
y conserva 14 días.

La operación completa (actualizar, migrar, respaldar y restaurar) está en
[`../DESPLIEGUE.md`](../DESPLIEGUE.md).

---

## 7. Tecnologías y versiones

| Pieza | Dependencia | Versión |
| --- | --- | --- |
| API | Node.js (imagen de producción) | 22 |
| API | express | 4.21.2 |
| API | mysql2 | 3.11.5 |
| API | jsonwebtoken | 9.0.2 |
| API | bcryptjs | 2.4.3 |
| API | multer | 2.3.0 |
| API | nodemailer | 10.0.16 |
| API | cors | 2.8.5 |
| API | dotenv | 16.4.5 |
| Panel web | react, react-dom | 18.3.1 |
| Panel web | vite | 6.3.5 |
| Panel web | tailwindcss | 4.1.12 |
| Panel web | recharts | 2.15.2 |
| Panel web | lucide-react | 0.487.0 |
| Panel web | sonner | 2.0.3 |
| App móvil | Dart SDK | 3.12.2 o superior |
| App móvil | provider | 6.1.5 o superior |
| App móvil | http | 1.6.0 o superior |
| App móvil | shared_preferences | 2.5.5 o superior |
| App móvil | intl | 0.20.3 o superior |
| Base de datos | MySQL | 8 |
| Servidor web | Nginx | imagen `nginx:alpine` |

El backend y el panel fijan la versión exacta de cada dependencia.

### Requisitos para desarrollo

| Requisito | Para qué |
| --- | --- |
| Node.js 18 o superior | API y panel web |
| MySQL 8 | Base de datos |
| SDK de Flutter | App móvil |
| Docker y Docker Compose | Solo para desplegar |

---

## 8. Observaciones

Se registran para quien mantenga el sistema. No se corrigieron en esta
actualización, que fue solo documental.

| # | Observación |
| --- | --- |
| 1 | `docker-compose.yml` no entrega al servicio `backend` las variables `SMTP_*` ni `APP_URL`. Con esa configuración, el servidor desplegado no envía el correo de recuperación |
| 2 | Producción atiende por HTTP, sin cifrado |
| 3 | Los respaldos se guardan en el mismo servidor que la base |
| 4 | El comentario de `endpoints.js` y el de `01_schema_bgoat.sql` dicen que tallas y colores no tienen pantalla propia; sí la tienen |
| 5 | El comentario de `lote_detalle_talla_color` en el esquema describe el desglose como opcional; la API lo exige |
| 6 | El panel web no tiene pruebas automáticas |

---

## 9. Registro de este documento

| Versión | Fecha | Cambio |
| --- | --- | --- |
| 1.0 | 13 nov 2026 | Primera versión |
