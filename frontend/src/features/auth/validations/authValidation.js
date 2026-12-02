import { reglas, LIMITES_TELEFONO } from "@/shared/validations";

/**
 * Reglas de los formularios de acceso -> tabla `usuarios`.
 *
 * Son tres formularios que comparten campos, por eso viven en el mismo
 * archivo de la feature: login, registro y recuperacion de contrasena.
 *
 * El registro no pide `id_rol`: lo asigna un administrador desde el modulo
 * Usuarios (regla de seguridad del alcance).
 */
export const authLimites = {
  nombres: { min: 2, max: 60 },
  apellidos: { min: 2, max: 60 },
  telefono: LIMITES_TELEFONO,
};

export const authTiposDocumento = ["CC", "CE", "TI", "PASAPORTE", "OTRO"];

/** Login: aqui no se valida el formato de la clave, solo que venga. */
export const loginEsquema = {
  correo: [reglas.requerido("El correo"), reglas.correo()],
  clave: [reglas.requerido("La contraseña")],
};

export const registroEsquema = {
  nombres: [
    reglas.requerido("Los nombres"),
    reglas.longitud({ ...authLimites.nombres, etiqueta: "Los nombres" }),
    reglas.soloLetras("Los nombres"),
  ],
  apellidos: [
    reglas.requerido("Los apellidos"),
    reglas.longitud({ ...authLimites.apellidos, etiqueta: "Los apellidos" }),
    reglas.soloLetras("Los apellidos"),
  ],
  tipo_documento: [
    reglas.seleccionRequerida("El tipo de documento"),
    reglas.opcionValida(authTiposDocumento, "El tipo de documento"),
  ],
  numero_documento: [
    reglas.requerido("El número de documento"),
    // Segun el tipo: cédula solo números, pasaporte letras y números... (ver documentRules.js)
    reglas.documento(),
  ],
  correo: [reglas.requerido("El correo"), reglas.correo()],
  telefono: [reglas.telefono({ ...authLimites.telefono })],
  clave: [reglas.clave()],
  confirmar_clave: [reglas.confirmacion("clave")],
};

export const recuperarEsquema = {
  correo: [reglas.requerido("El correo"), reglas.correo()],
};

/** Nueva contrasena desde el enlace del correo: mismas reglas que el registro. */
export const restablecerEsquema = {
  clave: [reglas.clave()],
  confirmar_clave: [reglas.confirmacion("clave")],
};
