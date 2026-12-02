/**
 * Exportacion de listados a CSV, y las piezas comunes a todos los formatos
 * (Excel y PDF con la marca viven en `exportarExcel.js` y `exportarPdf.js`
 * y leen las celdas con `prepararTabla`, asi los tres dicen lo mismo).
 *
 * Trabaja con la misma definicion de columnas que usa DataTable, asi que un
 * modulo no necesita declarar dos veces que campos muestra:
 *
 *   exportarCSV({
 *     filas: lista.filtrados,
 *     columnas,                 // [{ key, header, exportar(fila) }]
 *     archivo: "clientes",
 *   })
 *
 * Se usa `;` como separador porque Excel en configuracion regional es-CO
 * espera punto y coma, y se antepone el BOM para que respete las tildes.
 *
 * El archivo se lee como un reporte (revision del instructor, noviembre de
 * 2026: antes salian los valores crudos de la base):
 *   - arriba, un encabezado con el titulo, la fecha de generacion y cuantos
 *     registros trae (y si es lo filtrado o el total);
 *   - las fechas en dd/mm/aaaa, los decimales con coma, los estados como se
 *     ven en pantalla ("En proceso", no "EN_PROCESO") y los si/no en Si/No.
 */
const SEPARADOR = ";";
const BOM = "\uFEFF";

/** Estados de la base que se escriben como en pantalla. Los codigos (NIT, XL, MOD-01) no se tocan. */
export const ESTADOS_LEGIBLES = {
  ACTIVO: "Activo", INACTIVO: "Inactivo", RETIRADO: "Retirado", BLOQUEADO: "Bloqueado",
  PENDIENTE: "Pendiente", EN_PROCESO: "En proceso", FINALIZADO: "Finalizado",
  ABIERTA: "Abierta", CERRADA: "Cerrada", ANULADO: "Anulado", REGISTRADO: "Registrado",
  PLANEADA: "Planeada", INTERNA: "Interna", EXTERNA: "Externa",
};

const dosDigitos = (n) => String(n).padStart(2, "0");

/**
 * Un valor tal como debe leerse en Excel (es-CO).
 *   "2026-11-02" o un DATE serializado a medianoche -> 02/11/2026
 *   un DATETIME con hora                             -> 02/11/2026 14:30
 *   1200.5 o "1200.50" (DECIMAL de MySQL)            -> 1200,5 / 1200,50
 */
export function formatearParaCSV(valor) {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor).replace(".", ",") : "";

  const texto = String(valor).trim();
  if (ESTADOS_LEGIBLES[texto]) return ESTADOS_LEGIBLES[texto];

  const soloFecha = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (soloFecha) return `${soloFecha[3]}/${soloFecha[2]}/${soloFecha[1]}`;

  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(texto)) {
    const fecha = new Date(texto.replace(" ", "T"));
    if (!Number.isNaN(fecha.getTime())) {
      const dia = `${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
      const medianoche = fecha.getHours() === 0 && fecha.getMinutes() === 0;
      return medianoche ? dia : `${dia} ${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
    }
  }

  if (/^-?\d+\.\d+$/.test(texto)) return texto.replace(".", ",");
  // Porcentajes que ya vienen formateados por la columna: "61.52%" -> "61,52%".
  if (/^-?\d+\.\d+\s?%$/.test(texto)) return texto.replace(".", ",");
  return texto;
}

/** "25/11/2026 15:30" */
export function ahoraLegible() {
  const ahora = new Date();
  return (
    `${dosDigitos(ahora.getDate())}/${dosDigitos(ahora.getMonth() + 1)}/${ahora.getFullYear()} ` +
    `${dosDigitos(ahora.getHours())}:${dosDigitos(ahora.getMinutes())}`
  );
}

/** Columnas que no tienen sentido en un archivo (acciones, avatares, etc.). */
export function esExportable(columna) {
  return columna?.exportable !== false && !String(columna?.key || "").startsWith("__");
}

/**
 * Texto plano de una celda.
 *
 * Prioriza `exportar`, luego el `render` de la columna cuando devuelve texto
 * (columnas calculadas como "Nombre completo" no tienen campo propio en la
 * fila) y por ultimo el valor crudo. Lo que renderiza JSX se ignora.
 */
function esPrimitivo(valor) {
  return typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean";
}

export function valorDeCelda(columna, fila) {
  if (typeof columna.exportar === "function") return columna.exportar(fila);

  if (typeof columna.render === "function") {
    try {
      const renderizado = columna.render(fila);
      if (esPrimitivo(renderizado)) return renderizado;
    } catch {
      // Una columna que necesita contexto de React cae al valor crudo.
    }
  }

  const valor = fila?.[columna.key];
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "object") return JSON.stringify(valor);
  return valor;
}

/** Escapa comillas y envuelve el valor para que un `;` interno no rompa la fila. */
function escapar(valor) {
  const texto = String(valor ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ");
  return `"${texto}"`;
}

/**
 * El CSV completo. Con `titulo`, arriba va el encabezado del reporte y una
 * linea en blanco antes de la tabla; sin el, solo la tabla.
 * `alcance` dice que se exporto ("Lo filtrado: 12 de 40").
 */
export function construirCSV({ filas = [], columnas = [], titulo = "", alcance = "" }) {
  const usables = columnas.filter(esExportable);

  const encabezado = usables.map((columna) => escapar(columna.header ?? columna.key));
  const cuerpo = filas.map((fila) =>
    usables.map((columna) => escapar(formatearParaCSV(valorDeCelda(columna, fila)))),
  );

  const reporte = titulo
    ? [
        [escapar(`BGoat - ${titulo}`)],
        [escapar("Generado"), escapar(ahoraLegible())],
        [escapar("Registros"), escapar(alcance || String(filas.length))],
        [],
      ]
    : [];

  return [...reporte, encabezado, ...cuerpo].map((linea) => linea.join(SEPARADOR)).join("\r\n");
}

/** Marca de tiempo para el nombre del archivo: clientes-2026-08-25.csv */
export function sello() {
  // Fecha local, no `toISOString()` (UTC): de noche en Colombia ya marcaba
  // el dia siguiente.
  const hoy = new Date();
  return `${hoy.getFullYear()}-${dosDigitos(hoy.getMonth() + 1)}-${dosDigitos(hoy.getDate())}`;
}

export function descargarArchivo(contenido, nombre, tipo = "text/csv;charset=utf-8;") {
  if (typeof document === "undefined") return;

  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");

  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);

  // El navegador necesita un instante antes de soltar el objeto.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** "ordenes-produccion" -> "Ordenes produccion": titulo por defecto si no se da uno. */
export const tituloDe = (archivo) => {
  const texto = String(archivo).replace(/[-_]+/g, " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

export function exportarCSV({ filas = [], columnas = [], archivo = "export", titulo, alcance = "" }) {
  if (filas.length === 0) return 0;

  const contenido = construirCSV({ filas, columnas, titulo: titulo || tituloDe(archivo), alcance });
  descargarArchivo(BOM + contenido, `BGoat-${archivo}-${sello()}.csv`);
  return filas.length;
}

/**
 * La tabla lista para cualquier formato: encabezados y, por fila, el valor
 * original (para que Excel guarde numeros y fechas como tales) y el texto
 * legible (el mismo del CSV: estados como en pantalla, fechas dd/mm/aaaa).
 */
export function prepararTabla({ filas = [], columnas = [] }) {
  const usables = columnas.filter(esExportable);
  return {
    encabezados: usables.map((columna) => String(columna.header ?? columna.key)),
    filas: filas.map((fila) =>
      usables.map((columna) => {
        const valor = valorDeCelda(columna, fila);
        return { valor, texto: formatearParaCSV(valor) };
      }),
    ),
  };
}
