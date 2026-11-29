import { colorSeguro, esGeometriaValida } from '../../utilidades/geometria.js';

/** Listado flotante de solo las parcelas que ya tienen un dibujo en el mapa. */
export function ListaParcelasMapa({ parcelas, seleccionadaId, onSeleccionar }) {
  const dibujadas = parcelas.filter((parcela) => esGeometriaValida(parcela.geometria));

  return (
    <aside className="mapa-lista panel" aria-labelledby="mapa-lista-titulo">
      <h2 id="mapa-lista-titulo">Parcelas ubicadas</h2>
      {dibujadas.length === 0 ? (
        <p className="ayuda m-0">Aún no hay parcelas dibujadas. Usa «Crear parcela» para situar la primera.</p>
      ) : (
        <ul className="mapa-lista-items">
          {dibujadas.map((parcela) => (
            <li key={parcela.id}>
              <button
                type="button"
                className={`mapa-lista-item${parcela.id === seleccionadaId ? ' seleccionada' : ''}`}
                aria-pressed={parcela.id === seleccionadaId}
                onClick={() => onSeleccionar(parcela.id)}
              >
                <span
                  aria-hidden="true"
                  className="mapa-lista-color"
                  style={{ backgroundColor: colorSeguro(parcela.color) }}
                ></span>
                <span className="min-w-0 flex-1 truncate text-left">{parcela.nombre}</span>
                <span className="text-xs text-tinta-suave">{Number(parcela.superficie_ha)} ha</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
