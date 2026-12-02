import { ahoraLegible, descargarArchivo, prepararTabla, sello, tituloDe } from "./exportar";
import { COLORES, EMPRESA, cargarLogo, colorDeEstado } from "./reporteMarca";

/**
 * Exportacion de un listado a Excel (.xlsx) con la marca de la empresa.
 *
 * El archivo se lee como un reporte de la planta, no como un volcado de la
 * base: logo y nombre de la empresa arriba, titulo en el verde de la marca,
 * franja dorada, encabezados verdes congelados con filtro, filas cebra y un
 * pie con el sistema. Los numeros y las fechas se guardan como numeros y
 * fechas de verdad, asi se pueden sumar y ordenar en Excel.
 *
 * ExcelJS pesa: se carga solo cuando alguien exporta (`import()`), no en
 * la carga inicial del aplicativo.
 */
const FILA_TABLA = 6; // filas 1-4 encabezado, 5 aire, 6 encabezados de la tabla
const ANCHO_MIN = 12;
const ANCHO_MAX = 48;

const argb = (hex) => `FF${hex}`;
const relleno = (hex) => ({ type: "pattern", pattern: "solid", fgColor: { argb: argb(hex) } });
const borde = (hex = COLORES.linea) => {
  const lado = { style: "thin", color: { argb: argb(hex) } };
  return { top: lado, left: lado, bottom: lado, right: lado };
};

/**
 * El valor como debe quedar en la celda: numeros como numero, fechas
 * "aaaa-mm-dd" como fecha; lo demas, el texto legible (estados como en
 * pantalla). Los codigos (NIT, telefonos, "0012") son texto en la base y
 * se quedan como texto, para no perder ceros ni volverlos notacion cientifica.
 */
function valorExcel({ valor, texto }) {
  // "#,##0.##" deja una coma colgando en los enteros ("2,"): un formato para cada caso.
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return { valor, formato: Number.isInteger(valor) ? "#,##0" : "#,##0.00" };
  }
  const crudo = String(valor ?? "").trim();
  if (/^-?\d+\.\d+$/.test(crudo)) return { valor: Number(crudo), formato: "#,##0.00" };
  const fecha = crudo.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z?)?$/);
  if (fecha) {
    return { valor: new Date(Date.UTC(+fecha[1], +fecha[2] - 1, +fecha[3])), formato: "dd/mm/yyyy" };
  }
  return { valor: texto };
}

export async function exportarExcel({ filas = [], columnas = [], archivo = "export", titulo, alcance = "" }) {
  if (filas.length === 0) return 0;

  const [{ default: ExcelJS }, logo] = await Promise.all([import("exceljs"), cargarLogo()]);
  const tabla = prepararTabla({ filas, columnas });
  const total = Math.max(tabla.encabezados.length, 1);
  const nombreReporte = titulo || tituloDe(archivo);

  const libro = new ExcelJS.Workbook();
  libro.creator = EMPRESA.sistema;
  libro.company = EMPRESA.nombre;
  libro.title = nombreReporte;
  libro.created = new Date();

  const hoja = libro.addWorksheet(nombreReporte.slice(0, 31).replace(/[\\/*?:[\]]/g, " "), {
    views: [{ state: "frozen", ySplit: FILA_TABLA, showGridLines: false }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: total > 6 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.25 },
      printTitlesRow: `${FILA_TABLA}:${FILA_TABLA}`,
    },
    headerFooter: {
      oddFooter: `&L&8&K${COLORES.gris}${EMPRESA.nombre} · ${nombreReporte}&R&8&K${COLORES.gris}Página &P de &N`,
    },
  });

  // --- Anchos: por el contenido mas largo de cada columna ----------------
  hoja.columns = tabla.encabezados.map((encabezado, indice) => {
    const largo = Math.max(
      encabezado.length + 4,
      ...tabla.filas.slice(0, 300).map((fila) => String(fila[indice]?.texto ?? "").length + 2),
    );
    return { width: Math.min(Math.max(largo, ANCHO_MIN), ANCHO_MAX) };
  });
  const ultima = hoja.getColumn(total).letter;

  // --- Encabezado del reporte ----------------------------------------------
  const lineaDeEncabezado = (numero, texto, fuente, alto) => {
    hoja.mergeCells(`A${numero}:${ultima}${numero}`);
    const celda = hoja.getCell(`A${numero}`);
    celda.value = texto;
    celda.font = { name: "Calibri", ...fuente };
    celda.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    hoja.getRow(numero).height = alto;
  };
  lineaDeEncabezado(1, EMPRESA.nombre.split("").join(" "), { size: 9, bold: true, color: { argb: argb(COLORES.doradoTexto) } }, 20);
  lineaDeEncabezado(2, nombreReporte, { size: 20, bold: true, color: { argb: argb(COLORES.marca) } }, 32);
  lineaDeEncabezado(
    3,
    `NIT ${EMPRESA.nit}   ·   Generado el ${ahoraLegible()}   ·   ${alcance || `${filas.length} registros`}`,
    { size: 9.5, color: { argb: argb(COLORES.textoSuave) } },
    18,
  );
  // Franja dorada bajo el encabezado, como la del aplicativo.
  hoja.getRow(4).height = 5;
  for (let c = 1; c <= total; c++) hoja.getCell(4, c).fill = relleno(COLORES.dorado);
  hoja.getRow(5).height = 10;
  for (let fila = 1; fila <= 3; fila++) {
    for (let c = 1; c <= total; c++) hoja.getCell(fila, c).fill = relleno(COLORES.marfil);
  }

  // El logo, arriba a la derecha sobre el fondo marfil.
  if (logo) {
    const imagen = libro.addImage({ base64: logo, extension: "png" });
    const anchoUltima = (hoja.getColumn(total).width || ANCHO_MIN) * 7; // ~7 px por caracter
    const corrimiento = Math.max(0, total - 1 + Math.max(0, (anchoUltima - 70) / anchoUltima));
    hoja.addImage(imagen, { tl: { col: corrimiento, row: 0.15 }, ext: { width: 62, height: 62 }, editAs: "absolute" });
  }

  // --- Tabla -----------------------------------------------------------------
  const filaEncabezados = hoja.getRow(FILA_TABLA);
  filaEncabezados.values = tabla.encabezados;
  filaEncabezados.height = 26;
  filaEncabezados.eachCell((celda) => {
    celda.fill = relleno(COLORES.marca);
    celda.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: argb(COLORES.blanco) } };
    celda.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    celda.border = borde(COLORES.marca);
  });

  tabla.filas.forEach((fila, indice) => {
    const numero = FILA_TABLA + 1 + indice;
    const filaHoja = hoja.getRow(numero);
    filaHoja.height = 20;
    fila.forEach((dato, c) => {
      const celda = filaHoja.getCell(c + 1);
      const { valor, formato } = valorExcel(dato);
      celda.value = valor;
      if (formato) celda.numFmt = formato;
      const estado = colorDeEstado(dato.texto);
      celda.font = {
        name: "Calibri",
        size: 10,
        bold: Boolean(estado),
        color: { argb: argb(estado ?? COLORES.tinta) },
      };
      celda.alignment = {
        vertical: "middle",
        horizontal: formato && formato !== "dd/mm/yyyy" ? "right" : estado ? "center" : "left",
        indent: formato && formato !== "dd/mm/yyyy" ? 0 : 1,
      };
      celda.fill = relleno(indice % 2 === 0 ? COLORES.blanco : COLORES.zebra);
      celda.border = borde();
    });
  });

  const finTabla = FILA_TABLA + tabla.filas.length;
  hoja.autoFilter = { from: { row: FILA_TABLA, column: 1 }, to: { row: finTabla, column: total } };

  // Linea verde que cierra la tabla y pie con el sistema.
  for (let c = 1; c <= total; c++) {
    const celda = hoja.getCell(finTabla, c);
    celda.border = { ...celda.border, bottom: { style: "medium", color: { argb: argb(COLORES.marca) } } };
  }
  const pie = finTabla + 2;
  hoja.mergeCells(`A${pie}:${ultima}${pie}`);
  const celdaPie = hoja.getCell(`A${pie}`);
  celdaPie.value = `${EMPRESA.sistema}  ·  ${tabla.filas.length} registros  ·  ${EMPRESA.nombre}`;
  celdaPie.font = { name: "Calibri", size: 9, italic: true, color: { argb: argb(COLORES.gris) } };
  celdaPie.alignment = { horizontal: "left", indent: 1 };

  const contenido = await libro.xlsx.writeBuffer();
  descargarArchivo(
    contenido,
    `BGoat-${archivo}-${sello()}.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  return filas.length;
}
