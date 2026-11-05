import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/fechas.dart';
import '../../core/tema.dart';
import '../providers/captura_provider.dart';
import '../providers/jornada_provider.dart';
import '../providers/resumen_provider.dart';
import '../providers/sesion_provider.dart';
import '../widgets/tarjetas.dart';
import 'ajustes_screen.dart';
import 'captura_screen.dart';
import 'jornada_screen.dart';
import 'lotes_screen.dart';
import 'ordenes_screen.dart';
import 'tablero_screen.dart';

/// El menu principal: los cinco modulos, en el orden en que se necesitan.
///
/// Cada modulo exige que el anterior ya exista: el lote pide un cliente (eso
/// vive en el panel web), la orden pide un lote, la jornada pide un lote (y
/// toma la orden sola), y una hora solo se registra si su modulo tiene
/// jornada abierta. Por eso Lotes va de primero y no de ultimo: es la base de
/// toda la cadena, no un catalogo aparte. Ese orden no es decorativo: es la
/// rutina real de la digitadora, y la pantalla la respeta.
class MenuScreen extends StatefulWidget {
  const MenuScreen({super.key});

  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen> {
  @override
  void initState() {
    super.initState();
    // Los pendientes del dia se piden al entrar: son el aviso de cuantas horas
    // vencidas estan sin registrar, y es lo primero que hay que saber.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<CapturaProvider>().refrescarPendientes();
      context.read<ResumenProvider>().cargar();
      context.read<JornadaProvider>().cargar();
    });
  }

  @override
  Widget build(BuildContext context) {
    final sesion = context.watch<SesionProvider>();
    final captura = context.watch<CapturaProvider>();
    final resumen = context.watch<ResumenProvider>();
    final jornada = context.watch<JornadaProvider>();
    final usuario = sesion.usuario;

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            await Future.wait([
              context.read<CapturaProvider>().refrescarPendientes(),
              context.read<ResumenProvider>().cargar(),
              context.read<JornadaProvider>().cargar(),
            ]);
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              _encabezado(sesion, usuario?.nombres ?? ''),
              const SizedBox(height: 18),
              _resumenDia(resumen, jornada),
              const SizedBox(height: 18),
              if (captura.totalPendientes > 0) ...[
                _avisoPendientes(captura.totalPendientes),
                const SizedBox(height: 18),
              ],
              const TituloSeccion(
                'Planta',
                detalle: 'Lo primero: sin lote no hay orden ni jornada.',
              ),
              _opcion(
                icono: Icons.inventory_2_outlined,
                titulo: 'Lotes',
                detalle: 'El producto: referencia, SAM pactado y ficha técnica.',
                color: Paleta.naranjaLetra,
                permiso: sesion.puede('Lotes', 'VER'),
                destino: const LotesScreen(),
              ),
              const SizedBox(height: 22),
              const TituloSeccion(
                'Producción',
                detalle: 'En el orden en que ocurre el día',
              ),
              _opcion(
                icono: Icons.assignment_outlined,
                titulo: 'Órdenes de producción',
                detalle: 'El compromiso sobre un lote. Nace libre y espera módulo.',
                color: Paleta.naranjaLetra,
                permiso: sesion.puede('Ordenes', 'VER'),
                destino: const OrdenesScreen(),
              ),
              const SizedBox(height: 10),
              _opcion(
                icono: Icons.play_circle_outline,
                titulo: 'Inicio de jornada',
                detalle: 'Módulo, operarias y lote. Sin esto no se puede capturar.',
                color: Paleta.naranjaLetra,
                permiso: sesion.puede('Jornada', 'VER'),
                destino: const JornadaScreen(),
              ),
              const SizedBox(height: 10),
              _opcion(
                icono: Icons.grid_on_outlined,
                titulo: 'Registro de producción',
                detalle: 'La rejilla de la hora: unidades y la incidencia si la hubo.',
                color: Paleta.naranjaLetra,
                permiso: sesion.puede('Captura', 'VER'),
                insignia: captura.totalPendientes > 0 ? captura.totalPendientes : null,
                destino: const CapturaScreen(),
              ),
              const SizedBox(height: 10),
              _opcion(
                icono: Icons.dashboard_outlined,
                titulo: 'Tablero por módulo',
                detalle: 'Cómo le fue a un módulo hoy, franja por franja.',
                color: Paleta.naranjaLetra,
                permiso: sesion.puede('Captura', 'VER'),
                destino: const TableroScreen(),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _encabezado(SesionProvider sesion, String nombre) {
    return Row(
      children: [
        Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
            color: Paleta.naranja,
            borderRadius: BorderRadius.circular(12),
          ),
          alignment: Alignment.center,
          child: Text(
            sesion.usuario?.iniciales ?? '?',
            style: const TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                nombre.isEmpty ? 'BGoat' : 'Hola, $nombre',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
              Text(
                fechaLarga(hoy()),
                style: TextStyle(fontSize: 12, color: Paleta.textoSuave),
              ),
            ],
          ),
        ),
        IconButton(
          onPressed: () => Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => const AjustesScreen()),
          ),
          icon: const Icon(Icons.settings_outlined),
          tooltip: 'Ajustes',
        ),
        IconButton(
          onPressed: _confirmarSalida,
          icon: const Icon(Icons.logout),
          tooltip: 'Cerrar sesión',
        ),
      ],
    );
  }

  /// El resumen del dia: los mismos KPIs de la pestana "Resumen" del Panel
  /// web (`/indicadores/resumen?periodo=hoy`), mas "Jornadas en uso" que sale
  /// del mismo catalogo que ya carga la pantalla de Inicio de Jornada -- no
  /// hace falta pedirselo aparte al backend.
  Widget _resumenDia(ResumenProvider resumen, JornadaProvider jornada) {
    if (!context.read<SesionProvider>().puede('Panel', 'VER')) {
      return const SizedBox.shrink();
    }

    final datos = resumen.resumen;
    final totalModulos = jornada.modulosAbiertos.length + jornada.modulosLibres.length;
    final jornadasEnUso =
        totalModulos == 0 ? null : (jornada.modulosAbiertos.length * 100) ~/ totalModulos;

    // Naranja con letra blanca, como el banner del Panel web.
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Paleta.naranja, Paleta.naranjaOscuro],
        ),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        children: [
          FilaDeDatos([
            Dato(
              etiqueta: 'Producción diaria',
              valor: datos == null ? '—' : '${datos.produccionPeriodo}',
              color: Colors.white,
              colorEtiqueta: Colors.white70,
              destacado: true,
            ),
            Dato(
              etiqueta: 'Eficiencia',
              valor: datos == null ? '—' : '${datos.eficiencia.round()}%',
              color: Colors.white,
              colorEtiqueta: Colors.white70,
              destacado: true,
            ),
          ]),
          const SizedBox(height: 12),
          FilaDeDatos([
            Dato(
              etiqueta: 'Cumpl. de meta',
              valor: datos == null ? '—' : '${datos.cumplimientoMeta.round()}%',
              color: Colors.white,
              colorEtiqueta: Colors.white70,
              destacado: true,
            ),
            Dato(
              etiqueta: 'Jornadas en uso',
              valor: jornadasEnUso == null ? '—' : '$jornadasEnUso%',
              color: Colors.white,
              colorEtiqueta: Colors.white70,
              destacado: true,
            ),
          ]),
          const SizedBox(height: 14),
          Align(
            alignment: Alignment.centerLeft,
            child: Text(
              '% de defectos',
              style: TextStyle(
                fontSize: 11,
                color: Colors.white70,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          const SizedBox(height: 6),
          BarraAvance(
            valor: (datos?.porcentajeDefectos ?? 0) / 100,
            color: Paleta.marfil,
          ),
          const SizedBox(height: 6),
          Text(
            datos == null ? '—' : '${datos.porcentajeDefectos.toStringAsFixed(1)}% de la producción',
            style: const TextStyle(fontSize: 11, color: Colors.white70),
          ),
        ],
      ),
    );
  }

  /// El recordatorio horario, que es la unica parte del sistema que interrumpe.
  ///
  /// Lo hace por una razon: el tablero de pared se llenaba porque estaba a la
  /// vista; una pantalla que hay que acordarse de abrir se queda vacia.
  Widget _avisoPendientes(int total) {
    return Tarjeta(
      borde: Paleta.alerta,
      alTocar: () => Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const CapturaScreen()),
      ),
      hijo: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(9),
            decoration: BoxDecoration(
              color: Paleta.alerta.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(Icons.schedule, color: Paleta.alerta),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  total == 1 ? 'Falta 1 hora por registrar' : 'Faltan $total horas por registrar',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 2),
                Text(
                  'Son franjas que ya terminaron y siguen sin captura',
                  style: TextStyle(fontSize: 12, color: Paleta.textoSuave),
                ),
              ],
            ),
          ),
          Icon(Icons.chevron_right, color: Paleta.textoSuave),
        ],
      ),
    );
  }

  Widget _opcion({
    required IconData icono,
    required String titulo,
    required String detalle,
    required Color color,
    required bool permiso,
    required Widget destino,
    int? insignia,
  }) {
    // Sin permiso la tarjeta se ve pero no entra: el backend la rechazaria
    // igual, y esconderla dejaria a la digitadora sin saber que existe.
    return Opacity(
      opacity: permiso ? 1 : 0.45,
      child: Tarjeta(
        alTocar: permiso
            ? () => Navigator.push(context, MaterialPageRoute(builder: (_) => destino))
            : null,
        hijo: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.13),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icono, color: color),
            ),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          titulo,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (insignia != null) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: Paleta.alerta,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '$insignia',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 3),
                  Text(
                    permiso ? detalle : 'Su rol no tiene acceso a este módulo',
                    style: TextStyle(
                      fontSize: 12,
                      color: Paleta.textoSuave,
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              permiso ? Icons.chevron_right : Icons.lock_outline,
              color: Paleta.textoSuave,
              size: permiso ? 24 : 18,
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmarSalida() async {
    final salir = await showDialog<bool>(
      context: context,
      builder: (dialogo) => AlertDialog(
        title: const Text('Cerrar sesión'),
        content: const Text('Va a salir de BGoat en este teléfono.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogo, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogo, true),
            child: const Text('Salir'),
          ),
        ],
      ),
    );

    if (salir == true && mounted) {
      await context.read<SesionProvider>().salir();
    }
  }
}
