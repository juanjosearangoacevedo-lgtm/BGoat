import { Package, Plus } from "lucide-react";
import { Button } from "@/shared/components/button";
import { DataList } from "@/shared/components/DataList";
import { EliminarDialog } from "@/shared/components/EliminarDialog";
import { ExportMenu } from "@/shared/components/ExportMenu";
import { FilterBar } from "@/shared/components/FilterBar";
import { PageHeader } from "@/shared/components/PageHeader";
import { RowActions, accionesEstandar } from "@/shared/components/RowActions";
import { StatsGrid } from "@/shared/components/StatsGrid";
import { TablePagination } from "@/shared/components/TablePagination";
import { ViewToggle } from "@/shared/components/ViewToggle";
import { MODOS, useViewMode } from "@/shared/hooks/useViewMode";
import { endpoints } from "@/shared/services/endpoints";
import { formatNumero, formatPorcentaje } from "@/shared/utils/formatters";
import { OrdenesTable, columnasOrdenes } from "../components/OrdenesTable";
import { useOrdenesPage } from "../hooks/useOrdenesPage";

export function OrdenesPage({ onNavigate }) {
  const ordenes = useOrdenesPage();
  const { lista } = ordenes;
  const vista = useViewMode("ordenes", MODOS.TABLA, [MODOS.TABLA, MODOS.LISTA]);

  const manejadores = {
    onView: (orden) => onNavigate?.("order-detail", orden),
    onEdit: (orden) => onNavigate?.("edit-order", orden),
    onDelete: ordenes.setDeleteTarget,
  };

  const columnas = columnasOrdenes(manejadores);

  const hayBusqueda = lista.hayFiltros || Boolean(ordenes.search);

  const vacio = {
    icon: Package,
    title: hayBusqueda ? "Sin resultados" : "No hay órdenes cargadas",
    description: hayBusqueda
      ? "Ninguna orden coincide con la búsqueda o los filtros aplicados."
      : "Crea la primera orden para asignar un lote a un módulo y empezar a capturar producción.",
    action: hayBusqueda ? (
      <Button
        variant="outline"
        onClick={() => {
          lista.limpiarFiltros();
          ordenes.setSearch("");
        }}
      >
        Limpiar búsqueda y filtros
      </Button>
    ) : (
      <Button
        onClick={() => onNavigate?.("create-order")}
        className="bg-dorado text-white hover:bg-dorado-hover"
      >
        <Plus className="mr-2 h-4 w-4" />
        Nueva orden
      </Button>
    ),
  };

  const paginacion = (
    <TablePagination
      page={lista.page}
      totalPages={lista.totalPages}
      total={lista.total}
      pageSize={lista.pageSize}
      loading={ordenes.loading}
      label="ordenes"
      onPageChange={lista.setPage}
      onPageSizeChange={lista.setPageSize}
    />
  );

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        title="Órdenes de Producción"
        subtitle="Lo que hay comprometido, quién lo tomó y cómo va"
      >
        <Button
          onClick={() => onNavigate?.("create-order")}
          className="h-10 gap-2 rounded-xl bg-dorado px-5 text-white hover:bg-dorado-hover"
        >
          <Plus className="h-4 w-4" />
          Nueva orden
        </Button>
      </PageHeader>

      {ordenes.error && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {ordenes.error}
        </div>
      )}

      <StatsGrid
        columns={4}
        items={[
          { label: "Total órdenes", value: ordenes.resumen.total },
          { label: "En proceso", value: ordenes.resumen.enProceso, color: "var(--dorado)" },
          { label: "Pendientes", value: ordenes.resumen.pendientes, color: "var(--amarillo)" },
          { label: "Finalizadas", value: ordenes.resumen.finalizadas, color: "var(--exito-vivo)" },
        ]}
      />

      <FilterBar
        search={ordenes.search}
        onSearch={ordenes.setSearch}
        searchPlaceholder="Buscar por orden, lote, cliente o referencia..."
        definiciones={lista.definiciones}
        filtros={lista.filtros}
        onFiltro={lista.setFiltro}
        filtrosActivos={lista.filtrosActivos}
        onLimpiar={lista.limpiarFiltros}
        acciones={
          <>
            <ViewToggle
              modo={vista.modo}
              onChange={vista.setModo}
              opciones={[MODOS.TABLA, MODOS.LISTA]}
            />
            <ExportMenu
              permiso="Ordenes"
              titulo="Órdenes de producción"
              columnas={columnas}
              filtrados={lista.filtrados}
              todos={ordenes.items}
              archivo="ordenes-produccion"
              label="ordenes"
            />
          </>
        }
      />

      {vista.modo === MODOS.TABLA ? (
        <OrdenesTable
          columnas={columnas}
          orders={lista.visibles}
          loading={ordenes.loading}
          orden={lista.orden}
          onOrdenar={lista.ordenarPor}
          empty={vacio}
          footer={paginacion}
        />
      ) : (
        <DataList
          items={lista.visibles}
          rowKey="id_orden_produccion"
          loading={ordenes.loading}
          empty={vacio}
          footer={paginacion}
          onClick={(orden) => onNavigate?.("order-detail", orden)}
          avatar={() => (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-marca to-marca text-white">
              <Package className="h-4 w-4" />
            </div>
          )}
          primario={(orden) => orden.numero_orden}
          secundario={(orden) =>
            [orden.nombre_cliente, orden.codigo_referencia].filter(Boolean).join(" · ") ||
            "Sin cliente"
          }
          meta={(orden) => [
            { label: "Módulo", value: orden.codigo_modulo },
            {
              label: "Avance",
              value: `${formatPorcentaje(orden.porcentaje_avance)} · ${formatNumero(
                orden.unidades_producidas,
              )}/${formatNumero(orden.cantidad_programada)}`,
            },
            { label: "Prioridad", value: orden.prioridad },
          ]}
          estado={(orden) => orden.estado}
          acciones={(orden) => (
            <RowActions
              acciones={accionesEstandar({
                fila: orden,
                onDetalle: manejadores.onView,
                onEdit: manejadores.onEdit,
                onDelete: manejadores.onDelete,
              })}
            />
          )}
        />
      )}

      {/* Una orden sin producción ni jornadas se borra de verdad; con ellas, no se puede (ver EliminarDialog). */}
      <EliminarDialog
        recurso={endpoints.ordenes}
        objetivo={ordenes.deleteTarget}
        idField="id_orden_produccion"
        entidad="orden de producción"
        nombre={ordenes.deleteTarget ? `la orden ${ordenes.deleteTarget.numero_orden}` : ""}
        loading={ordenes.procesando}
        onCancel={() => ordenes.setDeleteTarget(null)}
        onConfirm={() => ordenes.eliminar(ordenes.deleteTarget)}
      />
    </div>
  );
}
