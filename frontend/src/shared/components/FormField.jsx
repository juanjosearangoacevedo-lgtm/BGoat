import { useLayoutEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import { Input } from "./input";
import { Label } from "./label";
import { limpiarTelefono } from "@/shared/validations";

/**
 * Campo de formulario con label, ayuda, marca de obligatorio y error.
 *
 * `options` acepta dos formas:
 *   - strings: para los ENUM de la base (["ACTIVO", "INACTIVO"]).
 *   - objetos { value, label }: para llaves foraneas, donde `value` es el id
 *     que viaja a la base y `label` lo que ve el usuario.
 *
 * `type="textarea"` renderiza un area de texto; el resto son inputs nativos.
 *
 * `type="color"` muestra el selector de color y, al lado, su codigo
 * (#RRGGBB): se actualiza mientras se va eligiendo el color y tambien se puede
 * escribir (solo admite los seis digitos hexadecimales).
 *
 * `mayusculas` es para los codigos que se guardan en MAYUSCULAS SOSTENIDA
 * (pedido, referencia): lo que se digita o se pega ya queda en mayuscula
 * en el valor del formulario, no solo en como se ve. Solo aplica a los
 * campos de texto de una linea.
 */
const claseError = "border-red-400 focus-visible:ring-red-300";

const HEX_COMPLETO = /^#[0-9a-fA-F]{6}$/;

/** Lo que se escribe en el codigo de un color: "#" y hasta seis digitos hexadecimales, en mayuscula. */
const aHex = (texto) => `#${String(texto).replace(/[^0-9a-fA-F]/g, "").slice(0, 6).toUpperCase()}`;

export function FormField({
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  type = "text",
  error,
  hint,
  options,
  disabled = false,
  emptyOption,
  required = false,
  rows = 3,
  min,
  max,
  step,
  autoFocus = false,
  mayusculas = false,
}) {
  const normalizedOptions = options?.map((option) =>
    typeof option === "object" && option !== null ? option : { value: option, label: option },
  );

  const idAyuda = hint || error ? `${label}-ayuda` : undefined;

  // Reescribir el valor en mayusculas manda el cursor al final del campo:
  // si se estaba editando a mitad del texto, saltaria. Se guarda donde
  // estaba y se devuelve apenas React pinta el valor nuevo.
  const campoRef = useRef(null);
  const cursorRef = useRef(null);

  useLayoutEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return;
    cursorRef.current = null;
    try {
      campoRef.current?.setSelectionRange(cursor.inicio, cursor.fin);
    } catch {
      // Un input sin seleccion (numero, fecha...) no tiene cursor que devolver.
    }
  });

  const alCambiarTexto = (event) => {
    const campo = event.target;
    // Un telefono solo lleva digitos y como mucho 10: lo demas no se deja escribir.
    // Si lo escrito no cambia el valor (una letra, un espacio), React no
    // repinta y el caracter quedaria en pantalla ocupando el cupo de 10: se
    // quita aqui mismo.
    if (type === "tel") {
      const limpio = limpiarTelefono(campo.value);
      if (limpio !== campo.value) campo.value = limpio;
      onChange?.(limpio);
      return;
    }
    if (!mayusculas) {
      onChange?.(campo.value);
      return;
    }

    const enMayusculas = campo.value.toUpperCase();
    if (enMayusculas !== campo.value) {
      campoRef.current = campo;
      cursorRef.current = { inicio: campo.selectionStart, fin: campo.selectionEnd };
    }
    onChange?.(enMayusculas);
  };

  return (
    <div className="space-y-1">
      {label && (
        <Label className="flex items-center gap-1">
          {label}
          {required && (
            <span className="text-red-500" aria-hidden="true" title="Campo obligatorio">
              *
            </span>
          )}
        </Label>
      )}

      {normalizedOptions ? (
        <select
          value={value ?? ""}
          disabled={disabled}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={idAyuda}
          className={`h-10 w-full rounded-lg border bg-white px-3 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-marca/30 disabled:bg-gray-50 ${
            error ? claseError : "border-gray-200"
          }`}
        >
          {emptyOption && <option value="">{emptyOption}</option>}
          {normalizedOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : type === "color" ? (
        <div className="flex items-center gap-3">
          <input
            type="color"
            // El selector nativo solo acepta "#rrggbb" completo: mientras se
            // escribe el codigo a medias, muestra negro.
            value={HEX_COMPLETO.test(value ?? "") ? String(value).toLowerCase() : "#000000"}
            disabled={disabled}
            onChange={(event) => onChange?.(event.target.value.toUpperCase())}
            aria-label={`${label}: elegir color`}
            className="h-10 w-14 cursor-pointer rounded-lg border border-gray-200 bg-white p-1 disabled:cursor-not-allowed"
          />
          <Input
            type="text"
            value={value ?? ""}
            disabled={disabled}
            onChange={(event) => onChange?.(aHex(event.target.value))}
            onBlur={onBlur}
            placeholder="#RRGGBB"
            maxLength={7}
            spellCheck={false}
            aria-label={`${label}: código`}
            aria-invalid={Boolean(error)}
            aria-describedby={idAyuda}
            className={`w-32 font-mono uppercase ${error ? claseError : ""}`.trim()}
          />
        </div>
      ) : type === "textarea" ? (
        <textarea
          rows={rows}
          value={value ?? ""}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={idAyuda}
          className={`w-full rounded-lg border px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-marca/30 disabled:bg-gray-50 ${
            error ? claseError : "border-gray-200"
          }`}
        />
      ) : (
        <Input
          type={type}
          value={value ?? ""}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          autoFocus={autoFocus}
          onChange={alCambiarTexto}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={idAyuda}
          // El teclado del telefono arranca en mayusculas; el `uppercase` de
          // CSS cubre un valor viejo que todavia venga en minuscula.
          {...(mayusculas ? { autoCapitalize: "characters", spellCheck: false } : {})}
          // Sin `maxLength`: el navegador cortaria lo pegado ("300 123 4567")
          // antes de quitarle los espacios. El tope de 10 lo pone `limpiarTelefono`.
          {...(type === "tel" ? { inputMode: "numeric", autoComplete: "tel" } : {})}
          className={`${mayusculas ? "uppercase " : ""}${error ? claseError : ""}`.trim()}
        />
      )}

      {error ? (
        <p id={idAyuda} className="flex items-center gap-1 text-xs text-red-500">
          <AlertCircle className="h-3 w-3 flex-shrink-0" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={idAyuda} className="text-xs text-gray-400">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
