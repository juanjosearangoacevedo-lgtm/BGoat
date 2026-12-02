import { concordar, estaVacio } from "./formValidation";

/**
 * Reglas de campos numericos: rango, cantidad de digitos, enteros y telefonos.
 * Los limites deben coincidir con los de la columna en MySQL.
 */
const SOLO_DIGITOS = /^\d+$/;

/**
 * Telefono: solo digitos, de 7 a 10. Los celulares y fijos de Colombia tienen
 * 10 digitos (los fijos llevan el indicativo 60X desde 2021); 7 se deja para
 * fijos viejos que todavia se anotan sin indicativo. Es la misma regla de
 * `backend/src/lib/identidad.js`.
 */
export const LIMITES_TELEFONO = Object.freeze({ min: 7, max: 10 });

/** Lo que se escribe en un campo de telefono: sin lo que no sea digito y sin pasarse de 10. */
export const limpiarTelefono = (valor) =>
  String(valor ?? "").replace(/\D/g, "").slice(0, LIMITES_TELEFONO.max);

/** Numero dentro de un rango. */
export const numero =
  ({ min, max, etiqueta = "El valor" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";

    const cantidad = Number(valor);
    if (!Number.isFinite(cantidad)) {
      return concordar(etiqueta, {
        singular: "debe ser un número",
        plural: "deben ser números",
        femenino: "debe ser un número",
        femeninoPlural: "deben ser números",
      });
    }
    if (min !== undefined && cantidad < min) return `${etiqueta} no puede ser menor que ${min}`;
    if (max !== undefined && cantidad > max) return `${etiqueta} no puede ser mayor que ${max}`;

    return "";
  };

/** Sin parte decimal: cantidades, personas, unidades. */
export const entero =
  ({ etiqueta = "El valor" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";
    return Number.isInteger(Number(valor))
      ? ""
      : concordar(etiqueta, {
          singular: "debe ser un número entero",
          plural: "deben ser números enteros",
          femenino: "debe ser un número entero",
          femeninoPlural: "deben ser números enteros",
        });
  };

/** Cantidades y precios que no admiten signo negativo. */
export const noNegativo =
  ({ etiqueta = "El valor" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";
    return Number(valor) < 0 ? `${etiqueta} no puede ser negativo` : "";
  };

/** Mayor que cero: cantidades programadas, precios de maquila. */
export const mayorQueCero =
  ({ etiqueta = "El valor" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";
    return Number(valor) > 0 ? "" : `${etiqueta} debe ser mayor que cero`;
  };

/** Documentos y codigos numericos: sin letras ni separadores. */
export const soloDigitos =
  (etiqueta = "Este campo") =>
  (valor) =>
    estaVacio(valor) || SOLO_DIGITOS.test(String(valor).trim())
      ? ""
      : concordar(etiqueta, {
          singular: "solo admite números",
          plural: "solo admiten números",
          femenino: "solo admite números",
          femeninoPlural: "solo admiten números",
        });

/** Cantidad de digitos permitida, contando solo los numeros del valor. */
export const digitos =
  ({ min, max, etiqueta = "Este campo" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";

    const cantidad = String(valor).replace(/\D/g, "").length;
    if (min !== undefined && cantidad < min) return `${etiqueta} requiere al menos ${min} dígitos`;
    if (max !== undefined && cantidad > max) return `${etiqueta} admite máximo ${max} dígitos`;

    return "";
  };

/** Telefono colombiano: solo digitos, sin letras ni separadores, de 7 a 10. */
export const telefono =
  ({ min = LIMITES_TELEFONO.min, max = LIMITES_TELEFONO.max, etiqueta = "El teléfono" } = {}) =>
  (valor) => {
    if (estaVacio(valor)) return "";

    const texto = String(valor).trim();
    if (/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(texto)) return `${etiqueta} no puede contener letras`;
    if (!SOLO_DIGITOS.test(texto)) return `${etiqueta} solo admite números, sin espacios ni signos`;

    return digitos({ min, max, etiqueta })(valor);
  };

/** El maximo no puede quedar por debajo del minimo (rangos de dos campos). */
export const noMenorQue =
  (campo, etiqueta = "Este valor") =>
  (valor, form) => {
    if (estaVacio(valor) || estaVacio(form?.[campo])) return "";
    return Number(valor) < Number(form[campo]) ? `${etiqueta} no puede ser menor que el mínimo` : "";
  };

/** Tope contra otro campo: lo solicitado no puede superar lo disponible. */
export const noMayorQue =
  (campo, etiqueta = "Este valor", nombreTope = "lo disponible") =>
  (valor, form) => {
    if (estaVacio(valor) || estaVacio(form?.[campo])) return "";
    return Number(valor) > Number(form[campo]) ? `${etiqueta} no puede superar ${nombreTope}` : "";
  };
