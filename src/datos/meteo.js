// Acceso a Open-Meteo y caché de previsiones por parcela.
// Sin DOM: solo `fetch` y `localStorage` (con tolerancia a bloqueos y cuota).
// Las reglas meteorológicas viven en `utilidades/meteo.js`; aquí solo se
// construyen URLs, se normaliza la respuesta y se cachea.

import { evaluarMeteo } from '../utilidades/meteo.js';

export const METEO_TTL_MS = 20 * 60 * 1000;
export const METEO_CACHE_KEY = 'agrimind:meteo:v1';
export const MAX_COORDENADAS_POR_PETICION = 50;

const METEO_URL = 'https://api.open-meteo.com/v1/forecast';
// Las entradas de más de 7 días se purgan de localStorage.
const CACHE_MAX_EDAD_MS = 7 * 24 * 60 * 60 * 1000;
// Límite de peticiones simultáneas a Open-Meteo (plan gratuito).
const MAX_PETICIONES_SIMULTANEAS = 2;

const VARIABLES_ACTUAL = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'is_day',
].join(',');

const VARIABLES_HORARIAS = [
  'temperature_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'uv_index',
  'soil_moisture_0_to_1cm',
  'soil_temperature_0cm',
].join(',');

const VARIABLES_DIARIAS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
  'et0_fao_evapotranspiration',
].join(',');

// Caché en memoria de la pestaña: clave de coordenada -> { actualizadoEn, datos }.
const cacheMemoria = new Map();

function numeroONull(valor) {
  if (valor == null || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function textoONull(valor) {
  return typeof valor === 'string' && valor !== '' ? valor : null;
}

function booleanoONull(valor) {
  if (valor === 1 || valor === true) return true;
  if (valor === 0 || valor === false) return false;
  return null;
}

function redondearCoordenada(valor) {
  if (valor == null || valor === '') return null;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  return Number(numero.toFixed(3));
}

/** Clave estable de una coordenada redondeada a 3 decimales (~110 m). */
export function claveCoordenada(lat, lon) {
  const latitud = redondearCoordenada(lat);
  const longitud = redondearCoordenada(lon);
  if (latitud == null || longitud == null) return null;
  return `${latitud},${longitud}`;
}

/**
 * URL de Open-Meteo para una o varias coordenadas. Sin `apikey` ni datos de
 * usuario: solo latitud, longitud, variables, `timezone=auto` y 7 días.
 * @param {Array<{ lat: number, lon: number }>} coordenadas
 */
export function construirUrlMeteo(coordenadas) {
  const lista = Array.isArray(coordenadas) ? coordenadas : [];
  if (lista.length === 0) return null;

  const url = new URL(METEO_URL);
  url.searchParams.set('latitude', lista.map((punto) => punto.lat).join(','));
  url.searchParams.set('longitude', lista.map((punto) => punto.lon).join(','));
  url.searchParams.set('current', VARIABLES_ACTUAL);
  url.searchParams.set('hourly', VARIABLES_HORARIAS);
  url.searchParams.set('daily', VARIABLES_DIARIAS);
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');
  // `location_id` solo hace falta con varias coordenadas; la respuesta se
  // mapea por ese id y, si falta, por el orden de la petición.
  if (lista.length > 1) {
    url.searchParams.set('location_id', lista.map((_, indice) => indice).join(','));
  }
  return url.toString();
}

/** Normaliza la respuesta de Open-Meteo al contrato `PrevisionParcela` sin evaluación. */
function normalizarPrevisionBase(datos, coordenada) {
  const bruto = datos && typeof datos === 'object' ? datos : {};
  const actual = bruto.current && typeof bruto.current === 'object' ? bruto.current : {};
  const horario = bruto.hourly && typeof bruto.hourly === 'object' ? bruto.hourly : {};
  const diario = bruto.daily && typeof bruto.daily === 'object' ? bruto.daily : {};

  const horas = Array.isArray(horario.time) ? horario.time : [];
  const dias = Array.isArray(diario.time) ? diario.time : [];

  return {
    coordenada: {
      lat: numeroONull(coordenada?.lat),
      lon: numeroONull(coordenada?.lon),
    },
    timezone: textoONull(bruto.timezone),
    actual: {
      hora: textoONull(actual.time),
      temperatura: numeroONull(actual.temperature_2m),
      sensacion: numeroONull(actual.apparent_temperature),
      humedadRelativa: numeroONull(actual.relative_humidity_2m),
      precipitacion: numeroONull(actual.precipitation),
      codigoTiempo: numeroONull(actual.weather_code),
      viento: numeroONull(actual.wind_speed_10m),
      rachas: numeroONull(actual.wind_gusts_10m),
      esDia: booleanoONull(actual.is_day),
    },
    horario: horas.map((hora, indice) => ({
      hora: textoONull(hora),
      temperatura: numeroONull(horario.temperature_2m?.[indice]),
      probabilidadLluvia: numeroONull(horario.precipitation_probability?.[indice]),
      precipitacion: numeroONull(horario.precipitation?.[indice]),
      codigoTiempo: numeroONull(horario.weather_code?.[indice]),
      viento: numeroONull(horario.wind_speed_10m?.[indice]),
      rachas: numeroONull(horario.wind_gusts_10m?.[indice]),
      uv: numeroONull(horario.uv_index?.[indice]),
      humedadSuelo: numeroONull(horario.soil_moisture_0_to_1cm?.[indice]),
      temperaturaSuelo: numeroONull(horario.soil_temperature_0cm?.[indice]),
    })),
    diario: dias.map((fecha, indice) => ({
      fecha: textoONull(fecha),
      codigoTiempo: numeroONull(diario.weather_code?.[indice]),
      temperaturaMax: numeroONull(diario.temperature_2m_max?.[indice]),
      temperaturaMin: numeroONull(diario.temperature_2m_min?.[indice]),
      precipitacion: numeroONull(diario.precipitation_sum?.[indice]),
      probabilidadLluviaMax: numeroONull(diario.precipitation_probability_max?.[indice]),
      vientoMax: numeroONull(diario.wind_speed_10m_max?.[indice]),
      rachasMax: numeroONull(diario.wind_gusts_10m_max?.[indice]),
      uvMax: numeroONull(diario.uv_index_max?.[indice]),
      amanecer: textoONull(diario.sunrise?.[indice]),
      atardecer: textoONull(diario.sunset?.[indice]),
      et0: numeroONull(diario.et0_fao_evapotranspiration?.[indice]),
    })),
  };
}

/**
 * Normaliza la respuesta de Open-Meteo al contrato `PrevisionParcela`,
 * incluyendo la evaluación de avisos calculada al leer.
 */
export function normalizarPrevision(datos, coordenada) {
  const base = normalizarPrevisionBase(datos, coordenada);
  return { ...base, evaluacion: evaluarMeteo(base) };
}

function conEvaluacion(base) {
  return { ...base, evaluacion: evaluarMeteo(base) };
}

// ---------------------------------------------------------------------------
// Caché
// ---------------------------------------------------------------------------

function leerCacheLocal() {
  try {
    const almacen = globalThis.localStorage;
    if (!almacen) return {};
    const bruto = almacen.getItem(METEO_CACHE_KEY);
    if (!bruto) return {};
    const datos = JSON.parse(bruto);
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return {};
    return datos;
  } catch {
    // localStorage bloqueado o JSON corrupto: se sigue con la caché en memoria.
    return {};
  }
}

function guardarCacheLocal(cache) {
  try {
    globalThis.localStorage?.setItem(METEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Cuota llena o almacenamiento bloqueado: la caché en memoria sigue viva.
  }
}

function entradaValida(entrada, ahora) {
  if (!entrada || typeof entrada !== 'object') return false;
  if (!entrada.datos || typeof entrada.datos !== 'object') return false;
  const actualizadoEn = Number(entrada.actualizadoEn);
  if (!Number.isFinite(actualizadoEn)) return false;
  return ahora - actualizadoEn <= CACHE_MAX_EDAD_MS;
}

/** Une localStorage y memoria, purga entradas de más de 7 días y devuelve el mapa vigente. */
function cargarCache(ahora) {
  const local = leerCacheLocal();
  const cache = {};
  let purgado = false;

  for (const [clave, entrada] of Object.entries(local)) {
    if (entradaValida(entrada, ahora)) cache[clave] = entrada;
    else purgado = true;
  }

  for (const [clave, entrada] of [...cacheMemoria.entries()]) {
    if (!entradaValida(entrada, ahora)) {
      cacheMemoria.delete(clave);
      continue;
    }
    const previa = cache[clave];
    if (!previa || Number(entrada.actualizadoEn) >= Number(previa.actualizadoEn)) {
      cache[clave] = entrada;
    }
  }

  if (purgado) guardarCacheLocal(cache);
  return cache;
}

function guardarEnCache(cache, clave, entrada) {
  cache[clave] = entrada;
  cacheMemoria.set(clave, entrada);
  guardarCacheLocal(cache);
}

function esFresca(entrada, ahora) {
  if (!entrada) return false;
  return ahora - Number(entrada.actualizadoEn) < METEO_TTL_MS;
}

// ---------------------------------------------------------------------------
// Red
// ---------------------------------------------------------------------------

function mensajeHttp(estado) {
  if (estado === 429) {
    return 'Open-Meteo ha limitado las peticiones (HTTP 429). Espera unos minutos y reintenta.';
  }
  if (estado >= 500) {
    return `Open-Meteo no está disponible ahora mismo (HTTP ${estado}). Reintenta más tarde.`;
  }
  return `Open-Meteo respondió con un error (HTTP ${estado}).`;
}

function mensajeDeError(error) {
  if (error instanceof SyntaxError) return 'Open-Meteo devolvió una respuesta no válida.';
  if (error instanceof TypeError) return 'No se pudo conectar con Open-Meteo.';
  const mensaje = error instanceof Error ? error.message : String(error ?? '');
  return mensaje || 'No se pudo conectar con Open-Meteo.';
}

function trocear(lista, tamano) {
  const trozos = [];
  for (let indice = 0; indice < lista.length; indice += tamano) {
    trozos.push(lista.slice(indice, indice + tamano));
  }
  return trozos;
}

/** Ejecuta tareas con un máximo de peticiones simultáneas. */
async function limitarConcurrencia(elementos, limite, tarea) {
  const pendientes = [...elementos];
  const trabajadores = Array.from(
    { length: Math.min(limite, pendientes.length) },
    async () => {
      while (pendientes.length > 0) {
        const elemento = pendientes.shift();
        await tarea(elemento);
      }
    },
  );
  await Promise.all(trabajadores);
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

/**
 * Carga la previsión de las parcelas con coordenadas, agrupando y cacheando.
 * No lanza por fallos parciales: devuelve las previsiones disponibles y los
 * errores agrupados por parcelas.
 * @param {Array<{ id: string, latitud: number|string|null, longitud: number|string|null }>} parcelas
 * @param {{ forzar?: boolean, ahora?: number }} [opciones]
 * @returns {Promise<{ porParcela: Record<string, object>, actualizadoEn: number|null,
 *                     origen: 'red'|'cache'|'mixta',
 *                     errores: Array<{ mensaje: string, parcelaIds: string[] }> }>}
 */
export async function cargarMeteoParcelas(parcelas, { forzar = false, ahora = Date.now() } = {}) {
  const lista = Array.isArray(parcelas) ? parcelas : [];
  const grupos = new Map();

  for (const parcela of lista) {
    const clave = claveCoordenada(parcela?.latitud, parcela?.longitud);
    if (!clave || parcela?.id == null) continue;

    let grupo = grupos.get(clave);
    if (!grupo) {
      const [lat, lon] = clave.split(',').map(Number);
      grupo = { clave, lat, lon, parcelaIds: [] };
      grupos.set(clave, grupo);
    }
    grupo.parcelaIds.push(String(parcela.id));
  }

  if (grupos.size === 0) {
    // Sin coordenadas no se hace ninguna petición meteorológica.
    return { porParcela: {}, actualizadoEn: null, origen: 'cache', errores: [] };
  }

  const cache = cargarCache(ahora);
  const pendientes = [];

  for (const grupo of grupos.values()) {
    const fresca = !forzar && esFresca(cache[grupo.clave], ahora);
    if (!fresca) pendientes.push(grupo);
  }

  const errores = [];
  let huboRed = false;

  const trozos = trocear(pendientes, MAX_COORDENADAS_POR_PETICION);
  await limitarConcurrencia(trozos, MAX_PETICIONES_SIMULTANEAS, async (trozo) => {
    const url = construirUrlMeteo(trozo);
    try {
      if (typeof fetch !== 'function') {
        throw new TypeError('fetch no disponible');
      }
      const respuesta = await fetch(url);
      if (!respuesta.ok) throw new Error(mensajeHttp(respuesta.status));

      const json = await respuesta.json();
      const datos = Array.isArray(json) ? json : [json];
      const porLocationId = new Map();

      datos.forEach((dato, indice) => {
        const locationId = Number(dato?.location_id);
        const posicion = Number.isFinite(locationId) && locationId >= 0 && locationId < trozo.length
          ? locationId
          : indice;
        if (!porLocationId.has(posicion)) porLocationId.set(posicion, dato);
      });

      const sinDatos = [];
      trozo.forEach((grupo, indice) => {
        const dato = porLocationId.get(indice);
        if (!dato) {
          sinDatos.push(grupo);
          return;
        }
        const entrada = {
          actualizadoEn: ahora,
          datos: normalizarPrevisionBase(dato, grupo),
        };
        guardarEnCache(cache, grupo.clave, entrada);
        grupo.actualizada = entrada;
        huboRed = true;
      });

      if (sinDatos.length > 0) {
        errores.push({
          mensaje: 'Open-Meteo no devolvió datos para esta ubicación.',
          parcelaIds: sinDatos.flatMap((grupo) => grupo.parcelaIds),
        });
      }
    } catch (error) {
      errores.push({
        mensaje: mensajeDeError(error),
        parcelaIds: trozo.flatMap((grupo) => grupo.parcelaIds),
      });
    }
  });

  const porParcela = {};
  const marcas = [];
  let huboCache = false;

  for (const grupo of grupos.values()) {
    const entrada = grupo.actualizada ?? cache[grupo.clave];
    if (!entrada) continue;

    if (!grupo.actualizada) huboCache = true;
    marcas.push(Number(entrada.actualizadoEn));

    const prevision = conEvaluacion(entrada.datos);
    for (const parcelaId of grupo.parcelaIds) {
      porParcela[parcelaId] = prevision;
    }
  }

  return {
    porParcela,
    actualizadoEn: marcas.length > 0 ? Math.min(...marcas) : null,
    origen: huboRed && huboCache ? 'mixta' : huboRed ? 'red' : 'cache',
    errores,
  };
}
