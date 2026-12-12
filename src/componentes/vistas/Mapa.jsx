import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  COLOR_POR_DEFECTO,
  OPACIDAD_RELLENO,
  boundsDeGeoJSON,
  centroideDePolygon,
  colorSeguro,
  esGeometriaValida,
  mismoGeoJSON,
} from '../../utilidades/geometria.js';
import { guardarGeometriaCaptura } from '../../datos/borrador.js';
import { borrarParcela } from '../../datos/parcelas.js';
import { DialogoParcela } from '../parcelas/DialogoParcela.jsx';
import { FichaParcelaMapa } from '../parcelas/FichaParcelaMapa.jsx';
import { ListaParcelasMapa } from '../parcelas/ListaParcelasMapa.jsx';

const CENTRO_PENINSULA = [40.1, -3.7];
const ZOOM_INICIAL = 6;
const URL_SATELITE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg';
const URL_NORMAL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUCION_SATELITE =
  'Imagen: <a href="https://www.eox.at/" target="_blank" rel="noopener noreferrer">EOX</a> · Sentinel-2 cloudless 2024';
const ATRIBUCION_NORMAL =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

// El bundle de Geoman es UMD y espera el global `L`. Se expone solo mientras
// se carga el módulo; es necesario para que los eventos de dibujo funcionen.
let cargandoGeoman = null;
function asegurarGeoman() {
  if (!cargandoGeoman) {
    if (!window.L) window.L = L;
    cargandoGeoman = import('@geoman-io/leaflet-geoman-free').catch((error) => {
      cargandoGeoman = null;
      throw error;
    });
  }
  return cargandoGeoman;
}

export function Mapa({ visible, sesion, parcelas, cargando, errorParcelas, recargar, dibujarSolicitado = false }) {
  const contenedorRef = useRef(null);
  const mapaRef = useRef(null);
  const capasRef = useRef(new Map());
  const basesRef = useRef({ satelite: null, normal: null });
  const apiRef = useRef({});
  const datosRef = useRef({ parcelas, geometria: null, modo: null });

  const [mapaListo, setMapaListo] = useState(false);
  const [vista, setVista] = useState('satellite');
  const [seleccionadaId, setSeleccionadaId] = useState(null);
  const [modo, setModo] = useState(null); // null | 'crear' | 'editar' | 'captura'
  const [geometria, setGeometria] = useState(null);
  const [color, setColor] = useState(COLOR_POR_DEFECTO);
  const [tipoDibujo, setTipoDibujo] = useState(null); // null | 'poligono' | 'rectangulo'
  const [editandoActivo, setEditandoActivo] = useState(false);
  const [aviso, setAviso] = useState({ texto: '', esError: false });

  const parcelaSeleccionada = parcelas.find((parcela) => parcela.id === seleccionadaId) ?? null;

  datosRef.current = { parcelas, geometria, modo };

  function avisar(texto, esError = false) {
    setAviso({ texto, esError });
  }

  function desactivarHerramientas() {
    const mapa = mapaRef.current;
    if (mapa?.pm) {
      mapa.pm.disableDraw();
      capasRef.current.forEach((capa) => capa.eachLayer((layer) => layer.pm?.disable()));
    }
  }

  function cerrarModo() {
    desactivarHerramientas();
    setModo(null);
    setGeometria(null);
    setColor(COLOR_POR_DEFECTO);
    setTipoDibujo(null);
    setEditandoActivo(false);
  }

  function centrarEn(id) {
    const mapa = mapaRef.current;
    if (!mapa || !id) return;
    const actuales = apiRef.current;
    const parcela = datosRef.current.parcelas.find((item) => item.id === id);
    const forma = actuales.modo === 'editar' && actuales.seleccionadaId === id && esGeometriaValida(actuales.geometria)
      ? actuales.geometria
      : parcela?.geometria;
    const limites = boundsDeGeoJSON(forma);
    if (limites) mapa.fitBounds(limites, { padding: [48, 48], maxZoom: 17 });
  }

  function seleccionar(id) {
    if (apiRef.current.modo) cerrarModo();
    setAviso({ texto: '', esError: false });
    setSeleccionadaId(id);
    // Se centra aquí y no solo en un effect: volver a pulsar la misma parcela
    // también debe reposicionar la cámara tras un desplazamiento manual.
    centrarEn(id);
  }

  function alCambiarGeometria(nuevaGeometria) {
    setGeometria(nuevaGeometria);
    setTipoDibujo(null);
  }

  function empezarCreacion() {
    desactivarHerramientas();
    setAviso({ texto: '', esError: false });
    setSeleccionadaId(null);
    setModo('crear');
    setGeometria(null);
    setColor(COLOR_POR_DEFECTO);
    setTipoDibujo('poligono');
    setEditandoActivo(false);
  }

  // Modo captura: activado solo por `#/mapa?dibujar=1` cuando el panel pide la
  // ubicación del dibujo. No es un flujo propio del mapa: al volver no se escribe
  // nada, solo se fija la ubicación en el borrador del formulario.
  function empezarCaptura() {
    desactivarHerramientas();
    setAviso({ texto: '', esError: false });
    setSeleccionadaId(null);
    setModo('captura');
    setGeometria(null);
    setColor(COLOR_POR_DEFECTO);
    setTipoDibujo('poligono');
    setEditandoActivo(false);
  }

  // «Usar ubicación y volver»: escribe el centro del dibujo como ubicación del
  // borrador y vuelve al panel, donde el formulario lo consumirá.
  function usarUbicacionYVolver() {
    if (!esGeometriaValida(geometria)) return;
    const centro = centroideDePolygon(geometria);
    guardarGeometriaCaptura({
      geometria,
      latitud: centro?.latitud ?? null,
      longitud: centro?.longitud ?? null,
    });
    window.location.hash = '#/panel';
  }

  function volverAlPanel() {
    window.location.hash = '#/panel';
  }

  function empezarEdicion(parcela) {
    if (!esGeometriaValida(parcela.geometria)) {
      avisar('Esta parcela todavía no tiene un dibujo que se pueda editar.', true);
      return;
    }
    desactivarHerramientas();
    setAviso({ texto: '', esError: false });
    setSeleccionadaId(parcela.id);
    setModo('editar');
    setGeometria(parcela.geometria);
    setColor(colorSeguro(parcela.color));
    setTipoDibujo(null);
    setEditandoActivo(true);
  }

  function dibujar(tipo) {
    setEditandoActivo(false);
    setTipoDibujo(tipo);
  }

  function ajustarForma() {
    setTipoDibujo(null);
    setEditandoActivo(true);
  }

  async function borrar(parcela) {
    if (!window.confirm(`¿Borrar la parcela «${parcela.nombre}»? Esta acción no se puede deshacer.`)) return;
    try {
      await borrarParcela(parcela.id);
      if (seleccionadaId === parcela.id) setSeleccionadaId(null);
      if (modo === 'editar' && apiRef.current.geometria && seleccionadaId === parcela.id) cerrarModo();
      avisar(`Parcela «${parcela.nombre}» borrada.`);
      await recargar();
    } catch (error) {
      avisar(error.message, true);
    }
  }

  apiRef.current = { modo, geometria, seleccionadaId, onSeleccionar: seleccionar, onGeometria: alCambiarGeometria };

  // Inicialización única de Leaflet y de los eventos de Geoman.
  useEffect(() => {
    let vivo = true;
    let mapa = null;
    const eventos = [];

    asegurarGeoman()
      .then(() => {
        if (!vivo || !contenedorRef.current || mapaRef.current) return;

        mapa = L.map(contenedorRef.current, {
          center: CENTRO_PENINSULA,
          zoom: ZOOM_INICIAL,
          zoomControl: false,
        });
        mapaRef.current = mapa;
        L.control.zoom({ position: 'bottomright' }).addTo(mapa);

        const satelite = L.tileLayer(URL_SATELITE, {
          maxZoom: 18,
          attribution: ATRIBUCION_SATELITE,
          crossOrigin: true,
        });
        const normal = L.tileLayer(URL_NORMAL, {
          maxZoom: 19,
          attribution: ATRIBUCION_NORMAL,
        });
        basesRef.current = { satelite, normal };
        satelite.addTo(mapa);

        mapa.pm.setGlobalOptions({ snappable: true, snapDistance: 18, allowSelfIntersection: false });

        const alCrear = (evento) => {
          const nuevaGeometria = evento.layer?.toGeoJSON?.()?.geometry;
          if (!esGeometriaValida(nuevaGeometria)) return;
          mapa.removeLayer(evento.layer);
          apiRef.current.onGeometria(nuevaGeometria);
        };

        mapa.on('pm:create', alCrear);
        eventos.push(['pm:create', alCrear]);

        setMapaListo(true);
      })
      .catch((error) => {
        if (vivo) avisar(`No se pudo cargar el mapa: ${error.message}`, true);
      });

    return () => {
      vivo = false;
      if (mapa) {
        eventos.forEach(([nombre, manejador]) => mapa.off(nombre, manejador));
        mapa.remove();
      }
      mapaRef.current = null;
      capasRef.current.clear();
      basesRef.current = { satelite: null, normal: null };
      setMapaListo(false);
    };
  }, []);

  // Dibujo de las parcelas y de la forma temporal. En creación y captura se
  // pinta el polígono/rectángulo recién trazado; en edición se usa la geometría
  // temporal para que el usuario vea el resultado de mover o redibujar los vértices.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapaListo || !mapa) return;

    capasRef.current.forEach((capa) => mapa.removeLayer(capa));
    capasRef.current.clear();

    const estilo = (parcelaColor, seleccionada) => ({
      color: '#0f2a47',
      weight: seleccionada ? 4 : 2,
      fillColor: colorSeguro(parcelaColor),
      fillOpacity: OPACIDAD_RELLENO,
    });

    parcelas.forEach((parcela) => {
      if (!esGeometriaValida(parcela.geometria)) return;
      const esEdicion = modo === 'editar' && seleccionadaId === parcela.id && esGeometriaValida(geometria);
      const forma = esEdicion ? geometria : parcela.geometria;
      const colorForma = esEdicion ? color : parcela.color;
      const capa = L.geoJSON(forma, {
        style: () => estilo(colorForma, seleccionadaId === parcela.id),
        onEachFeature: (_, layer) => {
          layer.parcelaId = parcela.id;
          layer.on('click', () => apiRef.current.onSeleccionar(parcela.id));
          layer.bindTooltip(parcela.nombre, {
            permanent: true,
            direction: 'center',
            className: 'etiqueta-parcela',
          });
          const alEditarCapa = () => {
            if (apiRef.current.modo !== 'editar') return;
            if (layer.parcelaId !== apiRef.current.seleccionadaId) return;
            const geo = layer.toGeoJSON?.()?.geometry;
            if (!esGeometriaValida(geo)) return;
            // Geoman emite varios eventos por un mismo cambio (markerdragend + edit,
            // y update al deshabilitar/retirar); sin este guard se redibuja de más.
            if (mismoGeoJSON(geo, apiRef.current.geometria)) return;
            apiRef.current.onGeometria(geo);
          };
          layer.on('pm:edit', alEditarCapa);
          layer.on('pm:update', alEditarCapa);
          layer.on('pm:dragend', alEditarCapa);
          layer.on('pm:markerdragend', alEditarCapa);
        },
      });
      capa.addTo(mapa);
      capasRef.current.set(parcela.id, capa);
    });

    if (modo !== 'editar' && esGeometriaValida(geometria)) {
      const temporal = L.geoJSON(geometria, {
        style: () => ({
          ...estilo(color, false),
          weight: 3,
          dashArray: '6 4',
        }),
      });
      temporal.addTo(mapa);
      capasRef.current.set('__temporal__', temporal);
    }
  }, [mapaListo, parcelas, modo, seleccionadaId, geometria, color]);

  // Cambio de capa base.
  useEffect(() => {
    const mapa = mapaRef.current;
    const { satelite, normal } = basesRef.current;
    if (!mapaListo || !mapa || !satelite || !normal) return;
    if (vista === 'satellite') {
      mapa.removeLayer(normal);
      satelite.addTo(mapa);
    } else {
      mapa.removeLayer(satelite);
      normal.addTo(mapa);
    }
  }, [mapaListo, vista]);

  // Herramientas de dibujo: solo activas mientras hay un modo abierto.
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapaListo || !mapa?.pm) return;
    if (tipoDibujo) {
      mapa.pm.enableDraw(tipoDibujo === 'rectangulo' ? 'Rectangle' : 'Polygon');
    } else {
      mapa.pm.disableDraw();
    }
    return () => mapa.pm?.disableDraw();
  }, [mapaListo, modo, tipoDibujo]);

  // Edición de la forma: solo la parcela seleccionada tiene tiradores.
  useEffect(() => {
    if (!mapaListo) return;
    capasRef.current.forEach((capa) => capa.eachLayer((layer) => layer.pm?.disable()));
    if (modo === 'editar' && editandoActivo && !tipoDibujo && seleccionadaId) {
      capasRef.current.get(seleccionadaId)?.eachLayer((layer) => layer.pm?.enable());
    }
  }, [mapaListo, modo, editandoActivo, tipoDibujo, seleccionadaId, geometria, parcelas]);

  // Cambio de cuenta: nada de la cuenta anterior debe quedar abierto.
  useEffect(() => {
    cerrarModo();
    setSeleccionadaId(null);
    setAviso({ texto: '', esError: false });
  }, [sesion?.user?.id]);

  // Modo captura: el panel pidió la ubicación del dibujo (`#/mapa?dibujar=1`).
  // Declarado después del effect de sesión: en el montaje este effect corre en
  // segundo lugar y reactiva la captura tras el cierre inicial de sesión.
  useEffect(() => {
    if (dibujarSolicitado) empezarCaptura();
  }, [dibujarSolicitado]);

  return (
    <section id="mapa" aria-labelledby="mapa-titulo" className="flex-1" hidden={!visible}>
      <div className="mapa-cabecera contenedor-ancho">
        <div>
          <h1 id="mapa-titulo" tabIndex={-1} className="m-0 text-2xl font-bold tracking-tight text-marino sm:text-3xl">Mapa de parcelas</h1>
          <p className="mb-0 mt-1 text-sm text-tinta-suave sm:text-base">Sitúa tus parcelas sobre el terreno y edítalas dibujando directamente.</p>
        </div>
        <div className="mapa-barra">
          <button
            type="button"
            className="btn primario pequeno"
            onClick={empezarCreacion}
            disabled={!mapaListo || modo === 'captura'}
          >
            Crear parcela
          </button>
          <div role="group" aria-label="Vista del mapa" className="mapa-selector">
            <button
              type="button"
              aria-pressed={vista === 'satellite'}
              className={vista === 'satellite' ? 'activo' : ''}
              onClick={() => setVista('satellite')}
            >
              Satélite
            </button>
            <button
              type="button"
              aria-pressed={vista === 'normal'}
              className={vista === 'normal' ? 'activo' : ''}
              onClick={() => setVista('normal')}
            >
              Mapa
            </button>
          </div>
        </div>
      </div>

      <div className="mapa-contenedor">
        <div ref={contenedorRef} className="mapa-lienzo" role="application" aria-label="Mapa interactivo de parcelas"></div>

        {modo && (
          <div className="mapa-dibujo panel" role="group" aria-label="Herramientas de dibujo">
            <p className="m-0 text-sm font-semibold text-marino">
              {modo === 'crear'
                ? 'Dibuja el perímetro de la nueva parcela.'
                : modo === 'captura'
                  ? 'Dibuja el perímetro de la parcela para obtener su ubicación.'
                  : 'Ajusta la forma o vuelve a dibujarla.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn secundario pequeno" onClick={() => dibujar('poligono')} aria-pressed={tipoDibujo === 'poligono'}>
                Polígono
              </button>
              <button type="button" className="btn secundario pequeno" onClick={() => dibujar('rectangulo')} aria-pressed={tipoDibujo === 'rectangulo'}>
                Rectángulo
              </button>
              {modo === 'editar' && (
                <button type="button" className="btn secundario pequeno" onClick={ajustarForma} aria-pressed={editandoActivo && !tipoDibujo}>
                  Ajustar forma
                </button>
              )}
              {modo === 'captura' && (
                <button
                  type="button"
                  className="btn primario pequeno"
                  onClick={usarUbicacionYVolver}
                  disabled={!esGeometriaValida(geometria)}
                >
                  Usar ubicación y volver
                </button>
              )}
              <button
                type="button"
                className="btn secundario pequeno"
                onClick={modo === 'captura' ? volverAlPanel : cerrarModo}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {!modo && (
          <ListaParcelasMapa
            parcelas={parcelas}
            seleccionadaId={seleccionadaId}
            onSeleccionar={seleccionar}
          />
        )}

        {!modo && parcelaSeleccionada && (
          <FichaParcelaMapa
            parcela={parcelaSeleccionada}
            onCerrar={() => setSeleccionadaId(null)}
            onEditar={() => empezarEdicion(parcelaSeleccionada)}
            onBorrar={() => borrar(parcelaSeleccionada)}
          />
        )}

        {modo && modo !== 'captura' && (
          <DialogoParcela
            modoMapa
            parcela={modo === 'editar' ? parcelaSeleccionada : null}
            geometria={geometria}
            color={color}
            aviso={aviso}
            onAvisar={avisar}
            errorCarga={errorParcelas}
            recargar={recargar}
            onCerrar={cerrarModo}
            onRedibujar={() => dibujar('poligono')}
          />
        )}

        {!modo && aviso.texto && (
          <p className={`mapa-aviso${aviso.esError ? ' error' : ''}`} role="status">{aviso.texto}</p>
        )}

        {!mapaListo && (
          <p className="mapa-estado" role="status">Preparando el mapa…</p>
        )}
        {mapaListo && cargando && (
          <p className="mapa-estado" role="status">Actualizando parcelas…</p>
        )}
      </div>
    </section>
  );
}
