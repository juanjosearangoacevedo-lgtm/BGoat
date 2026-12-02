import { ahoraLegible, prepararTabla, sello, tituloDe } from "./exportar";
import { COLORES, EMPRESA, aRGB, cargarLogo, colorDeEstado } from "./reporteMarca";

/**
 * Exportacion de un listado a PDF con la marca de la empresa.
 *
 * Cada pagina lleva el encabezado (logo de God's Eyes, nombre de la empresa
 * en dorado, titulo en el verde de la marca, franja dorada) y el pie con el
 * sistema y "Pagina X de Y". La primera pagina suma tres datos del reporte
 * (registros, alcance, fecha). La tabla repite sus encabezados verdes en
 * cada pagina, va en cebra y pinta los estados con el color de su chip.
 *
 * Con mas de 6 columnas la hoja sale horizontal para que quepan.
 * jsPDF se carga solo al exportar (`import()`).
 */
const MARGEN = 14; // mm
const ALTO_ENCABEZADO = 34;

export async function exportarPdf({ filas = [], columnas = [], archivo = "export", titulo, alcance = "" }) {
  if (filas.length === 0) return 0;

  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    cargarLogo(),
  ]);
  const tabla = prepararTabla({ filas, columnas });
  // Una columna se alinea a la derecha solo si TODOS sus valores son
  // numericos: asi "9812" y "AC-330" en la misma columna no quedan disparejos.
  const NUMERICO = /^-?[\d.]+(,\d+)?\s?%?$/;
  const columnasNumericas = tabla.encabezados.map((_, c) => {
    const textos = tabla.filas.map((fila) => fila[c].texto).filter(Boolean);
    return textos.length > 0 && textos.every((texto) => NUMERICO.test(texto) && texto.length < 14);
  });
  const nombreReporte = titulo || tituloDe(archivo);
  const generado = ahoraLegible();

  const doc = new jsPDF({
    orientation: tabla.encabezados.length > 6 ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
  doc.setProperties({ title: `${nombreReporte} · ${EMPRESA.nombre}`, creator: EMPRESA.sistema, author: EMPRESA.nombre });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();

  const color = (hex, tipo = "text") => {
    const [r, g, b] = aRGB(hex);
    if (tipo === "text") doc.setTextColor(r, g, b);
    if (tipo === "fill") doc.setFillColor(r, g, b);
    if (tipo === "draw") doc.setDrawColor(r, g, b);
  };

  /** Encabezado de marca: se dibuja en cada pagina. */
  const encabezado = () => {
    color(COLORES.marfil, "fill");
    doc.rect(0, 0, ancho, ALTO_ENCABEZADO - 4, "F");
    color(COLORES.dorado, "fill");
    doc.rect(0, ALTO_ENCABEZADO - 4, ancho, 1.4, "F");
    color(COLORES.marca, "fill");
    doc.rect(0, ALTO_ENCABEZADO - 2.6, ancho, 0.5, "F");

    let x = MARGEN;
    if (logo) {
      doc.addImage(logo, "PNG", MARGEN, 5, 20, 20);
      x = MARGEN + 25;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setCharSpace(1.2);
    color(COLORES.doradoTexto);
    doc.text(EMPRESA.nombre, x, 10.5);
    doc.setCharSpace(0);

    doc.setFontSize(17);
    color(COLORES.marca);
    doc.text(nombreReporte, x, 18.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    color(COLORES.textoSuave);
    doc.text(`NIT ${EMPRESA.nit}`, x, 24.5);

    // A la derecha, el sistema que lo genera.
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    color(COLORES.marca);
    doc.text("BGoat", ancho - MARGEN, 11, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    color(COLORES.gris);
    doc.text("Sistema de Gestión de Producción", ancho - MARGEN, 15.5, { align: "right" });
  };

  /** Pie de pagina; el total de paginas se rellena al final. */
  const pie = (pagina) => {
    color(COLORES.linea, "draw");
    doc.setLineWidth(0.3);
    doc.line(MARGEN, alto - 12, ancho - MARGEN, alto - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    color(COLORES.gris);
    doc.text(`${EMPRESA.sistema}  ·  ${EMPRESA.nombre}`, MARGEN, alto - 7.5);
    doc.text(`Página ${pagina} de {total}`, ancho - MARGEN, alto - 7.5, { align: "right" });
  };

  // --- Resumen de la primera pagina: tres fichas ------------------------
  encabezado();
  const fichas = [
    ["REGISTROS", String(filas.length)],
    ["ALCANCE", alcance || "Listado completo"],
    ["GENERADO", generado],
  ];
  const anchoFicha = (ancho - MARGEN * 2 - 8) / fichas.length;
  fichas.forEach(([etiqueta, valor], i) => {
    const fx = MARGEN + i * (anchoFicha + 4);
    const fy = ALTO_ENCABEZADO + 4;
    color(i === 0 ? COLORES.marcaSuave : COLORES.doradoSuave, "fill");
    doc.roundedRect(fx, fy, anchoFicha, 15, 2.5, 2.5, "F");
    color(i === 0 ? COLORES.marca : COLORES.dorado, "fill");
    doc.roundedRect(fx, fy, 1.6, 15, 0.8, 0.8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setCharSpace(0.8);
    color(i === 0 ? COLORES.marcaClaro : COLORES.doradoTexto);
    doc.text(etiqueta, fx + 5, fy + 5.5);
    doc.setCharSpace(0);
    doc.setFontSize(11);
    color(COLORES.tinta);
    doc.text(doc.splitTextToSize(valor, anchoFicha - 8)[0], fx + 5, fy + 11.5);
  });

  // --- Tabla -----------------------------------------------------------------
  autoTable(doc, {
    head: [tabla.encabezados],
    body: tabla.filas.map((fila) => fila.map((dato) => dato.texto)),
    startY: ALTO_ENCABEZADO + 24,
    margin: { top: ALTO_ENCABEZADO + 5, left: MARGEN, right: MARGEN, bottom: 18 },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: tabla.encabezados.length > 9 ? 7 : 8,
      cellPadding: { top: 2.4, bottom: 2.4, left: 2.6, right: 2.6 },
      textColor: aRGB(COLORES.tinta),
      lineColor: aRGB(COLORES.linea),
      lineWidth: 0.15,
      valign: "middle",
      overflow: "linebreak",
    },
    columnStyles: Object.fromEntries(
      columnasNumericas.map((numerica, c) => [c, numerica ? { halign: "right" } : {}]),
    ),
    headStyles: {
      fillColor: aRGB(COLORES.marca),
      textColor: aRGB(COLORES.blanco),
      fontStyle: "bold",
      halign: "center",
      lineColor: aRGB(COLORES.marca),
    },
    bodyStyles: { fillColor: aRGB(COLORES.blanco) },
    alternateRowStyles: { fillColor: aRGB(COLORES.zebra) },
    didParseCell: (datos) => {
      if (datos.section !== "body") return;
      const estado = colorDeEstado(String(datos.cell.raw ?? ""));
      if (estado) {
        datos.cell.styles.textColor = aRGB(estado);
        datos.cell.styles.fontStyle = "bold";
        datos.cell.styles.halign = "center";
      } else if (columnasNumericas[datos.column.index]) {
        datos.cell.styles.halign = "right";
      }
    },
    didDrawPage: (datos) => {
      if (datos.pageNumber > 1) encabezado();
      pie(datos.pageNumber);
    },
  });

  // "Pagina X de {total}" -> el total real, ya con todas las paginas.
  if (typeof doc.putTotalPages === "function") doc.putTotalPages("{total}");

  doc.save(`BGoat-${archivo}-${sello()}.pdf`);
  return filas.length;
}
