import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/tema.dart';

/// Modo claro u oscuro, el mismo interruptor de la luna del panel web.
///
/// Se guarda en el telefono, asi que al abrir la app vuelve como se dejo. Los
/// colores salen de [Paleta], que lee [Paleta.oscuro]; al cambiar, `main.dart`
/// vuelve a pintar la app entera.
class ModoOscuroProvider extends ChangeNotifier {
  static const _clave = 'modo_oscuro';

  bool get oscuro => Paleta.oscuro;

  Future<void> cargar() async {
    final guardado = await SharedPreferences.getInstance();
    final valor = guardado.getBool(_clave) ?? false;
    if (valor == Paleta.oscuro) return;
    Paleta.oscuro = valor;
    notifyListeners();
  }

  Future<void> cambiar(bool valor) async {
    if (valor == Paleta.oscuro) return;
    Paleta.oscuro = valor;
    notifyListeners();
    final guardado = await SharedPreferences.getInstance();
    await guardado.setBool(_clave, valor);
  }
}
