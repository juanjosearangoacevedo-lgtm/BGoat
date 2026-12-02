import { AlertTriangle, CalendarClock } from "lucide-react";
import { Button } from "@/shared/components/button";
import { useAuth } from "@/shared/contexts/AuthContext";
import { formatFecha } from "@/shared/utils/formatters";
import { useEficienciaEsperada } from "../hooks/useEficienciaEsperada";

/**
 * Por que una orden todavia no tiene fecha de entrega (ver
 * `backend/src/lib/plan.js`), y el campo para resolverlo.
 *
 * La entrega se calcula sola cuando la orden inicia jornada, con la
 * formula de German, y se recalcula cuando cambian las operarias. Lo unico
 * que la puede frenar es que falte la eficiencia esperada (obligatoria
 * desde noviembre de 2026; las ordenes anteriores pueden no tenerla) o el
 * SAM del lote. Si falta la eficiencia, se llena aqui mismo.
 */
export function OrdenAvisoEntrega({ orden, alActualizar }) {
  const { puede } = useAuth();
  if (!orden || orden.estado === "FINALIZADO") return null;

  const sinEficiencia = !(Number(orden.eficiencia_esperada) > 0);

  if (sinEficiencia) {
    return (
      <div className="rounded-2xl border border-dorado/30 bg-dorado/5 p-4 text-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-dorado-texto" />
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-dorado-texto">
              {orden.fecha_inicio_real
                ? `Inició jornada el ${formatFecha(orden.fecha_inicio_real)}, pero `
                : `En cola con prioridad #${orden.prioridad}. `}
              Falta la <strong>eficiencia esperada</strong>: sin ella la fórmula de Germán no puede
              calcular la fecha de entrega.
            </p>
            {puede("Ordenes", "EDITAR") ? (
              <FormularioEficiencia orden={orden} alGuardar={alActualizar} />
            ) : (
              <p className="text-xs text-gray-500">Pídale a quien programa las órdenes que la llene.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Todavia en cola: solo tiene prioridad.
  if (!orden.fecha_inicio_real) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-gray-100 bg-white p-4 text-sm shadow-sm">
        <CalendarClock className="mt-0.5 h-5 w-5 flex-shrink-0 text-gray-400" />
        <p className="text-gray-600">
          En cola con prioridad <strong>#{orden.prioridad}</strong>. La entrega se calcula el día
          en que un módulo inicie jornada con esta orden, con {Number(orden.eficiencia_esperada)}% de
          eficiencia esperada y las operarias de esa jornada.
        </p>
      </div>
    );
  }

  // Arranco con eficiencia pero sin fecha: el lote no tiene SAM.
  if (!orden.fecha_fin_programada) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-dorado/30 bg-dorado/5 p-4 text-sm">
        <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-dorado-texto" />
        <p className="text-dorado-texto">
          Inició jornada el {formatFecha(orden.fecha_inicio_real)}, pero el lote no tiene SAM
          pactado: sin él no se puede calcular la entrega. Llénelo en el lote y se calcula sola.
        </p>
      </div>
    );
  }

  return null;
}

/** El campo para llenar la eficiencia sin salir del detalle. */
function FormularioEficiencia({ orden, alGuardar }) {
  const { valor, setValor, guardar, guardando, sugeridaPorMedicion } = useEficienciaEsperada({
    orden,
    alGuardar,
  });

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        guardar();
      }}
    >
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
        Eficiencia esperada (%)
        <input
          type="number"
          min={1}
          max={100}
          step="0.5"
          required
          placeholder="65"
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
          className="h-10 w-28 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-marca"
        />
      </label>
      <Button type="submit" disabled={guardando || !valor} className="h-10 rounded-xl">
        {guardando ? "Calculando…" : "Calcular entrega"}
      </Button>
      {sugeridaPorMedicion && (
        <p className="basis-full text-xs text-gray-500">
          Sugerida: la eficiencia real que lleva la orden ({Math.round(Number(orden.eficiencia))}%).
          Puede cambiarla.
        </p>
      )}
    </form>
  );
}
