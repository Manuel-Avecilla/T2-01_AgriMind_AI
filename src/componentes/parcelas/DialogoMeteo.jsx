import { Dialogo } from '../Dialogo.jsx';
import { IconoClima, IconoGota } from './IconoClima.jsx';
import {
  describirCodigoTiempo,
  evaluarRiegoConMeteo,
  resumirProximas24h,
} from '../../utilidades/meteo.js';

const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const formatoEntero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const formatoFecha = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

// Clases estáticas: nunca se construyen con plantillas para que Tailwind no las
// elimine al compilar.
const CLASES_NIVEL = {
  info: 'meteo-aviso-info',
  aviso: 'meteo-aviso-aviso',
  peligro: 'meteo-aviso-peligro',
};
const ETIQUETAS_NIVEL = {
  info: 'Informativo',
  aviso: 'Aviso',
  peligro: 'Peligro',
};
const CLASES_RIEGO = {
  verde: 'meteo-riego-verde',
  amarillo: 'meteo-riego-amarillo',
  rojo: 'meteo-riego-rojo',
};
const ETIQUETAS_RIEGO = {
  verde: 'Sin incidencias',
  amarillo: 'Atención',
  rojo: 'Crítico',
};

const numero = (valor, sufijo = '') => (
  valor == null ? 'Sin datos' : `${formatoNumero.format(Number(valor))}${sufijo}`
);
const entero = (valor, sufijo = '') => (
  valor == null ? 'Sin datos' : `${formatoEntero.format(Number(valor))}${sufijo}`
);

function horaDeLaPrevision(prevision) {
  const horario = Array.isArray(prevision?.horario) ? prevision.horario : [];
  const ancla = prevision?.actual?.hora;
  if (typeof ancla === 'string') {
    const encontrada = horario.find(
      (hora) => typeof hora?.hora === 'string' && hora.hora.slice(0, 13) === ancla.slice(0, 13),
    );
    if (encontrada) return encontrada;
  }
  return horario[0] ?? null;
}

function formatearFecha(fecha) {
  if (typeof fecha !== 'string' || fecha.length < 10) return fecha ?? '';
  const dia = new Date(`${fecha.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(dia.getTime())) return fecha;
  return formatoFecha.format(dia);
}

function formatearHora(hora) {
  if (typeof hora !== 'string' || hora.length < 16) return '';
  return hora.slice(11, 16);
}

function EtiquetaTiempo({ codigo }) {
  const descripcion = describirCodigoTiempo(codigo);
  return (
    <span className="meteo-etiqueta-tiempo">
      <span aria-hidden="true" className="meteo-icono"><IconoClima codigo={codigo} /></span>
      <span>{descripcion.etiqueta}</span>
    </span>
  );
}

function Atribucion() {
  return (
    <footer className="meteo-pie">
      <p className="meteo-atribucion">
        Datos meteorológicos de{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
          <span className="sr-only"> (se abre en una pestaña nueva)</span>
        </a>{' '}
        (CC BY 4.0)
      </p>
      <p className="meteo-aviso-legal">Previsión orientativa; no sustituye avisos meteorológicos oficiales.</p>
    </footer>
  );
}

/** Contenido con datos: actual, 24 h, 7 días, suelo, avisos y riego. */
function DetalleMeteo({ parcela, prevision }) {
  const actual = prevision.actual ?? {};
  const evaluacion = prevision.evaluacion ?? {};
  const resumen = resumirProximas24h(prevision);
  const avisos = Array.isArray(evaluacion.avisos) ? evaluacion.avisos : [];
  const recomendaciones = Array.isArray(evaluacion.recomendaciones) ? evaluacion.recomendaciones : [];
  const diario = Array.isArray(prevision.diario) ? prevision.diario : [];
  const horaActual = horaDeLaPrevision(prevision);
  const humedadSuelo = horaActual?.humedadSuelo == null ? null : Number(horaActual.humedadSuelo) * 100;
  const temperaturaSuelo = horaActual?.temperaturaSuelo;
  const riego = evaluarRiegoConMeteo(parcela, prevision);

  return (
    <>
      <section className="meteo-seccion" aria-labelledby="meteo-titulo-actual">
        <h3 id="meteo-titulo-actual">Ahora</h3>
        <div className="meteo-actual">
          <span className="meteo-actual-icono" aria-hidden="true">
            <IconoClima codigo={actual.codigoTiempo} />
          </span>
          <div className="min-w-0">
            <p className="meteo-actual-temp">{numero(actual.temperatura, ' °C')}</p>
            <p className="meteo-actual-descripcion">
              {describirCodigoTiempo(actual.codigoTiempo).etiqueta}
            </p>
            {actual.hora && <p className="meteo-actual-hora">Actualizado: {formatearHora(actual.hora)}</p>}
          </div>
        </div>
        <dl className="meteo-datos">
          <div><dt>Sensación</dt><dd>{numero(actual.sensacion, ' °C')}</dd></div>
          <div><dt>Humedad relativa</dt><dd>{numero(actual.humedadRelativa, ' %')}</dd></div>
          <div><dt>Viento</dt><dd>{numero(actual.viento, ' km/h')}</dd></div>
          <div><dt>Rachas</dt><dd>{numero(actual.rachas, ' km/h')}</dd></div>
          <div><dt>Precipitación</dt><dd>{numero(actual.precipitacion, ' mm')}</dd></div>
        </dl>
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-24h">
        <h3 id="meteo-titulo-24h">Próximas 24 h</h3>
        <div className="meteo-rejilla">
          <div className="meteo-tarjeta">
            <p className="meteo-tarjeta-titulo">Probabilidad de lluvia</p>
            <p className="meteo-tarjeta-valor">{entero(resumen.probabilidadLluviaMax, ' %')}</p>
          </div>
          <div className="meteo-tarjeta">
            <p className="meteo-tarjeta-titulo">Lluvia prevista</p>
            <p className="meteo-tarjeta-valor">{numero(resumen.precipitacionTotal, ' mm')}</p>
          </div>
          <div className="meteo-tarjeta">
            <p className="meteo-tarjeta-titulo">Rachas máximas</p>
            <p className="meteo-tarjeta-valor">{numero(resumen.rachasMax, ' km/h')}</p>
          </div>
          <div className="meteo-tarjeta">
            <p className="meteo-tarjeta-titulo">UV máximo</p>
            <p className="meteo-tarjeta-valor">{numero(resumen.uvMax)}</p>
          </div>
        </div>
        {resumen.horas > 0 && resumen.horas < 24 && (
          <p className="ayuda">Resumen calculado con las {resumen.horas} horas disponibles de la previsión.</p>
        )}
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-dias">
        <h3 id="meteo-titulo-dias">Próximos 7 días</h3>
        {diario.length === 0 ? (
          <p className="ayuda">Sin datos diarios disponibles.</p>
        ) : (
          <ul className="meteo-dias">
            {diario.map((dia) => (
              <li key={dia.fecha} className="meteo-dia">
                <span className="meteo-dia-fecha">{formatearFecha(dia.fecha)}</span>
                <EtiquetaTiempo codigo={dia.codigoTiempo} />
                <span className="meteo-dia-temperaturas">
                  {entero(dia.temperaturaMin, '°')} / <strong>{entero(dia.temperaturaMax, '°')}</strong>
                </span>
                <span className="meteo-dia-lluvia">
                  <span aria-hidden="true"><IconoGota /></span> {entero(dia.probabilidadLluviaMax, ' %')}
                  {' · '}
                  {numero(dia.precipitacion, ' mm')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-suelo">
        <h3 id="meteo-titulo-suelo">Suelo</h3>
        <dl className="meteo-datos">
          <div><dt>Humedad (0-1 cm)</dt><dd>{numero(humedadSuelo, ' %')}</dd></div>
          <div><dt>Temperatura (superficie)</dt><dd>{numero(temperaturaSuelo, ' °C')}</dd></div>
          <div><dt>Humedad medida</dt><dd>{parcela.humedad_suelo == null ? 'Sin lectura' : `${numero(parcela.humedad_suelo, ' %')}`}</dd></div>
        </dl>
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-avisos">
        <h3 id="meteo-titulo-avisos">Avisos</h3>
        {avisos.length === 0 ? (
          <p className="ayuda">Sin avisos destacados para las próximas 24 h.</p>
        ) : (
          <ul className="meteo-avisos">
            {avisos.map((aviso) => (
              <li key={aviso.id} className={`meteo-aviso ${CLASES_NIVEL[aviso.nivel] ?? CLASES_NIVEL.info}`}>
                <p className="meteo-aviso-titulo">
                  <span className="meteo-aviso-nivel">{ETIQUETAS_NIVEL[aviso.nivel] ?? 'Informativo'}</span>
                  {aviso.titulo}
                </p>
                <p className="meteo-aviso-detalle">{aviso.detalle}</p>
                <p className="meteo-aviso-recomendacion">{aviso.recomendacion}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-recomendaciones">
        <h3 id="meteo-titulo-recomendaciones">Recomendaciones</h3>
        {recomendaciones.length === 0 ? (
          <p className="ayuda">Sin recomendaciones adicionales.</p>
        ) : (
          <ul className="meteo-recomendaciones">
            {recomendaciones.map((recomendacion) => (
              <li key={recomendacion}>{recomendacion}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="meteo-seccion" aria-labelledby="meteo-titulo-riego">
        <h3 id="meteo-titulo-riego">Recomendación de riego</h3>
        <div className={`meteo-riego ${CLASES_RIEGO[riego.estado] ?? CLASES_RIEGO.verde}`}>
          <p className="meteo-riego-cabecera">
            <span className={`insignia ${riego.estado}`}>{ETIQUETAS_RIEGO[riego.estado] ?? 'Estado'}</span>
            <span className="meteo-riego-mensaje">{riego.mensaje}</span>
          </p>
          {riego.causa && <p className="meteo-riego-causa">{riego.causa}</p>}
          <p className="ayuda">
            Calculada con la humedad de la parcela y la probabilidad de lluvia en 24 h
            {' '}
            ({entero(evaluacion.probabilidadLluvia24h, ' %')}).
          </p>
        </div>
      </section>

      <Atribucion />
    </>
  );
}

/**
 * Modal de detalle meteorológico por parcela. Reutiliza `Dialogo` para el foco,
 * Escape y el cierre; no bloquea el panel si Open-Meteo falla.
 */
export function DialogoMeteo({
  parcela,
  prevision,
  cargando,
  error,
  onReintentar,
  onCerrar,
  onEditar,
}) {
  const tieneUbicacion = parcela.latitud != null && parcela.longitud != null;

  return (
    <Dialogo
      id="dialog-meteo"
      tituloId="meteo-titulo-dialogo"
      titulo={`Meteo de ${parcela.nombre}`}
      cerrarId="btn-cerrar-meteo"
      className="dialogo-meteo"
      onCerrar={onCerrar}
    >
      <div className="meteo-dialogo">
        {!tieneUbicacion && (
          <div className="meteo-vacio" role="status">
            <p className="m-0">
              Esta parcela no tiene coordenadas, así que no se puede consultar su previsión meteorológica.
            </p>
            <button type="button" className="btn primario pequeno mt-3" onClick={onEditar}>
              Editar parcela
            </button>
          </div>
        )}

        {tieneUbicacion && !prevision && (
          <div aria-live="polite">
            {cargando && (
              <p className="mensaje" role="status">Cargando previsión meteorológica…</p>
            )}
            {!cargando && (
              <div className="meteo-vacio" role="status">
                <p className={`m-0${error ? ' text-error' : ''}`}>
                  {error || 'No hay previsión disponible para esta parcela.'}
                </p>
                <button type="button" className="btn secundario pequeno mt-3" onClick={onReintentar}>
                  Reintentar
                </button>
              </div>
            )}
          </div>
        )}

        {tieneUbicacion && prevision && (
          <>
            {error && (
              <div className="meteo-reintento" role="status" aria-live="polite">
                <p className="m-0">{error} Puedes reintentar la actualización.</p>
                <button type="button" className="btn secundario pequeno" onClick={onReintentar}>
                  Reintentar
                </button>
              </div>
            )}
            <DetalleMeteo parcela={parcela} prevision={prevision} />
          </>
        )}

        {!prevision && <Atribucion />}
      </div>
    </Dialogo>
  );
}
