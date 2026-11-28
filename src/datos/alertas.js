import { supabase } from '../supabaseClient.js';

// Umbrales orientativos del proyecto, ajustables por cultivo. Se mantienen como
// fallback de la UI; la fuente de verdad al guardar es el trigger de la BD.
// Compartidos con la gráfica para que reglas y visualización no se descuadren.
export const UMBRALES = Object.freeze({
  critico: 20,
  bajo: 30,
  alto: 70,
  encharcamiento: 80,
});
const UMBRAL_LLUVIA = 60;

/** Umbrales efectivos de una parcela leída de `parcelas_con_umbrales`. */
export function umbralesDeParcela(parcela) {
  if (!parcela) return { ...UMBRALES };
  const numeroO = (valor, porDefecto) => (valor == null ? porDefecto : Number(valor));
  return {
    critico: numeroO(parcela.humedad_critica_baja_efectiva, UMBRALES.critico),
    bajo: numeroO(parcela.humedad_min_optima_efectiva, UMBRALES.bajo),
    alto: numeroO(parcela.humedad_max_optima_efectiva, UMBRALES.alto),
    encharcamiento: numeroO(parcela.humedad_critica_alta_efectiva, UMBRALES.encharcamiento),
  };
}

const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const num = (valor) => formatoNumero.format(valor);

const SIN_LECTURA = Object.freeze({
  estado: 'verde',
  nivel: null,
  tipo: null,
  mensaje: 'Sin lectura de humedad',
  causa: null,
});

/**
 * Semáforo explicable. Función pura: no lee BD ni toca el DOM.
 * @param {number|string|null} humedad humedad del suelo en porcentaje
 * @param {{ probabilidadLluvia24h?: number|null }|null} prevision previsión de la Fase 6
 * @param {{ critico: number, bajo: number, alto: number, encharcamiento: number }} umbrales
 *        umbrales efectivos de la parcela (vista `parcelas_con_umbrales`)
 * @returns {{ estado: 'verde'|'amarillo'|'rojo', nivel: 'amarillo'|'rojo'|null,
 *             tipo: 'riego'|'drenaje'|null, mensaje: string, causa: string|null }}
 */
export function evaluarParcela(humedad, prevision = null, umbrales = UMBRALES) {
  if (humedad == null || humedad === '') return { ...SIN_LECTURA };

  const valor = Number(humedad);
  if (!Number.isFinite(valor)) return { ...SIN_LECTURA };

  const u = { ...UMBRALES, ...(umbrales ?? {}) };
  const lluvia = Number(prevision?.probabilidadLluvia24h);
  const vaALlover = prevision != null && Number.isFinite(lluvia) && lluvia >= UMBRAL_LLUVIA;

  if (valor < u.critico) {
    return {
      estado: 'rojo',
      nivel: 'rojo',
      tipo: 'riego',
      mensaje: 'Humedad crítica: riega hoy',
      causa: `Humedad ${num(valor)} % < umbral ${num(u.critico)} % (crítico)`,
    };
  }

  if (valor < u.bajo) {
    const causa = `Humedad ${num(valor)} % entre ${num(u.critico)} % y ${num(u.bajo)} % (baja)`;
    return {
      estado: 'amarillo',
      nivel: 'amarillo',
      tipo: 'riego',
      mensaje: vaALlover ? 'Espera a la lluvia prevista' : 'Humedad baja: planifica el riego',
      causa: vaALlover
        ? `${causa}; lluvia prevista ${num(lluvia)} % ≥ ${num(UMBRAL_LLUVIA)} % en 24 h`
        : causa,
    };
  }

  if (valor <= u.alto) {
    return {
      estado: 'verde',
      nivel: null,
      tipo: null,
      mensaje: 'Sin incidencias',
      causa: null,
    };
  }

  if (valor <= u.encharcamiento) {
    return {
      estado: 'amarillo',
      nivel: 'amarillo',
      tipo: 'drenaje',
      mensaje: 'Exceso de agua: evita regar',
      causa: `Humedad ${num(valor)} % > umbral ${num(u.alto)} % (alta)`,
    };
  }

  return {
    estado: 'rojo',
    nivel: 'rojo',
    tipo: 'drenaje',
    mensaje: 'Encharcamiento: revisa el drenaje',
    causa: `Humedad ${num(valor)} % > umbral ${num(u.encharcamiento)} % (encharcamiento)`,
  };
}

// ---------------------------------------------------------------------------
// Persistencia. Las alertas las crea/resuelve el trigger `on_lectura_inserted`
// al insertar en `lecturas`; aquí solo se consultan y se cierran manualmente.
// RLS filtra por auth.uid(); user_id se rellena con el default de la tabla.
// ---------------------------------------------------------------------------

export async function cargarAlertasActivas() {
  const { data, error } = await supabase
    .from('alertas')
    .select('id, parcela_id, nivel, tipo, mensaje, causa, estado, lectura_id, resuelta_en, created_at, parcelas ( nombre, cultivo )')
    .eq('estado', 'activa')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

async function cambiarEstadoAlerta(id, estado, extra = {}) {
  const { error } = await supabase
    .from('alertas')
    .update({ estado, ...extra })
    .eq('id', id)
    .eq('estado', 'activa');
  if (error) throw error;
}

export function resolverAlerta(id) {
  return cambiarEstadoAlerta(id, 'resuelta', { resuelta_en: new Date().toISOString() });
}

export function descartarAlerta(id) {
  return cambiarEstadoAlerta(id, 'descartada');
}
