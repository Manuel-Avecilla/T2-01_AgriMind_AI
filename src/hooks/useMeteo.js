import { useCallback, useEffect, useRef, useState } from 'react';
import { cargarMeteoParcelas } from '../datos/meteo.js';

/** Devuelve `lat|lon` si la parcela tiene una coordenada válida; si no, `null`. */
function coordenadaDe(parcela) {
  if (parcela?.id == null || parcela.latitud == null || parcela.longitud == null) return null;
  const lat = Number(parcela.latitud);
  const lon = Number(parcela.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return `${lat}|${lon}`;
}

/**
 * Firma estable de las parcelas con coordenadas (`id|lat|lon`, ordenada).
 * No depende de la identidad del array: renombrar una parcela o registrar una
 * lectura no la cambia; editar sus coordenadas sí. Las parcelas sin ubicación
 * no forman parte de la firma porque no generan peticiones.
 */
function firmarParcelas(parcelas) {
  const lista = Array.isArray(parcelas) ? parcelas : [];
  return lista
    .map((parcela) => {
      const coordenada = coordenadaDe(parcela);
      return coordenada ? `${parcela.id}|${coordenada}` : null;
    })
    .filter(Boolean)
    .sort()
    .join(';');
}

function pluralizar(total, singular, plural) {
  return `${total} ${total === 1 ? singular : plural}`;
}

/** Convierte los errores de la capa de datos en un mensaje legible para la UI. */
function mensajeDeErrores(errores) {
  if (!Array.isArray(errores) || errores.length === 0) return '';
  const parcelas = new Set(
    errores.flatMap((error) => (Array.isArray(error?.parcelaIds) ? error.parcelaIds : [])),
  );
  const mensajes = [...new Set(errores.map((error) => error?.mensaje).filter(Boolean))];
  const cabecera = parcelas.size === 0
    ? 'No se pudo actualizar la previsión.'
    : `No se pudo actualizar la previsión de ${pluralizar(parcelas.size, 'parcela', 'parcelas')}.`;
  return [cabecera, ...mensajes].join(' ');
}

/**
 * Estado de la previsión meteorológica del panel.
 * Carga solo si el panel está visible y hay parcelas con coordenadas, descarta
 * respuestas obsoletas con `generacionRef` y conserva las previsiones previas si
 * una recarga falla.
 * @param {{ parcelas: Array<object>, visible: boolean }} opciones
 * @returns {{ porParcela: Record<string, object>, cargando: boolean, error: string,
 *             actualizadoEn: number|null, origen: 'red'|'cache'|'mixta'|null,
 *             recargar: (opciones?: { forzar?: boolean }) => Promise<void> }}
 */
export function useMeteo({ parcelas, visible }) {
  const [porParcela, setPorParcela] = useState({});
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [actualizadoEn, setActualizadoEn] = useState(null);
  const [origen, setOrigen] = useState(null);
  const generacionRef = useRef(0);
  const firmaRef = useRef('');

  const cargar = useCallback(async (forzar) => {
    const lista = Array.isArray(parcelas) ? parcelas : [];
    const conCoordenadas = lista.filter((parcela) => coordenadaDe(parcela));
    if (conCoordenadas.length === 0) {
      setCargando(false);
      setError('');
      return;
    }

    const generacion = generacionRef.current + 1;
    generacionRef.current = generacion;
    setCargando(true);

    try {
      const resultado = await cargarMeteoParcelas(conCoordenadas, { forzar });
      if (generacion !== generacionRef.current) return;

      setPorParcela((previo) => {
        const idsVigentes = new Set(lista.map((parcela) => String(parcela.id)));
        const siguiente = {};
        // Conserva la previsión anterior de las parcelas que no han llegado en
        // esta respuesta (por ejemplo, si Open-Meteo falla en una petición).
        for (const [id, prevision] of Object.entries(previo)) {
          if (idsVigentes.has(id) && !(id in resultado.porParcela)) siguiente[id] = prevision;
        }
        for (const [id, prevision] of Object.entries(resultado.porParcela)) {
          if (idsVigentes.has(id)) siguiente[id] = prevision;
        }
        return siguiente;
      });

      if (resultado.actualizadoEn != null) setActualizadoEn(resultado.actualizadoEn);
      setOrigen(resultado.origen ?? null);
      setError(mensajeDeErrores(resultado.errores));
    } catch (fallo) {
      if (generacion !== generacionRef.current) return;
      setError(fallo?.message || 'No se pudo conectar con Open-Meteo.');
    } finally {
      if (generacion === generacionRef.current) setCargando(false);
    }
  }, [parcelas]);

  const recargar = useCallback((opciones = {}) => {
    const { forzar = true } = opciones ?? {};
    return cargar(forzar);
  }, [cargar]);

  useEffect(() => {
    const firma = firmarParcelas(parcelas);

    // Sin parcelas con coordenadas (por ejemplo, al cerrar sesión) se limpia el
    // estado para no mostrar previsiones de otra cuenta.
    if (!firma) {
      generacionRef.current += 1;
      firmaRef.current = '';
      setPorParcela({});
      setCargando(false);
      setError('');
      setActualizadoEn(null);
      setOrigen(null);
      return;
    }

    if (!visible) return;
    if (firma === firmaRef.current) return;

    firmaRef.current = firma;
    void cargar(false);
  }, [parcelas, visible, cargar]);

  return { porParcela, cargando, error, actualizadoEn, origen, recargar };
}
