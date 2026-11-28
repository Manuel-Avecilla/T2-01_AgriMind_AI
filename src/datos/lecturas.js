import { supabase } from '../supabaseClient.js';

// Consultas y mutaciones de lecturas. Sin DOM: la interfaz decide qué mostrar.
// RLS filtra por auth.uid(); user_id lo rellena el default de la tabla.
// El trigger `on_lectura_inserted` actualiza la parcela y sincroniza alertas
// de forma atómica: desde el cliente solo se inserta la medición.

export async function cargarHistorial(parcelaId) {
  const { data, error } = await supabase
    .from('lecturas')
    .select('id, humedad_suelo, ph, profundidad_cm, temperatura_suelo, origen, medido_en')
    .eq('parcela_id', parcelaId)
    .order('medido_en', { ascending: true })
    .limit(100);

  if (error) throw error;
  return data ?? [];
}

/**
 * Inserta una lectura. La caché de la parcela y las alertas las resuelve la BD.
 * @returns {{ id: string }} la lectura creada
 */
export async function guardarLectura(
  parcela,
  { humedad, ph, medidoEn, profundidadCm, temperaturaSuelo, origen = 'manual' },
) {
  const cuerpo = {
    parcela_id: parcela.id,
    humedad_suelo: humedad,
    ph: ph ?? null,
    medido_en: medidoEn,
    origen,
  };

  if (profundidadCm != null) cuerpo.profundidad_cm = profundidadCm;
  if (temperaturaSuelo != null) cuerpo.temperatura_suelo = temperaturaSuelo;

  const { data, error } = await supabase
    .from('lecturas')
    .insert(cuerpo)
    .select('id')
    .single();
  if (error) throw error;

  return data;
}
