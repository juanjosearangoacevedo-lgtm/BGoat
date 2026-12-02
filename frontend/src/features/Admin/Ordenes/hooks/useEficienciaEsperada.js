import { useState } from "react";
import { toast } from "sonner";
import { apiClient } from "@/shared/services/apiClient";
import { endpoints } from "@/shared/services/endpoints";

/**
 * Llenar la eficiencia esperada de una orden desde su detalle
 * -> PUT `ordenes-produccion/:id` con solo `eficiencia_esperada`.
 *
 * Es la pieza que faltaba para que la orden tenga fecha de entrega: el
 * backend (`lib/plan.js`) la calcula apenas la eficiencia queda guardada.
 * Sirve para las ordenes que se crearon cuando el campo era opcional.
 *
 * Valor sugerido: la eficiencia real medida hasta hoy, si ya hay
 * produccion; si no, vacio para que German la escriba.
 */
export function useEficienciaEsperada({ orden, alGuardar }) {
  const medida = Math.round(Number(orden?.eficiencia || 0));
  const sugerida = medida >= 1 ? Math.min(medida, 100) : "";

  const [valor, setValor] = useState(String(orden?.eficiencia_esperada ?? sugerida));
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await apiClient.put(`${endpoints.ordenes}/${orden.id_orden_produccion}`, {
        eficiencia_esperada: valor,
      });
      toast.success("Eficiencia guardada: la fecha de entrega quedó calculada");
      alGuardar?.();
    } catch (problema) {
      toast.error(problema.message);
    } finally {
      setGuardando(false);
    }
  };

  return { valor, setValor, guardar, guardando, sugeridaPorMedicion: medida >= 1 };
}
