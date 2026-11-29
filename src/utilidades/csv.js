// Utilidad pura para nombrar los archivos CSV exportados. Sin DOM ni Supabase.

export function nombreArchivo(nombre) {
  return nombre.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'parcela';
}
