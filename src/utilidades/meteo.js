// Meteorología: catálogo WMO, umbrales y evaluación de avisos.
// Funciones puras: sin fetch, Supabase ni DOM. La ventana de 24 h se calcula
// con las horas ISO que devuelve Open-Meteo, nunca con la hora del navegador.

import { evaluarParcela, umbralesDeParcela } from './alertas.js';

// Umbrales orientativos del proyecto (avisos derivados, no oficiales).
// Congelados para poder ajustarlos y verificarlos sin efectos colaterales.
export const UMBRALES_METEO = Object.freeze({
  ventanaHoras: 24,
  lluvia: Object.freeze({ aviso: 20, peligro: 40 }), // mm en 24 h
  rachas: Object.freeze({ aviso: 60, peligro: 90 }), // km/h en 24 h
  helada: Object.freeze({ aviso: 0, peligro: -3 }), // °C de mínima diaria
  calor: Object.freeze({ aviso: 35, peligro: 40 }), // °C de máxima diaria
  uv: Object.freeze({ aviso: 8, peligro: 11 }), // índice UV máximo diario
  demandaHidrica: Object.freeze({ et0: 5, lluviaMaxima: 1 }), // mm
  lluviaUtil: Object.freeze({ probabilidad: 60, lluvia: 5 }), // % y mm en 24 h
});

// Catálogo WMO que usa Open-Meteo. `icono` es un emoji listo para pintar como
// texto; la interfaz debe acompañarlo siempre de la etiqueta y aria-label.
const CODIGOS_WMO = Object.freeze({
  0: { etiqueta: 'Cielo despejado', icono: '☀️', lluvia: false, nieve: false, tormenta: false },
  1: { etiqueta: 'Mayormente despejado', icono: '🌤️', lluvia: false, nieve: false, tormenta: false },
  2: { etiqueta: 'Parcialmente nublado', icono: '⛅', lluvia: false, nieve: false, tormenta: false },
  3: { etiqueta: 'Nublado', icono: '☁️', lluvia: false, nieve: false, tormenta: false },
  45: { etiqueta: 'Niebla', icono: '🌫️', lluvia: false, nieve: false, tormenta: false },
  48: { etiqueta: 'Niebla con escarcha', icono: '🌫️', lluvia: false, nieve: false, tormenta: false },
  51: { etiqueta: 'Llovizna ligera', icono: '🌦️', lluvia: true, nieve: false, tormenta: false },
  53: { etiqueta: 'Llovizna moderada', icono: '🌦️', lluvia: true, nieve: false, tormenta: false },
  55: { etiqueta: 'Llovizna densa', icono: '🌦️', lluvia: true, nieve: false, tormenta: false },
  56: { etiqueta: 'Llovizna helada ligera', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  57: { etiqueta: 'Llovizna helada densa', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  61: { etiqueta: 'Lluvia ligera', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  63: { etiqueta: 'Lluvia moderada', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  65: { etiqueta: 'Lluvia intensa', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  66: { etiqueta: 'Lluvia helada ligera', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  67: { etiqueta: 'Lluvia helada intensa', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  71: { etiqueta: 'Nieve ligera', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  73: { etiqueta: 'Nieve moderada', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  75: { etiqueta: 'Nieve intensa', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  77: { etiqueta: 'Granos de nieve', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  80: { etiqueta: 'Chubascos ligeros', icono: '🌦️', lluvia: true, nieve: false, tormenta: false },
  81: { etiqueta: 'Chubascos moderados', icono: '🌦️', lluvia: true, nieve: false, tormenta: false },
  82: { etiqueta: 'Chubascos violentos', icono: '🌧️', lluvia: true, nieve: false, tormenta: false },
  85: { etiqueta: 'Chubascos de nieve ligeros', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  86: { etiqueta: 'Chubascos de nieve intensos', icono: '🌨️', lluvia: false, nieve: true, tormenta: false },
  95: { etiqueta: 'Tormenta', icono: '⛈️', lluvia: true, nieve: false, tormenta: true },
  96: { etiqueta: 'Tormenta con granizo ligero', icono: '⛈️', lluvia: true, nieve: false, tormenta: true },
  97: { etiqueta: 'Tormenta con granizo fuerte', icono: '⛈️', lluvia: true, nieve: false, tormenta: true },
  99: { etiqueta: 'Tormenta con granizo intenso', icono: '⛈️', lluvia: true, nieve: false, tormenta: true },
});

const DESCONOCIDO = Object.freeze({
  etiqueta: 'Condición desconocida',
  icono: '❓',
  lluvia: false,
  nieve: false,
  tormenta: false,
});

const CODIGOS_TORMENTA = new Set([95, 96, 97, 99]);
const CODIGOS_NIEVE = new Set([71, 73, 75, 77, 85, 86]);
const CODIGOS_NIEBLA = new Set([45, 48]);

const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const num = (valor) => formatoNumero.format(valor);

/** Descripción en español de un código WMO. Nunca lanza: código desconocido → fallback. */
export function describirCodigoTiempo(codigo) {
  const numero = Number(codigo);
  if (codigo == null || codigo === '' || !Number.isFinite(numero)) return DESCONOCIDO;
  return CODIGOS_WMO[numero] ?? DESCONOCIDO;
}

function numeroONull(valor) {
  if (valor == null || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function maximo(valores) {
  let max = null;
  for (const valor of valores) {
    const numero = numeroONull(valor);
    if (numero == null) continue;
    max = max == null ? numero : Math.max(max, numero);
  }
  return max;
}

function suma(valores) {
  let total = null;
  for (const valor of valores) {
    const numero = numeroONull(valor);
    if (numero == null) continue;
    total = total == null ? numero : total + numero;
  }
  return total;
}

function horaDeAncla(prevision) {
  const candidatas = [prevision?.actual?.hora, prevision?.horario?.[0]?.hora];
  for (const candidata of candidatas) {
    if (typeof candidata === 'string' && candidata.length >= 13) return candidata.slice(0, 13);
  }
  return null;
}

/**
 * Entradas horarias de las próximas 24 h. La ventana arranca en `actual.hora`
 * truncada a la hora y avanza 24 entradas ISO; si no hay coincidencia, usa las
 * primeras 24. No usa `new Date()` ni la zona horaria del navegador.
 */
function ventana24h(prevision) {
  const horario = Array.isArray(prevision?.horario) ? prevision.horario : [];
  if (horario.length === 0) return [];

  const ancla = horaDeAncla(prevision);
  let inicio = 0;
  if (ancla) {
    const indice = horario.findIndex(
      (hora) => typeof hora?.hora === 'string' && hora.hora.slice(0, 13) === ancla,
    );
    if (indice >= 0) inicio = indice;
  }

  return horario.slice(inicio, inicio + UMBRALES_METEO.ventanaHoras);
}

function codigosHorarios(ventana) {
  const codigos = [];
  for (const hora of ventana) {
    const codigo = numeroONull(hora?.codigoTiempo);
    if (codigo != null) codigos.push(codigo);
  }
  return codigos;
}

function primerDia(prevision) {
  const diario = Array.isArray(prevision?.diario) ? prevision.diario : [];
  return diario[0] ?? null;
}

function deduplicar(lista) {
  const vistos = new Set();
  return lista.filter((item) => {
    if (vistos.has(item)) return false;
    vistos.add(item);
    return true;
  });
}

/**
 * Resumen de las próximas 24 h a partir de `prevision.horario`.
 * @returns {{ horas: number, probabilidadLluviaMax: number|null,
 *             precipitacionTotal: number|null, rachasMax: number|null, uvMax: number|null }}
 */
export function resumirProximas24h(prevision) {
  const ventana = ventana24h(prevision);
  return {
    horas: ventana.length,
    probabilidadLluviaMax: maximo(ventana.map((hora) => hora?.probabilidadLluvia)),
    precipitacionTotal: suma(ventana.map((hora) => hora?.precipitacion)),
    rachasMax: maximo(ventana.map((hora) => hora?.rachas)),
    uvMax: maximo(ventana.map((hora) => hora?.uv)),
  };
}

/**
 * Avisos derivados y recomendaciones agrarias. Pura y tolerante a previsiones
 * incompletas: nunca lanza y devuelve listas vacías/parciales.
 * @returns {{ probabilidadLluvia24h: number|null, lluviaPrevista24h: number|null,
 *             avisos: Array<{ id: string, tipo: string, nivel: 'info'|'aviso'|'peligro',
 *                             titulo: string, detalle: string, recomendacion: string }>,
 *             recomendaciones: string[] }}
 */
export function evaluarMeteo(prevision) {
  const resumen = resumirProximas24h(prevision);
  const ventana = ventana24h(prevision);
  const dia = primerDia(prevision);
  const avisos = [];

  const lluvia24h = resumen.precipitacionTotal;
  const probabilidad24h = resumen.probabilidadLluviaMax;

  if (lluvia24h != null && lluvia24h >= UMBRALES_METEO.lluvia.aviso) {
    const peligro = lluvia24h >= UMBRALES_METEO.lluvia.peligro;
    avisos.push({
      id: 'lluvia-intensa',
      tipo: 'lluvia',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'Lluvia muy intensa prevista' : 'Lluvia intensa prevista',
      detalle: `${num(lluvia24h)} mm previstos en las próximas 24 h`,
      recomendacion: 'Revisar drenaje y posponer tratamientos',
    });
  }

  const codigos = codigosHorarios(ventana);
  const tormentas = [...new Set(codigos.filter((codigo) => CODIGOS_TORMENTA.has(codigo)))];
  if (tormentas.length > 0) {
    const peligro = tormentas.some((codigo) => codigo !== 95);
    avisos.push({
      id: 'tormenta',
      tipo: 'tormenta',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'Tormenta fuerte prevista' : 'Tormenta prevista',
      detalle: `Código WMO ${tormentas.join(', ')} en las próximas 24 h`,
      recomendacion: 'Asegurar material y no trabajar al aire libre',
    });
  }

  const rachas = resumen.rachasMax;
  if (rachas != null && rachas >= UMBRALES_METEO.rachas.aviso) {
    const peligro = rachas >= UMBRALES_METEO.rachas.peligro;
    avisos.push({
      id: 'viento',
      tipo: 'viento',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'Rachas muy fuertes previstas' : 'Rachas fuertes previstas',
      detalle: `${num(rachas)} km/h de racha máxima en las próximas 24 h`,
      recomendacion: 'Asegurar estructuras y proteger cultivos',
    });
  }

  const minima = numeroONull(dia?.temperaturaMin);
  if (minima != null && minima <= UMBRALES_METEO.helada.aviso) {
    const peligro = minima <= UMBRALES_METEO.helada.peligro;
    avisos.push({
      id: 'helada',
      tipo: 'helada',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'Helada intensa prevista' : 'Riesgo de helada',
      detalle: `${num(minima)} °C de mínima prevista hoy`,
      recomendacion: 'Proteger cultivos sensibles y revisar riego',
    });
  }

  const maxima = numeroONull(dia?.temperaturaMax);
  if (maxima != null && maxima >= UMBRALES_METEO.calor.aviso) {
    const peligro = maxima >= UMBRALES_METEO.calor.peligro;
    avisos.push({
      id: 'calor',
      tipo: 'calor',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'Calor extremo previsto' : 'Calor intenso previsto',
      detalle: `${num(maxima)} °C de máxima prevista hoy`,
      recomendacion: 'Regar a primera/última hora y sombrear si procede',
    });
  }

  const uv = numeroONull(dia?.uvMax);
  if (uv != null && uv >= UMBRALES_METEO.uv.aviso) {
    const peligro = uv >= UMBRALES_METEO.uv.peligro;
    avisos.push({
      id: 'uv-alto',
      tipo: 'uv',
      nivel: peligro ? 'peligro' : 'aviso',
      titulo: peligro ? 'UV muy alto previsto' : 'UV alto previsto',
      detalle: `Índice UV máximo ${num(uv)}`,
      recomendacion: 'Evitar labores al mediodía y proteger la piel',
    });
  }

  const et0 = numeroONull(dia?.et0);
  const lluviaDia = numeroONull(dia?.precipitacion);
  if (et0 != null && et0 >= UMBRALES_METEO.demandaHidrica.et0
    && lluviaDia != null && lluviaDia < UMBRALES_METEO.demandaHidrica.lluviaMaxima) {
    avisos.push({
      id: 'demanda-hidrica',
      tipo: 'riego',
      nivel: 'aviso',
      titulo: 'Alta demanda hídrica',
      detalle: `ET0 de ${num(et0)} mm y solo ${num(lluviaDia)} mm de lluvia hoy`,
      recomendacion: 'Revisar el riego y el acolchado',
    });
  }

  const nieve = [...new Set(codigos.filter((codigo) => CODIGOS_NIEVE.has(codigo)))];
  if (nieve.length > 0) {
    avisos.push({
      id: 'nieve',
      tipo: 'nieve',
      nivel: 'info',
      titulo: 'Nieve prevista',
      detalle: `Código WMO ${nieve.join(', ')} en las próximas 24 h`,
      recomendacion: 'Proteger cultivos y revisar accesos',
    });
  }

  const niebla = [...new Set(codigos.filter((codigo) => CODIGOS_NIEBLA.has(codigo)))];
  if (niebla.length > 0) {
    avisos.push({
      id: 'niebla',
      tipo: 'niebla',
      nivel: 'info',
      titulo: 'Niebla prevista',
      detalle: `Código WMO ${niebla.join(', ')} en las próximas 24 h`,
      recomendacion: 'Extremar precauciones en tratamientos',
    });
  }

  if (probabilidad24h != null && lluvia24h != null
    && probabilidad24h >= UMBRALES_METEO.lluviaUtil.probabilidad
    && lluvia24h >= UMBRALES_METEO.lluviaUtil.lluvia) {
    avisos.push({
      id: 'lluvia-util',
      tipo: 'lluvia',
      nivel: 'info',
      titulo: 'Lluvia útil prevista',
      detalle: `${num(probabilidad24h)} % de probabilidad y ${num(lluvia24h)} mm en las próximas 24 h`,
      recomendacion: 'Retrasar el riego previsto',
    });
  }

  return {
    probabilidadLluvia24h: probabilidad24h,
    lluviaPrevista24h: lluvia24h,
    avisos,
    recomendaciones: deduplicar(avisos.map((aviso) => aviso.recomendacion)),
  };
}

/**
 * Semáforo de riego con la probabilidad de lluvia de la previsión.
 * Reutiliza `evaluarParcela` y `umbralesDeParcela` sin duplicar reglas.
 * @returns {ReturnType<typeof evaluarParcela>}
 */
export function evaluarRiegoConMeteo(parcela, prevision) {
  const probabilidad = Number(
    prevision?.evaluacion?.probabilidadLluvia24h ?? prevision?.probabilidadLluvia24h,
  );
  const contexto = Number.isFinite(probabilidad) ? { probabilidadLluvia24h: probabilidad } : null;
  return evaluarParcela(parcela?.humedad_suelo, contexto, umbralesDeParcela(parcela));
}
