import { useEnlaces } from "../hooks/useEnlaces";
import { ConfirmDialog } from "./ConfirmDialog";

const CON_ARTICULO = /^(el|la|los|las|este|esta|ese|esa)\s/i;

/**
 * "Eliminar" de cualquier modulo.
 *
 * Antes de pedir la confirmacion, pregunta al backend
 * (`GET <recurso>/<id>/enlaces`) si el registro se puede eliminar:
 *
 *   - algo lo usa ahora (un cliente con lotes en proceso, un modulo con la
 *     jornada abierta, un lote en produccion): dice que lo usa y no deja
 *     eliminar;
 *   - si nada lo usa, se elimina con normalidad. Sin historial se borra de
 *     verdad; con historial desaparece de todas las pantallas y los reportes
 *     anteriores conservan su nombre (el backend lo marca `eliminado_en`).
 *
 * Eliminar no es Inactivar: lo inactivo sigue en su listado y se reactiva.
 *
 * La consulta es solo informativa: el DELETE vuelve a revisarlo en el backend.
 *
 *   recurso  -> ruta de `endpoints` ("/clientes")
 *   objetivo -> el registro a eliminar, o null si el dialogo esta cerrado
 *   entidad  -> como se llama en singular ("cliente"), para el titulo
 *   nombre   -> como se muestra ese registro ("GEF")
 */
export function EliminarDialog({
  recurso,
  objetivo,
  idField,
  entidad = "registro",
  nombre,
  loading = false,
  onCancel,
  onConfirm,
}) {
  const abierto = Boolean(objetivo);
  const { cargando, info } = useEnlaces(abierto ? recurso : null, objetivo?.[idField]);

  if (!abierto) return null;

  // Algunos modulos nombran al registro con su articulo ("la talla XL"): ese va tal cual.
  const quien = !nombre ? `este ${entidad}` : CON_ARTICULO.test(nombre) ? nombre : `«${nombre}»`;

  if (info?.bloqueado) {
    const faltan = info.total - info.enlaces.length;
    return (
      <ConfirmDialog
        open
        ancho="md"
        tono="advertencia"
        title={`No se puede eliminar ${quien}`}
        description={info.motivo ?? info.mensaje}
        cancelLabel="Entendido"
        ocultarConfirmar
        onCancel={onCancel}
      >
        {info.enlaces.length > 0 && (
          <ul className="mb-4 max-h-52 space-y-1.5 overflow-y-auto rounded-xl bg-gray-50 p-3 text-left">
            {info.enlaces.map((enlace, indice) => (
              <li key={`${enlace.tipo}-${enlace.titulo}-${indice}`} className="text-sm">
                <span className="font-semibold text-gray-800">{enlace.titulo}</span>
                {enlace.detalle && <span className="text-gray-500"> · {enlace.detalle}</span>}
              </li>
            ))}
            {faltan > 0 && <li className="text-xs text-gray-400">y {faltan} más…</li>}
          </ul>
        )}
        {info.ayuda && <p className="mb-6 text-sm text-gray-500">{info.ayuda}</p>}
      </ConfirmDialog>
    );
  }

  // Pasa las validaciones: se elimina. Si tiene historial, se avisa que los
  // reportes anteriores conservan su nombre (el backend lo marca eliminado).
  const conHistorial = info?.historial?.total > 0;
  const descripcion = cargando
    ? "Revisando si está en uso…"
    : conHistorial
      ? `Se eliminará ${quien}: no volverá a aparecer en las pantallas ni en las listas. ` +
        `Tiene historial (${info.historial.resumen}), que se conserva en los reportes anteriores.`
      : `Se eliminará ${quien} de forma definitiva. Esta acción no se puede deshacer.`;

  return (
    <ConfirmDialog
      open
      ancho={conHistorial ? "md" : "sm"}
      title={`¿Eliminar ${entidad}?`}
      description={descripcion}
      loading={loading}
      confirmDisabled={cargando}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
