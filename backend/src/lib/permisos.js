/**
 * Como se llama cada modulo de la tabla `permisos` para quien asigna roles,
 * y que pantallas habilita.
 *
 * La clave (`Operarios`, `Causas`, `Captura`...) es la que usan
 * `requierePermiso` y el menu, y no cambia: renombrarla obligaria a migrar
 * cada rol ya configurado. Lo que si cambia es lo que se le muestra a la
 * persona: antes el formulario de roles decia "Causas" o "Captura", y en el
 * menu esas pantallas se llaman "Incidencias" y "Registrar producción"
 * (revision del instructor, noviembre de 2026).
 *
 * `02_seed_bgoat.sql` guarda las mismas frases en `permisos.descripcion`.
 * Si se agrega un modulo, va en los dos sitios.
 */
export const MODULOS_PERMISO = {
  Panel: { nombre: "Panel", habilita: "Resumen del día, indicadores y reportes" },
  Lotes: { nombre: "Lotes", habilita: "Lotes y su desglose, tallas, colores y tipos de prenda" },
  Ordenes: { nombre: "Órdenes de producción", habilita: "Órdenes de producción y días no laborales" },
  Jornada: { nombre: "Inicio de jornada", habilita: "Abrir y corregir la jornada de cada módulo" },
  Captura: {
    nombre: "Registro de producción",
    habilita: "Registrar la producción de cada hora y ver el tablero por módulo",
  },
  Clientes: { nombre: "Clientes", habilita: "Clientes de la planta" },
  Modulos: { nombre: "Módulos", habilita: "Módulos de confección y su capacidad" },
  Operarios: { nombre: "Operarias", habilita: "Operarias de la planta" },
  Causas: { nombre: "Incidencias", habilita: "Catálogo de incidencias y sus responsables" },
  Usuarios: { nombre: "Usuarios", habilita: "Cuentas de acceso al sistema" },
  Roles: { nombre: "Roles", habilita: "Crear, editar y eliminar roles" },
  Permisos: { nombre: "Permisos de los roles", habilita: "Ver y cambiar qué puede hacer cada rol" },
};

export const ACCIONES_PERMISO = {
  VER: "Ver",
  CREAR: "Crear",
  EDITAR: "Editar",
  ELIMINAR: "Eliminar",
  EXPORTAR: "Exportar",
};

/** El permiso con su nombre para mostrar: "Ver · Operarias". */
export function describirPermiso(permiso) {
  const modulo = MODULOS_PERMISO[permiso.modulo];
  const accion = ACCIONES_PERMISO[permiso.accion] ?? permiso.accion;
  return {
    ...permiso,
    nombre_modulo: modulo?.nombre ?? permiso.modulo,
    habilita: modulo?.habilita ?? null,
    nombre_accion: accion,
    nombre_legible: `${accion} · ${modulo?.nombre ?? permiso.modulo}`,
  };
}

/** Posicion del modulo en la lista, en el mismo orden del menu. */
export const ordenModulo = (modulo) => {
  const indice = Object.keys(MODULOS_PERMISO).indexOf(modulo);
  return indice === -1 ? Number.MAX_SAFE_INTEGER : indice;
};
