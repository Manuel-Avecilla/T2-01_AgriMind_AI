export function Mapa({ visible, sesion, parcelas, cargando, errorParcelas, recargar }) {
  return (
    <section id="mapa" aria-labelledby="mapa-titulo" className="flex-1" hidden={!visible}>
      <div className="contenedor-ancho pb-10 pt-4">
        <h1 id="mapa-titulo" tabIndex={-1} className="m-0 text-2xl font-bold text-marino">Mapa</h1>
        <p className="text-sm text-tinta-suave">Preparando el mapa de parcelas…</p>
      </div>
    </section>
  );
}
