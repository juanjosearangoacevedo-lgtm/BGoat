import 'package:flutter/material.dart';

/// La paleta de BGoat, la misma del panel web (`frontend/src/shared/styles/paleta.css`).
///
/// Cada color tiene su valor de dia y de noche: `oscuro` lo pone
/// [ModoOscuroProvider] y la app se vuelve a pintar entera. Por eso son
/// getters y no `const`.
///
/// - Fondo marfil con tarjetas blancas, como el panel.
/// - El naranja (`naranja*`) es el de la barra superior, el resumen del dia y
///   los botones; es el mismo del banner del panel web.
/// - `primario` sigue siendo el verde de la marca para los datos (unidades,
///   codigos), igual que `--marca-letra` en el web.
/// - El modo oscuro es el "carbon calido" del web: grises calidos, sin verde.
class Paleta {
  static bool oscuro = false;

  static Color _d(int dia, int noche) => Color(oscuro ? noche : dia);

  static Color get primario => _d(0xFF0F4C3F, 0xFF5FD39F);
  /// Fondo de los avisos de abajo ("Jornada abierta..."): carbon, se ve en los dos modos.
  static Color get aviso => _d(0xFF2A2724, 0xFF4A453F);
  static Color get secundario => _d(0xFFD08E10, 0xFFE3A81B);
  static Color get terciario => _d(0xFFE3A81B, 0xFFF0B54A);

  /// El naranja de la barra superior y los botones (`--banner-desde`/`--banner-hasta`).
  static const naranja = Color(0xFFB06A0E);
  static const naranjaOscuro = Color(0xFF94550C);

  /// Fondo naranja clarito con su letra (`--dorado-suave`/`--dorado-letra`).
  static Color get naranjaSuave => _d(0xFFFBEFD9, 0xFF3A3119);
  static Color get naranjaLetra => _d(0xFF9A5A0E, 0xFFF0B54A);

  /// Marfil fijo, no cambia de noche (botones sobre el naranja).
  static const marfil = Color(0xFFFBF8F2);
  static const marfilLetra = Color(0xFF9A5A0E);

  static Color get fondo => _d(0xFFFBF8F2, 0xFF1F1D1B);
  static Color get tarjeta => _d(0xFFFFFFFF, 0xFF2A2724);
  static Color get campo => _d(0xFFFFFFFF, 0xFF3A3631);
  static Color get texto => _d(0xFF1A1A1A, 0xFFEDE8E1);
  static Color get textoSuave => _d(0xFF6B7280, 0xFFBCB4AA);
  static Color get borde => _d(0xFFE5E7EB, 0xFF3A3631);

  static Color get exito => _d(0xFF10B981, 0xFF34D399);
  static Color get alerta => _d(0xFFF59E0B, 0xFFFBBF24);
  static Color get error => _d(0xFFEF4444, 0xFFF27474);
  static Color get info => _d(0xFF3B82F6, 0xFF60A5FA);

  /// El color de una eficiencia contra el umbral del modulo.
  ///
  /// Es la regla del tablero de pared: verde si llego a la meta, ambar si esta
  /// en la franja de tolerancia, rojo si se quedo corto. El umbral no es fijo,
  /// sale de `modulos.umbral_cumplimiento`, porque no todos los modulos se
  /// miden igual.
  static Color porEficiencia(double? eficiencia, double umbral) {
    if (eficiencia == null) return textoSuave;
    if (eficiencia >= 100) return exito;
    if (eficiencia >= umbral) return alerta;
    return error;
  }

  /// El color de un estado de lote, orden o jornada.
  static Color porEstado(String? estado) {
    switch (estado?.toUpperCase()) {
      case 'ABIERTA':
      case 'EN_PROCESO':
      case 'APROBADO':
        return exito;
      case 'PENDIENTE':
      case 'REGISTRADO':
      case 'PAUSADA':
        return alerta;
      case 'CANCELADA':
      case 'INACTIVO':
        return error;
      case 'CERRADA':
      case 'FINALIZADA':
      case 'FINALIZADO':
      case 'ENTREGADO':
        return primario;
      default:
        return textoSuave;
    }
  }

}

ThemeData temaBGoat() {
  final base = ColorScheme.fromSeed(
    seedColor: Paleta.naranja,
    brightness: Paleta.oscuro ? Brightness.dark : Brightness.light,
    primary: Paleta.naranja,
    onPrimary: Colors.white,
    secondary: Paleta.secundario,
    error: Paleta.error,
    surface: Paleta.tarjeta,
    onSurface: Paleta.texto,
  );

  return ThemeData(
    useMaterial3: true,
    fontFamily: 'Archivo',
    colorScheme: base,
    scaffoldBackgroundColor: Paleta.fondo,
    appBarTheme: const AppBarTheme(
      backgroundColor: Paleta.naranja,
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: Paleta.tarjeta,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: Paleta.borde),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Paleta.campo,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: Paleta.borde),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: Paleta.borde),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Paleta.naranja, width: 1.6),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontFamily: 'Archivo', fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    chipTheme: const ChipThemeData(side: BorderSide.none),
    dividerTheme: DividerThemeData(color: Paleta.borde, space: 1, thickness: 1),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
  );
}
