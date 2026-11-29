import { Dialogo } from '../Dialogo.jsx';
import { FormularioParcela } from './FormularioParcela.jsx';

/** Modal de alta y edición de parcelas; sustituye a la columna lateral. */
export function DialogoParcela({
  parcela,
  aviso,
  onAvisar,
  errorCarga,
  onCerrar,
  recargar,
  geometria,
  color,
  modoMapa = false,
  onRedibujar,
}) {
  const formulario = (
    <FormularioParcela
      editando={parcela ?? null}
      onCerrar={onCerrar}
      aviso={aviso}
      onAvisar={onAvisar}
      errorCarga={errorCarga}
      recargar={recargar}
      geometria={geometria}
      color={color}
      modoMapa={modoMapa}
      onRedibujar={onRedibujar}
    />
  );

  // En el mapa el formulario flota sin bloquear el lienzo: hace falta seguir
  // dibujando o ajustando la forma mientras se rellenan los datos.
  if (modoMapa) {
    return (
      <aside id="dialog-parcela" className="panel mapa-formulario" aria-labelledby="parcela-titulo">
        <div className="dialogo-cabecera">
          <div className="min-w-0">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-tinta-suave">Parcela</p>
            <h2 id="parcela-titulo" className="m-0 truncate text-xl text-marino">
              {parcela ? `Editar ${parcela.nombre}` : 'Añadir parcela'}
            </h2>
          </div>
          <button
            type="button"
            id="btn-cerrar-parcela"
            className="btn secundario pequeno shrink-0"
            aria-label="Cerrar formulario"
            onClick={onCerrar}
          >
            Cerrar
          </button>
        </div>
        {formulario}
      </aside>
    );
  }

  return (
    <Dialogo
      id="dialog-parcela"
      tituloId="parcela-titulo"
      titulo={parcela ? `Editar ${parcela.nombre}` : 'Añadir parcela'}
      cerrarId="btn-cerrar-parcela"
      className="dialogo-parcela"
      onCerrar={onCerrar}
    >
      {formulario}
    </Dialogo>
  );
}
