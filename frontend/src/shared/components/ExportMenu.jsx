import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Table2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../contexts/AuthContext";
import { exportarCSV } from "../utils/exportar";

/**
 * Exportacion de un listado: Excel y PDF con la marca de la empresa, o CSV
 * plano para quien quiera cruzar datos.
 *
 * Primero se escoge el formato y luego el alcance, porque no son lo mismo:
 * lo que el usuario esta viendo despues de filtrar, y el total del modulo.
 * Usa las mismas columnas de la tabla, asi que el archivo sale con los
 * encabezados que ya conoce.
 *
 * Excel y PDF llevan logo, colores y encabezado de reporte
 * (`utils/exportarExcel.js`, `utils/exportarPdf.js`); sus librerias se
 * cargan solo al exportar, para no hacer mas lenta la primera carga.
 *
 * `permiso` es el modulo de la tabla `permisos` (ej. "Clientes"): sin la
 * accion EXPORTAR el boton no aparece. El archivo se arma en el navegador,
 * asi que el backend no tiene como negarlo.
 */
const FORMATOS = [
  {
    clave: "xlsx",
    nombre: "Excel",
    detalle: "Con logo y colores, listo para filtrar",
    icono: FileSpreadsheet,
    exportar: async (opciones) => (await import("../utils/exportarExcel")).exportarExcel(opciones),
  },
  {
    clave: "pdf",
    nombre: "PDF",
    detalle: "Reporte para imprimir o enviar",
    icono: FileText,
    exportar: async (opciones) => (await import("../utils/exportarPdf")).exportarPdf(opciones),
  },
  {
    clave: "csv",
    nombre: "CSV",
    detalle: "Datos planos, sin formato",
    icono: Table2,
    exportar: async (opciones) => exportarCSV(opciones),
  },
];

export function ExportMenu({
  columnas = [],
  filtrados = [],
  todos = [],
  archivo = "export",
  label = "registros",
  disabled = false,
  permiso,
  // Titulo del reporte en el encabezado del archivo ("Clientes").
  titulo,
}) {
  const { puede } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [formato, setFormato] = useState(FORMATOS[0]);
  const [exportando, setExportando] = useState(false);
  const contenedor = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;

    const alHacerClic = (evento) => {
      if (!contenedor.current?.contains(evento.target)) setAbierto(false);
    };
    document.addEventListener("mousedown", alHacerClic);
    return () => document.removeEventListener("mousedown", alHacerClic);
  }, [abierto]);

  const exportar = async (filas, descripcion) => {
    setAbierto(false);
    if (filas.length === 0) {
      toast.error("No hay registros para exportar");
      return;
    }

    const alcance =
      filas === todos ? `Todos: ${todos.length} registros` : `Lo filtrado: ${filas.length} de ${todos.length}`;
    setExportando(true);
    try {
      const cantidad = await formato.exportar({ filas, columnas, archivo, titulo, alcance });
      toast.success(`Se exportaron ${cantidad} ${label} a ${formato.nombre} (${descripcion})`);
    } catch (problema) {
      toast.error(`No se pudo generar el ${formato.nombre}: ${problema.message}`);
    } finally {
      setExportando(false);
    }
  };

  const hayFiltro = filtrados.length !== todos.length;

  if (permiso && !puede(permiso, "EXPORTAR")) return null;

  return (
    <div className="relative" ref={contenedor}>
      <button
        type="button"
        disabled={disabled || exportando || todos.length === 0}
        onClick={() => setAbierto((previo) => !previo)}
        className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-600 transition-colors hover:border-gray-300 disabled:opacity-40"
      >
        {exportando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{exportando ? "Generando…" : "Exportar"}</span>
        <ChevronDown className="h-3.5 w-3.5" />
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          <div className="border-b border-gray-100 bg-dorado-suave/60 px-4 pb-3 pt-2.5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-dorado-letra">Formato</p>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Formato del archivo">
              {FORMATOS.map((opcion) => {
                const Icono = opcion.icono;
                const elegido = opcion.clave === formato.clave;
                return (
                  <button
                    key={opcion.clave}
                    type="button"
                    role="radio"
                    aria-checked={elegido}
                    onClick={() => setFormato(opcion)}
                    className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                      elegido
                        ? "border-marca bg-marca text-white shadow-sm"
                        : "border-gray-200 bg-white text-gray-600 hover:border-marca/40"
                    }`}
                  >
                    <Icono className="h-4 w-4" />
                    {opcion.nombre}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-gray-500">{formato.detalle}</p>
          </div>

          <div className="py-1">
            <button
              type="button"
              onClick={() => exportar(filtrados, "resultados en pantalla")}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
            >
              <Download className="h-4 w-4 text-marca-letra" />
              <span className="flex-1">
                {hayFiltro ? "Resultados filtrados" : "Registros del listado"}
                <span className="block text-xs text-gray-400">
                  {filtrados.length} filas · {formato.nombre}
                </span>
              </span>
            </button>

            {hayFiltro && (
              <button
                type="button"
                onClick={() => exportar(todos, "listado completo")}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4 text-gray-400" />
                <span className="flex-1">
                  Todos los registros
                  <span className="block text-xs text-gray-400">
                    {todos.length} filas · {formato.nombre}
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
