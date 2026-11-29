import { colorSeguro } from '../../utilidades/geometria.js';

const ETIQUETAS_ESTADO = { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo' };

/** Ficha flotante de la parcela seleccionada sobre el mapa. */
export function FichaParcelaMapa({ parcela, onCerrar, onEditar, onBorrar }) {
  return (
    <aside className="mapa-ficha panel" aria-labelledby="mapa-ficha-titulo">
      <div className="mapa-ficha-cabecera">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-full border border-borde"
            style={{ backgroundColor: colorSeguro(parcela.color) }}
          ></span>
          <h2 id="mapa-ficha-titulo" className="m-0 truncate text-lg text-marino">{parcela.nombre}</h2>
        </div>
        <button type="button" className="btn secundario pequeno shrink-0" onClick={onCerrar} aria-label="Cerrar ficha">
          Cerrar
        </button>
      </div>

      <dl className="mapa-ficha-datos">
        <div><dt>Cultivo</dt><dd>{parcela.cultivo}</dd></div>
        <div><dt>Superficie</dt><dd>{Number(parcela.superficie_ha)} ha</dd></div>
        <div>
          <dt>Humedad</dt>
          <dd>{parcela.humedad_suelo == null ? '—' : `${Number(parcela.humedad_suelo)} %`}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd><span className={`insignia ${parcela.estado}`}>{ETIQUETAS_ESTADO[parcela.estado] ?? parcela.estado}</span></dd>
        </div>
        <div>
          <dt>Ubicación</dt>
          <dd>
            {parcela.latitud != null && parcela.longitud != null
              ? `${Number(parcela.latitud).toFixed(4)}, ${Number(parcela.longitud).toFixed(4)}`
              : '—'}
          </dd>
        </div>
      </dl>

      {parcela.notas && <p className="mapa-ficha-notas">{parcela.notas}</p>}

      <div className="acciones mt-3">
        <button type="button" className="btn primario pequeno" onClick={onEditar}>Editar parcela</button>
        <button type="button" className="btn peligro pequeno" onClick={onBorrar}>Eliminar</button>
      </div>
    </aside>
  );
}
