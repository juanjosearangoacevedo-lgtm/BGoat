/**
 * La identidad de los reportes descargados (Excel y PDF): empresa, logo y
 * colores.
 *
 * Los colores se repiten aqui en hexadecimal y no se leen de `paleta.css`
 * porque un archivo no entiende `var(--marca)`, y porque el reporte sale
 * siempre con la paleta CLARA aunque la persona use el modo oscuro: es un
 * documento para imprimir o mandar al cliente. Si cambia la paleta clara de
 * `paleta.css`, se actualiza tambien aqui.
 *
 * El logo es el mismo del menu lateral (`public/image.png`).
 */
export const EMPRESA = {
  nombre: "GOD'S EYES SAS",
  nit: "901.295.976-7",
  sistema: "BGoat · Sistema de Gestión de Producción",
  logo: "/image.png",
};

/** Hex sin "#", como los piden ExcelJS (ARGB) y jsPDF (RGB). */
export const COLORES = {
  marca: "0F4C3F",
  marcaClaro: "2F8068",
  marcaSuave: "DCEAE1",
  dorado: "D08E10",
  doradoTexto: "B46A12",
  doradoSuave: "FBEFD9",
  marfil: "FBF8F2",
  zebra: "F6F3EC",
  tinta: "12201B",
  textoSuave: "5C6B64",
  gris: "8B968F",
  linea: "E4E9E6",
  blanco: "FFFFFF",
  exito: "1F8A3B",
  peligro: "C02626",
};

/** "0F4C3F" -> [15, 76, 63], para jsPDF. */
export const aRGB = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Color del texto de un estado en el reporte, como el chip de la pantalla:
 * verde lo que esta bien o activo, dorado lo que espera, rojo lo detenido.
 */
const COLOR_ESTADO = {
  Activo: COLORES.exito,
  Finalizado: COLORES.exito,
  Cerrada: COLORES.marcaClaro,
  "En proceso": COLORES.marca,
  Abierta: COLORES.marca,
  Pendiente: COLORES.doradoTexto,
  Planeada: COLORES.doradoTexto,
  Inactivo: COLORES.gris,
  Retirado: COLORES.gris,
  Anulado: COLORES.peligro,
  Bloqueado: COLORES.peligro,
};
export const colorDeEstado = (texto) => COLOR_ESTADO[texto] ?? null;

let logoEnMemoria = null;

/**
 * El logo como data URL (PNG), recortado en circulo con fondo transparente.
 *
 * El archivo original es cuadrado, con esquinas blancas y una raya en el
 * borde derecho; sobre el fondo marfil del encabezado se notaba el cuadro.
 * Se recorta una vez por sesion. Si no carga, el reporte sale igual sin
 * logo: no vale la pena fallar la descarga por eso.
 */
export async function cargarLogo() {
  if (logoEnMemoria) return logoEnMemoria;
  try {
    const imagen = await new Promise((resolver, rechazar) => {
      const elemento = new Image();
      elemento.onload = () => resolver(elemento);
      elemento.onerror = rechazar;
      elemento.src = EMPRESA.logo;
    });
    const lado = Math.min(imagen.naturalWidth, imagen.naturalHeight);
    const lienzo = document.createElement("canvas");
    lienzo.width = lado;
    lienzo.height = lado;
    const contexto = lienzo.getContext("2d");
    contexto.beginPath();
    // Un poco menos que el lado: deja por fuera la raya del borde.
    contexto.arc(lado / 2, lado / 2, lado * 0.485, 0, Math.PI * 2);
    contexto.clip();
    contexto.drawImage(
      imagen,
      (imagen.naturalWidth - lado) / 2,
      (imagen.naturalHeight - lado) / 2,
      lado,
      lado,
      0,
      0,
      lado,
      lado,
    );
    logoEnMemoria = lienzo.toDataURL("image/png");
    return logoEnMemoria;
  } catch {
    return null;
  }
}
