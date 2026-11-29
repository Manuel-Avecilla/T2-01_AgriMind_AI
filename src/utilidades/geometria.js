// Utilidades puras para la geometría de las parcelas. Sin DOM ni Leaflet:
// Leaflet solo se usa en los componentes del mapa.

export const OPACIDAD_RELLENO = 0.35;
export const COLOR_POR_DEFECTO = '#1f9d63';

const RE_COLOR = /^#[0-9A-Fa-f]{6}$/;

function anilloExterior(geometria) {
  if (!geometria || geometria.type !== 'Polygon') return null;
  if (!Array.isArray(geometria.coordinates) || geometria.coordinates.length === 0) return null;
  const anillo = geometria.coordinates[0];
  return Array.isArray(anillo) ? anillo : null;
}

function puntoValido(punto) {
  return (
    Array.isArray(punto)
    && Number.isFinite(Number(punto[0]))
    && Number.isFinite(Number(punto[1]))
    && Math.abs(Number(punto[0])) <= 180
    && Math.abs(Number(punto[1])) <= 90
  );
}

export function esGeometriaValida(geometria) {
  const anillo = anilloExterior(geometria);
  if (!anillo || anillo.length < 4 || !anillo.every(puntoValido)) return false;
  const primero = anillo[0];
  const ultimo = anillo[anillo.length - 1];
  return Number(primero[0]) === Number(ultimo[0]) && Number(primero[1]) === Number(ultimo[1]);
}

export function colorValido(color) {
  return typeof color === 'string' && RE_COLOR.test(color);
}

export function colorSeguro(color) {
  return colorValido(color) ? color : COLOR_POR_DEFECTO;
}

/** Centroide del anillo exterior. Devuelve null si la geometría no es válida. */
export function centroideDePolygon(geometria) {
  const anillo = anilloExterior(geometria);
  if (!esGeometriaValida(geometria)) return null;

  const puntos = anillo.slice(0, -1).map(([longitud, latitud]) => [Number(longitud), Number(latitud)]);
  let areaDosVeces = 0;
  let sumaLongitud = 0;
  let sumaLatitud = 0;

  for (let indice = 0; indice < puntos.length; indice += 1) {
    const [x1, y1] = puntos[indice];
    const [x2, y2] = puntos[(indice + 1) % puntos.length];
    const cruz = x1 * y2 - x2 * y1;
    areaDosVeces += cruz;
    sumaLongitud += (x1 + x2) * cruz;
    sumaLatitud += (y1 + y2) * cruz;
  }

  const redondear = (valor) => Number(valor.toFixed(6));
  if (Math.abs(areaDosVeces) < 1e-12) {
    const media = puntos.reduce(
      (acumulado, punto) => [acumulado[0] + punto[0], acumulado[1] + punto[1]],
      [0, 0],
    );
    return {
      latitud: redondear(media[1] / puntos.length),
      longitud: redondear(media[0] / puntos.length),
    };
  }

  return {
    latitud: redondear(sumaLatitud / (3 * areaDosVeces)),
    longitud: redondear(sumaLongitud / (3 * areaDosVeces)),
  };
}

/**Bounds de Leaflet: [[sur, oeste], [norte, este]]. */
export function boundsDeGeoJSON(geometria) {
  const anillo = anilloExterior(geometria);
  if (!anillo || !anillo.every(puntoValido)) return null;

  const longitudes = anillo.map((punto) => Number(punto[0]));
  const latitudes = anillo.map((punto) => Number(punto[1]));
  return [
    [Math.min(...latitudes), Math.min(...longitudes)],
    [Math.max(...latitudes), Math.max(...longitudes)],
  ];
}

export function mismoGeoJSON(uno, dos) {
  return JSON.stringify(uno ?? null) === JSON.stringify(dos ?? null);
}
