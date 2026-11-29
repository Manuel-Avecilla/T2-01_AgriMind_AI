import { supabase } from '../supabaseClient.js';

// Las reglas del semáforo son puras y viven en `utilidades/alertas.js`.
// Se reexportan aquí para los consumidores que ya importaban de esta capa.
export { UMBRALES, umbralesDeParcela, evaluarParcela } from '../utilidades/alertas.js';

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
