import { ConfirmDialog } from "./ConfirmDialog";

const CON_ARTICULO = /^(el|la|los|las|este|esta|ese|esa)\s/i;

/**
 * "Activar" / "Inactivar" de cualquier modulo.
 *
 * Inactivar no es eliminar: el registro deja de aparecer en las listas y los
 * formularios, pero su historia se conserva y se puede volver a activar.
 * Eliminar (ver `EliminarDialog`) lo saca de las pantallas para siempre.
 * Antes eran un solo boton y la pantalla nunca ofrecia inactivar.
 *
 * Si algo usa el registro ahora mismo (un lote en proceso, una jornada
 * abierta), el backend rechaza la inactivacion y su mensaje dice que lo usa.
 *
 *   objetivo   -> el registro, o null si el dialogo esta cerrado
 *   activo     -> si hoy esta activo (entonces la accion es inactivar)
 *   entidad    -> como se llama en singular ("cliente")
 *   nombre     -> como se muestra ese registro ("GEF")
 *   alActivar / alInactivar -> que pasa con el registro, dicho para la persona
 */
export function EstadoDialog({
  objetivo,
  activo,
  entidad = "registro",
  nombre,
  alActivar = "volverá a aparecer en las listas y en los formularios.",
  alInactivar = "dejará de aparecer en las listas y en los formularios. Su historia se conserva y podrás volver a activarlo.",
  loading = false,
  onCancel,
  onConfirm,
}) {
  // Algunos modulos nombran al registro con su articulo ("la talla XL"): ese va tal cual.
  const quien = !nombre
    ? `Este ${entidad}`
    : CON_ARTICULO.test(nombre)
      ? nombre[0].toUpperCase() + nombre.slice(1)
      : `«${nombre}»`;
  return (
    <ConfirmDialog
      open={Boolean(objetivo)}
      tono={activo ? "advertencia" : "exito"}
      title={activo ? `¿Inactivar ${entidad}?` : `¿Activar ${entidad}?`}
      description={`${quien} ${activo ? alInactivar : alActivar}`}
      confirmLabel={activo ? "Inactivar" : "Activar"}
      loading={loading}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
