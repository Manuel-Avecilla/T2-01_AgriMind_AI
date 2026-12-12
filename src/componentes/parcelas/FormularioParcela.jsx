import { useEffect, useRef, useState } from 'react';
import { evaluarParcela, UMBRALES } from '../../utilidades/alertas.js';
import { cargarCultivos } from '../../datos/cultivos.js';
import {
  COLOR_POR_DEFECTO,
  centroideDePolygon,
  colorSeguro,
  colorValido,
  esGeometriaValida,
  mismoGeoJSON,
} from '../../utilidades/geometria.js';
import { consumirBorrador, guardarBorrador } from '../../datos/borrador.js';
import { actualizarParcela, crearParcela } from '../../datos/parcelas.js';

const VACIO = {
  id: '',
  nombre: '',
  cultivo: '',
  cultivo_id: '',
  tipo_suelo: '',
  superficie: '',
  humedad: '',
  latitud: '',
  longitud: '',
  humedad_critica_baja_custom: '',
  humedad_min_optima_custom: '',
  humedad_max_optima_custom: '',
  humedad_critica_alta_custom: '',
  notas: '',
  color: '',
};

function camposIniciales(modoMapa) {
  return { ...VACIO, color: modoMapa ? COLOR_POR_DEFECTO : '' };
}

const CAMPOS_UMBRAL = [
  ['humedad_critica_baja_custom', 'critico', 'Crítico bajo'],
  ['humedad_min_optima_custom', 'bajo', 'Mínimo óptimo'],
  ['humedad_max_optima_custom', 'alto', 'Máximo óptimo'],
  ['humedad_critica_alta_custom', 'encharcamiento', 'Crítico alto'],
];

function numeroOpcional(valor) {
  const texto = String(valor ?? '').trim();
  return texto === '' ? null : Number(texto);
}

/** Umbrales que ve el usuario en la vista previa: custom > cultivo > históricos. */
function umbralesDelFormulario(campos, cultivos) {
  const personalizados = CAMPOS_UMBRAL.map(([campo]) => numeroOpcional(campos[campo]));
  if (personalizados.every((valor) => valor != null)) {
    return {
      critico: personalizados[0],
      bajo: personalizados[1],
      alto: personalizados[2],
      encharcamiento: personalizados[3],
    };
  }

  const cultivo = cultivos.find(
    (item) => item.id === campos.cultivo_id || item.nombre === campos.cultivo,
  );
  if (cultivo) {
    return {
      critico: Number(cultivo.humedad_critica_baja),
      bajo: Number(cultivo.humedad_min_optima),
      alto: Number(cultivo.humedad_max_optima),
      encharcamiento: Number(cultivo.humedad_critica_alta),
    };
  }

  return { ...UMBRALES };
}

/** Formulario de alta/edición. Se usa dentro de DialogoParcela. */
export function FormularioParcela({
  editando,
  onCerrar,
  aviso,
  onAvisar,
  errorCarga,
  recargar,
  geometria,
  color,
  modoMapa = false,
  onRedibujar,
}) {
  const usoMapa = Boolean(modoMapa);
  const geometriaActual = geometria !== undefined ? geometria : (editando?.geometria ?? null);
  const colorInicial = color !== undefined ? color : editando?.color;
  const [campos, setCampos] = useState(() => camposIniciales(usoMapa));
  const [geometriaBorrador, setGeometriaBorrador] = useState(null);
  const [cultivos, setCultivos] = useState([]);
  const [cargandoCultivos, setCargandoCultivos] = useState(true);
  const [errorCultivos, setErrorCultivos] = useState('');
  const formRef = useRef(null);
  const nombreRef = useRef(null);

  useEffect(() => {
    let vivo = true;
    cargarCultivos()
      .then((datos) => { if (vivo) setCultivos(datos); })
      .catch((error) => { if (vivo) setErrorCultivos(error.message); })
      .finally(() => { if (vivo) setCargandoCultivos(false); });
    return () => { vivo = false; };
  }, []);

  // Se sincroniza solo al cambiar de parcela: recargar el panel mientras se
  // escribe no debe borrar lo que hay en el formulario.
  useEffect(() => {
    if (!editando) {
      // Alta: si hay un borrador vigente de este propósito (p. ej. se vuelve del
      // dibujo de la ubicación en el mapa), se restaura; si no, formulario vacío.
      const borrador = usoMapa ? null : consumirBorrador({ proposito: 'crear', parcelaId: null });
      if (borrador) {
        setCampos({ ...camposIniciales(usoMapa), ...borrador.campos });
        setGeometriaBorrador(borrador.geometria ?? null);
      } else {
        setCampos(camposIniciales(usoMapa));
        setGeometriaBorrador(null);
      }
    } else {
      const base = {
        id: editando.id ?? '',
        color: colorSeguro(colorInicial),
        nombre: editando.nombre ?? '',
        cultivo: editando.cultivo ?? '',
        cultivo_id: editando.cultivo_id ?? '',
        tipo_suelo: editando.tipo_suelo ?? '',
        superficie: editando.superficie_ha == null ? '' : String(editando.superficie_ha),
        humedad: editando.humedad_suelo == null ? '' : String(editando.humedad_suelo),
        latitud: editando.latitud == null ? '' : String(editando.latitud),
        longitud: editando.longitud == null ? '' : String(editando.longitud),
        humedad_critica_baja_custom: editando.humedad_critica_baja_custom == null ? '' : String(editando.humedad_critica_baja_custom),
        humedad_min_optima_custom: editando.humedad_min_optima_custom == null ? '' : String(editando.humedad_min_optima_custom),
        humedad_max_optima_custom: editando.humedad_max_optima_custom == null ? '' : String(editando.humedad_max_optima_custom),
        humedad_critica_alta_custom: editando.humedad_critica_alta_custom == null ? '' : String(editando.humedad_critica_alta_custom),
        notas: editando.notas ?? '',
      };
      // Edición: si existe borrador vigente, se mezclan todos los campos pendientes del
      // borrador sobre los datos de la parcela (excepto id); se conserva la geometría del borrador.
      const borrador = usoMapa ? null : consumirBorrador({ proposito: 'editar', parcelaId: editando?.id ?? null });
      if (borrador) {
        // El id nunca se toma del borrador: sigue siendo el de la parcela editada.
        setCampos({ ...base, ...(borrador.campos ?? {}), id: base.id });
        setGeometriaBorrador(borrador.geometria ?? null);
      } else {
        setCampos(base);
        setGeometriaBorrador(null);
      }
    }
    nombreRef.current?.focus({ preventScroll: true });
  }, [editando?.id, usoMapa]);

  function alCambiar(campo) {
    return (evento) => {
      const valor = evento.target.value;
      setCampos((actual) => ({ ...actual, [campo]: valor }));
    };
  }

  function alCambiarCultivo(evento) {
    const nombre = evento.target.value;
    const cultivo = cultivos.find((item) => item.nombre === nombre);
    setCampos((actual) => ({ ...actual, cultivo: nombre, cultivo_id: cultivo?.id ?? '' }));
  }

  function validarUmbrales() {
    const valores = CAMPOS_UMBRAL.map(([campo]) => numeroOpcional(campos[campo]));
    const rellenos = valores.filter((valor) => valor != null).length;
    if (rellenos === 0) return null;
    if (rellenos < CAMPOS_UMBRAL.length) return 'Personaliza los cuatro umbrales o deja todos vacíos.';
    if (valores.some((valor) => !Number.isFinite(valor) || valor < 0 || valor > 100)) {
      return 'Los umbrales deben estar entre 0 y 100.';
    }
    for (let indice = 1; indice < valores.length; indice += 1) {
      if (valores[indice] < valores[indice - 1]) {
        return 'Los umbrales deben ir en orden: crítico bajo, mínimo, máximo y crítico alto.';
      }
    }
    return null;
  }

  function leerCuerpo() {
    const opcional = (valor) => {
      const texto = String(valor).trim();
      return texto === '' ? null : Number(texto);
    };
    const umbrales = CAMPOS_UMBRAL.map(([campo]) => numeroOpcional(campos[campo]));
    const personalizados = umbrales.every((valor) => valor != null);

    // El estado lo calcula el trigger con estos mismos umbrales: no se envía.
    return {
      nombre: campos.nombre.trim(),
      cultivo: campos.cultivo.trim(),
      cultivo_id: campos.cultivo_id || null,
      tipo_suelo: campos.tipo_suelo || null,
      superficie_ha: Number(campos.superficie),
      humedad_suelo: Number(campos.humedad),
      latitud: opcional(campos.latitud),
      longitud: opcional(campos.longitud),
      humedad_critica_baja_custom: personalizados ? umbrales[0] : null,
      humedad_min_optima_custom: personalizados ? umbrales[1] : null,
      humedad_max_optima_custom: personalizados ? umbrales[2] : null,
      humedad_critica_alta_custom: personalizados ? umbrales[3] : null,
      notas: campos.notas.trim(),
      color: colorSeguro(campos.color),
    };
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (!formRef.current?.reportValidity()) return;

    const errorUmbrales = validarUmbrales();
    if (errorUmbrales) {
      onAvisar(errorUmbrales, true);
      return;
    }

    const geometriaPanel = !usoMapa && esGeometriaValida(geometriaBorrador) ? geometriaBorrador : null;

    if (usoMapa && !esGeometriaValida(geometriaActual)) {
      onAvisar('Dibuja el perímetro de la parcela en el mapa antes de guardar.', true);
      return;
    }

    const id = campos.id;
    const cuerpo = leerCuerpo();
    if (usoMapa) {
      if (!colorValido(cuerpo.color)) {
        onAvisar('Elige un color válido para la parcela.', true);
        return;
      }
      cuerpo.geometria = geometriaActual;

      const geometriaOriginal = editando?.geometria ?? null;
      if (mismoGeoJSON(geometriaActual, geometriaOriginal)) {
        cuerpo.latitud = editando?.latitud == null ? null : Number(editando.latitud);
        cuerpo.longitud = editando?.longitud == null ? null : Number(editando.longitud);
      } else {
        const centro = centroideDePolygon(geometriaActual);
        if (centro) {
          cuerpo.latitud = centro.latitud;
          cuerpo.longitud = centro.longitud;
        }
      }
    } else {
      if (geometriaPanel) {
        cuerpo.geometria = geometriaPanel;
        const centro = centroideDePolygon(geometriaPanel);
        if (centro) {
          cuerpo.latitud = centro.latitud;
          cuerpo.longitud = centro.longitud;
        }
      } else {
        // Sin dibujo nuevo del borrador: conservar comportamiento/valores actuales
        if (editando) {
          cuerpo.geometria = editando.geometria ?? null;
          cuerpo.latitud = editando.latitud == null ? null : Number(editando.latitud);
          cuerpo.longitud = editando.longitud == null ? null : Number(editando.longitud);
        } else {
          // Alta sin dibujo: mantener lat/lon del formulario/borrador (null si vacío)
          // ya vienen en cuerpo
        }
      }
    }
    try {
      if (id) await actualizarParcela(id, cuerpo);
      else await crearParcela(cuerpo);
      onAvisar(id ? 'Cambios guardados.' : 'Parcela añadida.');
      await recargar();
      onCerrar();
    } catch (error) {
      onAvisar(error.message, true);
    }
  }

  function cancelar() {
    onAvisar('');
    onCerrar();
  }

  // Guarda el formulario como borrador y navega al mapa en modo captura
  // (`#/mapa?dibujar=1`) para obtener la ubicación del dibujo. Si el
  // almacenamiento está bloqueado, guardarBorrador degrada a no-op y el viaje
  // sigue operativo sin preservación.
  function irADibujarUbicacion() {
    guardarBorrador({
      proposito: editando ? 'editar' : 'crear',
      parcelaId: editando?.id ?? null,
      campos,
      geometria: geometriaBorrador ?? null,
    });
    window.location.hash = '#/mapa?dibujar=1';
  }

  const umbrales = umbralesDelFormulario(campos, cultivos);
  const texto = aviso.texto || errorCarga || errorCultivos;
  const esError = Boolean(errorCarga || errorCultivos) || aviso.esError;
  const cultivoActual = cultivos.find((item) => item.nombre === campos.cultivo);
  const tieneUbicacion = String(campos.latitud ?? '').trim() !== '' && String(campos.longitud ?? '').trim() !== '';
  const centroide = usoMapa && esGeometriaValida(geometriaActual)
    ? centroideDePolygon(geometriaActual)
    : null;

  return (
    <form id="form" ref={formRef} noValidate onSubmit={guardar}>
      <input type="hidden" id="id" value={campos.id} readOnly />

      <label htmlFor="nombre">Nombre</label>
      <input
        id="nombre"
        ref={nombreRef}
        type="text"
        maxLength={100}
        required
        autoComplete="off"
        value={campos.nombre}
        onChange={alCambiar('nombre')}
      />

      <label htmlFor="cultivo">Cultivo</label>
      <select
        id="cultivo"
        required
        disabled={cargandoCultivos}
        value={campos.cultivo}
        onChange={alCambiarCultivo}
      >
        <option value="">{cargandoCultivos ? 'Cargando cultivos…' : 'Selecciona un cultivo'}</option>
        {!cultivoActual && campos.cultivo && (
          <option value={campos.cultivo}>{campos.cultivo} (personalizado)</option>
        )}
        {cultivos.map((cultivo) => (
          <option key={cultivo.id} value={cultivo.nombre}>{cultivo.nombre}</option>
        ))}
      </select>

      <label htmlFor="tipo-suelo">Tipo de suelo (opcional)</label>
      <select id="tipo-suelo" value={campos.tipo_suelo} onChange={alCambiar('tipo_suelo')}>
        <option value="">Sin especificar</option>
        <option value="arenoso">Arenoso</option>
        <option value="franco">Franco</option>
        <option value="arcilloso">Arcilloso</option>
        <option value="limoso">Limoso</option>
      </select>

      <div className="fila">
        <div>
          <label htmlFor="superficie">Superficie (ha)</label>
          <input
            id="superficie"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={campos.superficie}
            onChange={alCambiar('superficie')}
          />
        </div>
        <div>
          <label htmlFor="humedad">Humedad del suelo (%)</label>
          <input
            id="humedad"
            type="number"
            min="0"
            max="100"
            step="0.1"
            required
            value={campos.humedad}
            onChange={alCambiar('humedad')}
          />
        </div>
      </div>

      <div className="campo-color">
        <label htmlFor="color">Color identificativo</label>
        <div className="campo-color-control">
          <input
            id="color"
            type="color"
            value={campos.color || COLOR_POR_DEFECTO}
            onChange={alCambiar('color')}
          />
          <span className="campo-color-valor">{colorSeguro(campos.color).toUpperCase()}</span>
        </div>
        <p className="ayuda">El relleno mantiene una transparencia fija para que se distinga el terreno.</p>
      </div>

      <fieldset className="grupo">
        <legend>Umbrales de humedad (opcional)</legend>
        <div className="fila">
          {CAMPOS_UMBRAL.map(([campo, , etiqueta]) => (
            <div key={campo}>
              <label htmlFor={campo}>{etiqueta} (%)</label>
              <input
                id={campo}
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={campos[campo]}
                onChange={alCambiar(campo)}
              />
            </div>
          ))}
        </div>
        <p className="ayuda">
          Deja los cuatro vacíos para usar los del cultivo
          {cultivoActual ? ` (${umbrales.critico} / ${umbrales.bajo} / ${umbrales.alto} / ${umbrales.encharcamiento} %)` : ''}.
          Si los personalizas, rellena los cuatro en orden ascendente.
        </p>
      </fieldset>

      {usoMapa ? (
        <fieldset className="grupo">
          <legend>Ubicación en el mapa</legend>
          <p className="ayuda">
            {centroide
              ? `Centro de la forma: ${centroide.latitud}, ${centroide.longitud}. Se guardará como ubicación de la parcela.`
              : 'Dibuja el perímetro sobre el mapa. La ubicación se calculará automáticamente a partir de la forma.'}
          </p>
          {typeof onRedibujar === 'function' && (
            <button type="button" className="btn secundario pequeno mt-2" onClick={onRedibujar}>
              Volver a dibujar
            </button>
          )}
        </fieldset>
      ) : (
        <fieldset className="grupo">
          <legend>Ubicación (opcional)</legend>
          <p className="ayuda">
            {tieneUbicacion ? `${campos.latitud}, ${campos.longitud}` : 'Sin ubicación'}
          </p>
          <button type="button" className="btn secundario pequeno mt-2" onClick={irADibujarUbicacion}>
            Dibujar parcela
          </button>
          <p className="ayuda">
            La ubicación es opcional: se obtiene dibujando el perímetro de la parcela en el mapa
            y permite consultar el tiempo de cada parcela.
          </p>
        </fieldset>
      )}

      <label htmlFor="estado">Estado (vista previa)</label>
      <select id="estado" disabled value={evaluarParcela(campos.humedad, null, umbrales).estado} onChange={() => {}}>
        <option value="verde">Verde: todo en orden</option>
        <option value="amarillo">Amarillo: vigilar</option>
        <option value="rojo">Rojo: actuar ya</option>
      </select>
      <p className="ayuda">La base de datos recalcula el semáforo al guardar, con los umbrales efectivos de la parcela.</p>

      <label htmlFor="notas">Notas</label>
      <textarea id="notas" rows="3" value={campos.notas} onChange={alCambiar('notas')}></textarea>

      <p id="mensaje" className={`mensaje${esError ? ' error' : ''}`} role="status" aria-live="polite">{texto}</p>

      <div className="acciones mt-3">
        <button type="submit" id="btn-guardar" className="btn primario w-full sm:w-auto">
          {editando ? 'Guardar cambios' : usoMapa ? 'Guardar parcela' : 'Añadir parcela'}
        </button>
        <button type="button" id="btn-cancelar" className="btn secundario w-full sm:w-auto" onClick={cancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
