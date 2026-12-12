import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { exportarParcelas } from '../../datos/csv.js';
import { describirCodigoTiempo } from '../../utilidades/meteo.js';
import { IconoClima } from './IconoClima.jsx';

const ETIQUETAS = { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo' };
const DURACION_CIERRE = 150; // Coincide con la transición de .menu-acciones en styles.css.
const formatoMeteo = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });

/** Resumen compacto de la celda Meteo a partir de `PrevisionParcela`. */
function resumirCeldaMeteo(prevision) {
  const descripcion = describirCodigoTiempo(prevision?.actual?.codigoTiempo);
  const temperatura = prevision?.actual?.temperatura;
  const probabilidad = prevision?.evaluacion?.probabilidadLluvia24h;
  const avisos = Array.isArray(prevision?.evaluacion?.avisos) ? prevision.evaluacion.avisos.length : 0;
  return { descripcion, temperatura, probabilidad, avisos };
}

export function ListaParcelas({
  parcelas,
  editandoId,
  onCrear,
  onEditar,
  onBorrar,
  onMedir,
  onHistorial,
  onEjemplos,
  meteoPorParcela = {},
  meteoCargando = false,
  onMeteo = () => {},
}) {
  // Abierto = icono/aria al instante; montado = ciclo de vida del portal; visible = animación.
  const [menuAbiertoId, setMenuAbiertoId] = useState(null);
  const [menuMontadoId, setMenuMontadoId] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const botonRef = useRef(null);
  const menuRef = useRef(null);
  const temporizadorRef = useRef(null);

  const parcelaMenu = parcelas.find((parcela) => parcela.id === menuMontadoId);

  function limpiarTemporizador() {
    if (temporizadorRef.current != null) {
      clearTimeout(temporizadorRef.current);
      temporizadorRef.current = null;
    }
  }

  // El menú vive en el body (portal), así que se coloca según el botón que lo abrió.
  function colocarMenu() {
    const menu = menuRef.current;
    const boton = botonRef.current;
    if (!menu || !boton) return;

    const rect = boton.getBoundingClientRect();
    const ancho = menu.offsetWidth;
    const alto = menu.offsetHeight;
    const margen = 8;
    const separacion = 6;

    let izquierda = rect.right - ancho;
    if (izquierda < margen) izquierda = rect.left;
    izquierda = Math.max(margen, Math.min(izquierda, window.innerWidth - ancho - margen));

    const cabeAbajo = rect.bottom + separacion + alto <= window.innerHeight - margen;
    const arriba = rect.top - separacion - alto;
    const top = cabeAbajo ? rect.bottom + separacion : Math.max(margen, arriba);
    const alineadoDerecha = Math.abs(izquierda + ancho - rect.right) <= 2;

    menu.style.left = `${Math.round(izquierda)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.transformOrigin = `${cabeAbajo ? 'top' : 'bottom'} ${alineadoDerecha ? 'right' : 'left'}`;
  }

  function abrirMenu(parcela, evento) {
    limpiarTemporizador();
    botonRef.current = evento.currentTarget;
    setMenuAbiertoId(parcela.id);
    if (menuMontadoId === parcela.id) {
      // Se pulsó de nuevo mientras se estaba cerrando: solo se revela.
      setMenuVisible(true);
      return;
    }
    setMenuMontadoId(parcela.id);
    setMenuVisible(false);
  }

  function cerrarMenu(devolverFoco = false) {
    limpiarTemporizador();
    setMenuAbiertoId(null);
    setMenuVisible(false);
    temporizadorRef.current = setTimeout(() => {
      setMenuMontadoId(null);
      temporizadorRef.current = null;
    }, DURACION_CIERRE);
    if (devolverFoco) botonRef.current?.focus();
  }

  function ejecutar(accion) {
    cerrarMenu();
    accion();
  }

  useLayoutEffect(() => {
    if (menuMontadoId == null) return undefined;
    colocarMenu();
    const alAjustar = () => colocarMenu();
    window.addEventListener('scroll', alAjustar, true);
    window.addEventListener('resize', alAjustar);
    return () => {
      window.removeEventListener('scroll', alAjustar, true);
      window.removeEventListener('resize', alAjustar);
    };
  }, [menuMontadoId]);

  // Un frame con opacity-0/scale-96 antes de mostrarlo para que la entrada se anime.
  useEffect(() => {
    if (menuMontadoId == null || menuVisible) return undefined;
    const cuadro = requestAnimationFrame(() => setMenuVisible(true));
    return () => cancelAnimationFrame(cuadro);
  }, [menuMontadoId, menuVisible]);

  useEffect(() => {
    if (!menuVisible) return;
    menuRef.current?.querySelector('button')?.focus();
  }, [menuVisible]);

  // Cierra por clic fuera (el botón y el propio menú se excluyen) y con Escape.
  useEffect(() => {
    if (menuMontadoId == null) return undefined;
    const alPointer = (evento) => {
      if (!(evento.target instanceof Element)) return;
      if (menuRef.current?.contains(evento.target)) return;
      if (botonRef.current?.contains(evento.target)) return;
      cerrarMenu();
    };
    const alTecla = (evento) => {
      if (evento.key === 'Escape') cerrarMenu(true);
    };
    document.addEventListener('pointerdown', alPointer);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('pointerdown', alPointer);
      document.removeEventListener('keydown', alTecla);
    };
  }, [menuMontadoId]);

  useEffect(() => () => limpiarTemporizador(), []);

  return (
    <section className="panel" aria-labelledby="titulo-lista">
      <div className="listado-cabecera">
        <div className="flex items-center gap-2">
          <h2 id="titulo-lista">Parcelas</h2>
          <button
            type="button"
            id="btn-crear-parcela"
            className="btn primario pequeno icono"
            aria-label="Añadir parcela"
            title="Añadir parcela"
            onClick={onCrear}
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
        <div className="acciones w-full sm:w-auto">
          <button
            type="button"
            id="btn-exportar-parcelas"
            className="btn secundario pequeno flex-1 sm:flex-none"
            onClick={() => exportarParcelas(parcelas)}
          >
            Exportar CSV
          </button>
          <button type="button" id="btn-ejemplos" className="btn ejemplo pequeno flex-1 sm:flex-none" onClick={onEjemplos}>
            Cargar parcelas de ejemplo
          </button>
        </div>
      </div>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Cultivo</th>
              <th className="num">Superficie</th>
              <th className="num">Humedad</th>
              <th className="num">Tiempo</th>
              <th className="num">Ubicación</th>
              <th>Estado</th>
              <th>Notas</th>
              <th><span className="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody id="tbody">
            {parcelas.map((parcela) => {
              const ubicacion = parcela.latitud != null && parcela.longitud != null
                ? `${Number(parcela.latitud).toFixed(4)}, ${Number(parcela.longitud).toFixed(4)}`
                : '—';
              const humedad = parcela.humedad_suelo == null
                ? '—'
                : `${Number(parcela.humedad_suelo)} %`;
              const abierto = menuAbiertoId === parcela.id;
              const tieneUbicacion = parcela.latitud != null && parcela.longitud != null;
              const prevision = meteoPorParcela?.[parcela.id] ?? null;
              const resumenMeteo = prevision ? resumirCeldaMeteo(prevision) : null;

              let contenidoMeteo;
              if (!tieneUbicacion) {
                contenidoMeteo = <span className="meteo-estado">Sin ubicación</span>;
              } else if (resumenMeteo) {
                const { descripcion, temperatura, probabilidad, avisos } = resumenMeteo;
                const tempTexto = temperatura == null
                  ? 'sin temperatura'
                  : `${formatoMeteo.format(temperatura)} °C`;
                const probTexto = probabilidad == null
                  ? 'sin datos de lluvia'
                  : `${formatoMeteo.format(probabilidad)} % de lluvia en 24 h`;
                const avisosTexto = `${avisos} ${avisos === 1 ? 'aviso' : 'avisos'}`;
                contenidoMeteo = (
                  <button
                    type="button"
                    className="meteo-boton"
                    title={descripcion.etiqueta}
                    aria-label={`Ver previsión de ${parcela.nombre}: ${tempTexto}, ${probTexto}, ${avisosTexto}`}
                    onClick={() => onMeteo(parcela)}
                  >
                    <span className="meteo-icono" aria-hidden="true"><IconoClima codigo={prevision?.actual?.codigoTiempo} /></span>
                    <span className="meteo-temp">{temperatura == null ? '—' : `${formatoMeteo.format(temperatura)} °C`}</span>
                    <span className="meteo-lluvia" aria-hidden="true">
                      {probabilidad == null ? '· —' : `· ${formatoMeteo.format(probabilidad)} %`}
                    </span>
                    {avisos > 0 && <span className="meteo-contador-avisos" aria-hidden="true">{avisos}</span>}
                  </button>
                );
              } else {
                const cargandoCelda = Boolean(meteoCargando);
                contenidoMeteo = (
                  <button
                    type="button"
                    className="meteo-boton meteo-boton-estado"
                    aria-busy={cargandoCelda || undefined}
                    aria-label={`Ver previsión de ${parcela.nombre}: ${cargandoCelda ? 'cargando previsión' : 'no disponible'}`}
                    onClick={() => onMeteo(parcela)}
                  >
                    <span aria-hidden="true">{cargandoCelda ? '…' : '—'}</span>
                    <span>{cargandoCelda ? 'Cargando…' : 'No disponible'}</span>
                  </button>
                );
              }

              return (
                <tr key={parcela.id} className={parcela.id === editandoId ? 'editando' : undefined}>
                  <td data-label="Nombre">{parcela.nombre}</td>
                  <td data-label="Cultivo">{parcela.cultivo}</td>
                  <td className="num" data-label="Superficie">{Number(parcela.superficie_ha)} ha</td>
                  <td className="num" data-label="Humedad">{humedad}</td>
                  <td className="num meteo" data-label="Tiempo">{contenidoMeteo}</td>
                  <td className="num ubicacion" data-label="Ubicación">{ubicacion}</td>
                  <td data-label="Estado">
                    <span className={`insignia ${parcela.estado}`}>
                      {ETIQUETAS[parcela.estado] ?? parcela.estado}
                    </span>
                  </td>
                  <td className="notas" data-label="Notas">{parcela.notas ?? ''}</td>
                  <td className="botones" data-label="Acciones">
                    <div className="acciones-celda" data-acciones-parcela>
                      <button
                        type="button"
                        className="btn secundario pequeno icono"
                        aria-label={`Acciones de ${parcela.nombre}`}
                        aria-haspopup="true"
                        aria-expanded={abierto}
                        aria-controls={abierto ? `acciones-${parcela.id}` : undefined}
                        onClick={(evento) => {
                          if (abierto) cerrarMenu();
                          else abrirMenu(parcela, evento);
                        }}
                      >
                        <span aria-hidden="true" className="text-xl leading-none">{abierto ? '×' : '⋮'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="meteo-atribucion">
        Datos meteorológicos de{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
          <span className="sr-only"> (se abre en una pestaña nueva)</span>
        </a>{' '}
        (CC BY 4.0)
      </p>
      <p id="vacio" className="vacio" hidden={parcelas.length > 0}>
        Aún no hay parcelas. Pulsa «+» para añadir la primera o carga las de ejemplo.
      </p>
      {menuMontadoId != null && parcelaMenu && createPortal(
        <div
          ref={menuRef}
          id={`acciones-${parcelaMenu.id}`}
          role="group"
          aria-label={`Acciones de ${parcelaMenu.nombre}`}
          className={`menu-acciones${menuVisible ? ' menu-acciones-abierto' : ''}`}
        >
          <button
            type="button"
            className="menu-acciones-item primario"
            aria-label={`Registrar lectura de ${parcelaMenu.nombre}`}
            onClick={() => ejecutar(() => onMedir(parcelaMenu))}
          >
            Medir
          </button>
          <button
            type="button"
            className="menu-acciones-item"
            aria-label={`Ver historial de ${parcelaMenu.nombre}`}
            onClick={() => ejecutar(() => onHistorial(parcelaMenu))}
          >
            Historial
          </button>
          <button
            type="button"
            className="menu-acciones-item"
            aria-label={`Editar ${parcelaMenu.nombre}`}
            onClick={() => ejecutar(() => onEditar(parcelaMenu))}
          >
            Editar
          </button>
          <button
            type="button"
            className="menu-acciones-item peligro"
            aria-label={`Borrar ${parcelaMenu.nombre}`}
            onClick={() => ejecutar(() => onBorrar(parcelaMenu))}
          >
            Borrar
          </button>
        </div>,
        document.body,
      )}
    </section>
  );
}
