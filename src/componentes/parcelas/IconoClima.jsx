// Iconos SVG inline del contexto meteorológico: un único componente con el
// mapeo código WMO → trazado minimalista (stroke, sin relleno).
//
// Contrato común de todos los trazados: viewBox 0 0 24 24, 1em × 1em (escalan
// con la fuente), fill="none", stroke="currentColor" (heredan el color del
// texto), trazo 1.75 con cabeceras y uniones redondeadas, decorativos
// (aria-hidden="true" + focusable="false"). Código desconocido, null o NaN →
// icono «desconocido»; nunca se lanza.

const TRAZO_NUBE_BASE = (
  <path d="M7 14.5C4.8 14.5 3 12.8 3 10.7 3 8.8 4.4 7.2 6.2 6.9 6.7 4.6 8.7 3 11.1 3c2.3 0 4.3 1.4 5 3.4 2.3.3 4.1 2.2 4.1 4.5 0 2-1.6 3.6-3.6 3.6Z" />
);

const TRAZO_SOL = (
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.4 5.4l2.1 2.1M16.5 16.5l2.1 2.1M18.6 5.4l-2.1 2.1M7.5 16.5l-2.1 2.1" />
  </>
);

// Sol pequeño (arriba-izquierda) con una nube pequeña (abajo-derecha).
const TRAZO_SOL_NUBE_PEQUENA = (
  <>
    <circle cx="8" cy="8.5" r="2.5" />
    <path d="M8 2.8v2M2.8 8.5h2M4.4 4.9l1.4 1.4M11.6 4.9l-1.4 1.4M4.4 12.1l1.4-1.4" />
    <g transform="translate(9.6 9.9) scale(0.55)">{TRAZO_NUBE_BASE}</g>
  </>
);

// Sol mediano asomándose tras una nube mediana.
const TRAZO_SOL_NUBE = (
  <>
    <circle cx="9" cy="9" r="3.25" />
    <path d="M9 2.2v2.3M2.2 9h2.3M4.2 4.2l1.6 1.6M13.8 4.2l-1.6 1.6M4.2 13.8l1.6-1.6" />
    <g transform="translate(7.2 6.6) scale(0.72)">{TRAZO_NUBE_BASE}</g>
  </>
);

const TRAZO_NUBE = (
  <g transform="translate(0 2.75)">{TRAZO_NUBE_BASE}</g>
);

// Nube con dos líneas horizontales (niebla).
const TRAZO_NIEBLA = (
  <>
    <g transform="translate(0 0.5)">{TRAZO_NUBE_BASE}</g>
    <path d="M5 18.5h14M8 21.5h8" />
  </>
);

// Nube con gotas pequeñas (llovizna).
const TRAZO_LLOVIZNA = (
  <>
    {TRAZO_NUBE_BASE}
    <path d="M8.5 17v1.4M12 18.2v1.4M15.5 17v1.4" />
  </>
);

// Nube con gotas (lluvia).
const TRAZO_LLUVIA = (
  <>
    {TRAZO_NUBE_BASE}
    <path d="M8.5 17v3M12 18v3M15.5 17v3" />
  </>
);

// Nube con gotas inclinadas y más largas (chubascos).
const TRAZO_CHUBASCOS = (
  <>
    {TRAZO_NUBE_BASE}
    <path d="M9 16.5l-1.2 4M13 16.5l-1.2 4M17 16.5l-1.2 4" />
  </>
);

// Nube con dos copos simples (asterisco de tres trazos).
const TRAZO_NIEVE = (
  <>
    {TRAZO_NUBE_BASE}
    <path d="M8.3 16.5v4M6.9 17.1l2.8 2.8M9.7 17.1l-2.8 2.8M15.7 16.5v4M14.3 17.1l2.8 2.8M17.1 17.1l-2.8 2.8" />
  </>
);

// Nube elevada con rayo.
const TRAZO_TORMENTA = (
  <>
    <g transform="translate(0 -1.25)">{TRAZO_NUBE_BASE}</g>
    <path d="M13.8 13.2 8.8 19.4H12l-1.6 3.4L15.6 17h-3.2l1.4-3.8Z" />
  </>
);

// Círculo con signo de interrogación (código desconocido).
const TRAZO_DESCONOCIDO = (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.7 9.2a2.4 2.4 0 1 1 3.9 1.9c-.9.6-1.4 1.1-1.4 2v.5M12.1 17.2h.01" />
  </>
);

// Gota única (probabilidad de lluvia diaria).
const TRAZO_GOTA = (
  <path d="M12 3.2c3 4.3 5.4 7.1 5.4 10.1a5.4 5.4 0 1 1-10.8 0c0-3 2.4-5.8 5.4-10.1Z" />
);

// Clave de trazado por código WMO abierto (código de la tabla de Open-Meteo).
// Los códigos no listados caen en «desconocido» sin lanzar.
const TRAZO_POR_CODIGO = Object.freeze({
  0: TRAZO_SOL,
  1: TRAZO_SOL_NUBE_PEQUENA,
  2: TRAZO_SOL_NUBE,
  3: TRAZO_NUBE,
  45: TRAZO_NIEBLA,
  48: TRAZO_NIEBLA,
  51: TRAZO_LLOVIZNA,
  53: TRAZO_LLOVIZNA,
  55: TRAZO_LLOVIZNA,
  56: TRAZO_LLOVIZNA,
  57: TRAZO_LLOVIZNA,
  61: TRAZO_LLUVIA,
  63: TRAZO_LLUVIA,
  65: TRAZO_LLUVIA,
  66: TRAZO_LLUVIA,
  67: TRAZO_LLUVIA,
  71: TRAZO_NIEVE,
  73: TRAZO_NIEVE,
  75: TRAZO_NIEVE,
  77: TRAZO_NIEVE,
  85: TRAZO_NIEVE,
  86: TRAZO_NIEVE,
  80: TRAZO_CHUBASCOS,
  81: TRAZO_CHUBASCOS,
  82: TRAZO_CHUBASCOS,
  95: TRAZO_TORMENTA,
  96: TRAZO_TORMENTA,
  97: TRAZO_TORMENTA,
  99: TRAZO_TORMENTA,
});

/** Envoltura SVG común a todos los iconos del contexto meteorológico. */
function SvgClima({ className, children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || undefined}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/**
 * Icono SVG decorativo del estado meteorológico para un código WMO abierto.
 * Tolerante como `describirCodigoTiempo`: código null/NaN/desconocido →
 * icono «desconocido»; nunca lanza.
 */
export function IconoClima({ codigo, className = '' }) {
  const numero = Number(codigo);
  const valido = codigo != null && codigo !== '' && Number.isFinite(numero);
  const trazo = (valido && TRAZO_POR_CODIGO[numero]) || TRAZO_DESCONOCIDO;
  return <SvgClima className={className}>{trazo}</SvgClima>;
}

/** Gota única decorativa (probabilidad de lluvia de la lista de 7 días). */
export function IconoGota({ className = '' }) {
  return <SvgClima className={className}>{TRAZO_GOTA}</SvgClima>;
}