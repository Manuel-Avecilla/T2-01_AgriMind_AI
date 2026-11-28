import { supabase } from '../supabaseClient.js';
import { generarLecturasEjemplo, parcelasEjemplo } from './datosEjemplo.js';

// Consultas y mutaciones de parcelas. Sin DOM: la interfaz decide qué mostrar.
// RLS filtra por auth.uid(); user_id lo rellena el default de la tabla.
// Las lecturas usan la vista `parcelas_con_umbrales` para que la UI pinte las
// bandas con los umbrales efectivos de cada parcela.

export async function cargarParcelas() {
  const { data, error } = await supabase
    .from('parcelas_con_umbrales')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function crearParcela(cuerpo) {
  const { error } = await supabase.from('parcelas').insert([cuerpo]);
  if (error) throw error;
}

export async function actualizarParcela(id, cuerpo) {
  const { error } = await supabase
    .from('parcelas')
    .update(cuerpo)
    .eq('id', id);
  if (error) throw error;
}

export async function borrarParcela(id) {
  const { error } = await supabase.from('parcelas').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Carga las parcelas de ejemplo con lecturas diarias. El trigger de la BD deja
 * cada parcela en el estado de su última lectura y crea las alertas coherentes.
 * user_id lo rellena el default de la tabla; RLS filtra por auth.uid().
 */
export async function insertarEjemplos() {
  const { data, error: errorParcelas } = await supabase
    .from('parcelas')
    .insert(parcelasEjemplo)
    // El generador necesita nombre y humedad para reconstruir la serie:
    // con solo `id` todas las lecturas caían en el fallback y el valor final
    // era NaN, por lo que el insert fallaba y se borraban las parcelas.
    .select('id, nombre, humedad_suelo');
  if (errorParcelas) throw errorParcelas;

  const creadas = data ?? [];
  try {
    const lecturas = generarLecturasEjemplo(creadas);
    const { error: errorLecturas } = await supabase.from('lecturas').insert(lecturas);
    if (errorLecturas) throw errorLecturas;
  } catch (error) {
    // Evita un estado a medias: el cascade borra lecturas y alertas creadas.
    await Promise.allSettled(creadas.map((parcela) => borrarParcela(parcela.id)));
    throw error;
  }
}
