import { supabase } from '../supabaseClient.js';

// Catálogo de referencia: la BD concede solo SELECT y la RLS lo hace legible
// para cualquier usuario autenticado. Sirve para poblar el selector del
// formulario y para mostrar los umbrales de cada cultivo en la vista previa.
export async function cargarCultivos() {
  const { data, error } = await supabase
    .from('cultivos')
    .select(
      'id, nombre, slug, humedad_critica_baja, humedad_min_optima, humedad_max_optima, humedad_critica_alta',
    )
    .order('nombre', { ascending: true });

  if (error) throw error;
  return data ?? [];
}
