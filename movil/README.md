# BGoat — App móvil

App móvil de BGoat para la planta: inicio de jornada, registro de producción, tablero por módulo y consulta y registro de lotes y órdenes.

**Flutter (Dart).** Habla con la misma API que el panel web — no duplica lógica de negocio, todo sale de las mismas vistas de MySQL.

> Necesita el backend corriendo. Ver [`../backend/README.md`](../backend/README.md).
> Cómo funciona el sistema completo está en [`../docs/`](../docs/README.md).

---

## Puesta en marcha

```bash
flutter pub get
```

Sin dispositivo conectado, se puede correr directo en el navegador:

```bash
flutter run -d chrome
```

O en un celular Android por USB (con depuración USB activada y autorizada):

```bash
flutter run -d <id-del-dispositivo>
```

`flutter devices` lista los dispositivos conectados y sus ids.

## Contra qué servidor habla

Por defecto la app apunta al servidor de producción. Para probar contra tu backend local, lo más estable es **por cable USB**, sin depender de la red:

1. Backend corriendo (`npm run dev` en `backend/`).
2. Celular conectado por USB con depuración activada, y en el PC:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\tunel-usb.ps1
   ```

   Déjalo abierto: vuelve a poner el túnel (`adb reverse tcp:4000`) cada vez que el cable se reconecta.
3. En **Ajustes** de la app toca el atajo **Backend local (cable USB)** (`localhost:4000`).

Si la app dice "Connection refused" con `localhost`, el túnel se cayó: revisa que el script siga abierto.

Alternativa por WiFi: en **Ajustes** escribe la IP de tu computador en la red local, por ejemplo `http://192.168.1.X:4000/api`. El celular y el computador deben estar en la **misma red WiFi** — con datos móviles no va a alcanzar una IP privada. Si Windows tiene el firewall bloqueando conexiones entrantes a Node.js, tampoco va a conectar aunque estén en la misma red.

El usuario inicial es el mismo del panel web; está en [`../backend/README.md`](../backend/README.md).

## Qué tiene la app

El menú muestra un resumen del día (producción diaria, eficiencia, jornadas en uso y las franjas que ya terminaron sin captura) y estas entradas:

| Entrada | Qué hace | Permiso | Pantallas |
|---|---|---|---|
| Lotes | Consulta y registra lotes, con su desglose por talla y color | Lotes | `lotes_screen.dart`, `lote_form_screen.dart` |
| Órdenes de producción | Consulta y registra órdenes | Ordenes | `ordenes_screen.dart`, `orden_form_screen.dart` |
| Inicio de jornada | El asistente: módulo, operarias y lote | Jornada | `jornada_screen.dart`, `asistente_jornada.dart` |
| Registro de producción | La rejilla horaria: unidades por talla y color, defectuosas y paradas | Captura | `captura_screen.dart`, `celda_captura.dart` |
| Tablero por módulo | El día de un módulo franja por franja | Captura | `tablero_screen.dart` |
| Ajustes | La dirección del servidor | — | `ajustes_screen.dart` |

Cada entrada se habilita según el permiso del rol, igual que en el panel web. La app no tiene el Panel completo, los catálogos, la configuración ni exportación.

## Estructura

Arquitectura limpia, la misma de los otros proyectos:

| Carpeta | Qué contiene |
|---|---|
| `domain/` | Entidades y contratos. No saben que existe una API. |
| `data/` | Modelos (JSON) e implementaciones de los contratos. |
| `presentation/` | Providers (estado), pantallas y widgets reutilizables. |
| `core/` | Cliente HTTP, tema, formatos, conversiones, fechas, y los cálculos puros de paradas y de estimación de fecha. |

Repositorios: autenticación, captura, jornada, lotes, órdenes y resumen. Cada uno se registra en `main.dart`, y los providers dependen del contrato, no de la implementación.

## Pruebas

```bash
flutter analyze
```

```bash
flutter test
```

`test/` cubre la lectura de JSON a modelos (`modelos_test.dart`), los formatos (`formato_test.dart`) y el formulario de lote (`lote_form_test.dart`).
