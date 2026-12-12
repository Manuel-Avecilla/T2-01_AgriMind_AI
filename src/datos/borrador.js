// Borrador del formulario de parcela en sessionStorage.
// Permite preservar lo escrito por el usuario en el viaje panel → mapa → panel
// mientras dibuja la ubicación de la parcela. Capa de datos, sin DOM: solo
// `sessionStorage`, con tolerancia a que el navegador lo bloquee (modo privado
// estricto): todas las funciones degradan a no-op/null sin lanzar.
// Precedente de estilo: src/datos/meteo.js (caché localStorage con TTL).

export const CLAVE_BORRADOR = 'agrimind:borrador-parcela:v1';
export const TTL_BORRADOR_MS = 60 * 60 * 1000; // 60 minutos

function leerEntrada() {
  try {
    const almacen = globalThis.sessionStorage;
    if (!almacen) return null;
    const bruto = almacen.getItem(CLAVE_BORRADOR);
    if (!bruto) return null;
    const entrada = JSON.parse(bruto);
    return entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : null;
  } catch {
    // sessionStorage bloqueado o JSON corrupto: como si no hubiera borrador.
    return null;
  }
}

/** True si la entrada existe y su ts está dentro del TTL. */
function vigente(entrada) {
  if (!entrada) return false;
  const ts = Number(entrada.ts);
  return Number.isFinite(ts) && Date.now() - ts <= TTL_BORRADOR_MS;
}

/**
 * Guarda el borrador del formulario, sobrescribiendo cualquier borrador previo.
 * @param {{ proposito: 'crear' | 'editar', parcelaId: string | null, campos: object, geometria?: object | null }} datos
 *   `campos` es el objeto de estado del formulario tal cual (con latitud/longitud
 *   como strings). No lanza.
 */
export function guardarBorrador({ proposito, parcelaId, campos, geometria = null }) {
  try {
    const almacen = globalThis.sessionStorage;
    if (!almacen) return;
    almacen.setItem(CLAVE_BORRADOR, JSON.stringify({
      proposito,
      parcelaId: parcelaId ?? null,
      campos: campos && typeof campos === 'object' ? campos : {},
      geometria: geometria ?? null,
      ts: Date.now(),
    }));
  } catch {
    // Almacenamiento bloqueado o lleno: se pierde la preservación del
    // formulario; el resto del flujo (dibujo y navegación) sigue operativo.
  }
}

/**
 * Devuelve la entrada vigente (sin consumirla) o null si no existe/caducó.
 * Si está caducada, la purga. No lanza.
 * @returns {{ proposito: string, parcelaId: string | null, campos: object, geometria: object | null, ts: number } | null}
 */
export function leerBorradorVigente() {
  try {
    const almacen = globalThis.sessionStorage;
    if (!almacen) return null;
    const entrada = leerEntrada();
    if (!entrada) return null;
    if (!vigente(entrada)) {
      limpiarBorrador();
      return null;
    }
    return {
      proposito: entrada.proposito,
      parcelaId: entrada.parcelaId ?? null,
      campos: entrada.campos && typeof entrada.campos === 'object' ? entrada.campos : {},
      geometria: entrada.geometria ?? null,
      ts: entrada.ts,
    };
  } catch {
    return null;
  }
}

/**
 * Devuelve { campos, geometria } del borrador y BORRA la entrada solo si hay un borrador
 * vigente que coincide con { proposito, parcelaId }. Si está caducado lo purga y
 * devuelve null; si no coincide, no lo consume. No lanza.
 * @returns {{ campos: object, geometria: object | null } | null}
 */
export function consumirBorrador({ proposito, parcelaId }) {
  try {
    const almacen = globalThis.sessionStorage;
    if (!almacen) return null;
    const entrada = leerEntrada();
    if (!entrada) return null;
    if (!vigente(entrada)) {
      limpiarBorrador(); // Caducado: se purga para que no quede estado colgado.
      return null;
    }
    if (entrada.proposito !== proposito) return null;
    if ((entrada.parcelaId ?? null) !== (parcelaId ?? null)) return null;
    limpiarBorrador();
    const campos = entrada.campos && typeof entrada.campos === 'object' ? entrada.campos : {};
    const geometria = entrada.geometria ?? null;
    return { campos, geometria };
  } catch {
    return null;
  }
}

/**
 * Si hay un borrador vigente, actualiza geometria, latitud y longitud. Lo usa el
 * mapa al pulsar «Usar ubicación y volver». Si no hay borrador, no hace nada.
 * No lanza.
 */
export function guardarGeometriaCaptura({ geometria, latitud, longitud }) {
  try {
    const almacen = globalThis.sessionStorage;
    if (!almacen) return;
    const entrada = leerEntrada();
    if (!entrada || !vigente(entrada)) return;
    const campos = { ...(entrada.campos ?? {}) };
    campos.latitud = latitud == null ? '' : String(latitud);
    campos.longitud = longitud == null ? '' : String(longitud);
    almacen.setItem(CLAVE_BORRADOR, JSON.stringify({ ...entrada, campos, geometria: geometria ?? null }));
  } catch {
    // Almacenamiento bloqueado: la geometría/ubicación no se preservará; el flujo sigue.
  }
}

/** Elimina la entrada del borrador. Lo usa el panel al cambiar de sesión. No lanza. */
export function limpiarBorrador() {
  try {
    globalThis.sessionStorage?.removeItem(CLAVE_BORRADOR);
  } catch {
    // Almacenamiento bloqueado: no hay nada que limpiar.
  }
}