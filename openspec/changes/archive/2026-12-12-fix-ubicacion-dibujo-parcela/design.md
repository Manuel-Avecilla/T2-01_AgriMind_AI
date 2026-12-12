# Design

## Contexto

- `FormularioParcela.jsx` es compartido: Panel (crear y editar, rama no-mapa) y Mapa (rama `modoMapa`). La rama no-mapa muestra hoy un fieldset «Ubicación (opcional)» con inputs numéricos de latitud/longitud (líneas ~375–410). La rama `modoMapa` ya calcula la ubicación con `centroideDePolygon` en `guardar()` y no pide coordenadas a mano.
- `Mapa.jsx` renderiza `DialogoParcela` con `editando={modo === 'editar' ? parcelaSeleccionada : null}`, pero `DialogoParcela` solo declara la prop `parcela`. Resultado: en modo edición del mapa el formulario entra en modo creación y duplica la parcela.
- `App.jsx` renderiza `Mapa` solo cuando `ruta.nombre === 'mapa'` (montaje fresco en cada entrada) y `Panel` permanece montado oculto (`hidden`). `useRuta` ya expone `ruta.parametros` (URLSearchParams del hash); el precedente de query param en hash es `#/acceso?tab=registro`.
- `actualizarParcela(id, cuerpo)` actualiza solo las columnas presentes en `cuerpo`: la rama no-mapa de `leerCuerpo()` no envía `geometria`, por lo que editar desde el panel no pisa el dibujo existente.
- Precedente de almacenamiento en la capa de datos: `src/datos/meteo.js` usa `localStorage` con clave `agrimind:meteo:v1`, purga de entradas caducadas y tolerancia a bloqueos/cuota.

## Objetivos / no objetivos

**Objetivos**

1. El formulario del panel (crear y editar) deja de pedir coordenadas manuales: la ubicación se obtiene del dibujo, es opcional y se ve en solo lectura.
2. «Editar parcela» desde el mapa actualiza la parcela existente (sin duplicados).
3. El viaje panel → mapa → panel no pierde lo escrito en el formulario de alta, y no deja estado colgado si el usuario cancela.

**No objetivos**

- No se cambia el flujo «Crear parcela» propio de la página del mapa (ya calcula ubicación por centroide y exige geometría).
- No se transfiere la geometría dibujada desde el panel: solo latitud/longitud (el centro del dibujo). La parcela creada desde el panel no quedará pintada como forma en el mapa; sí tendrá coordenadas para meteo. *(Duda abierta para el usuario; ver «Decisiones pendientes».)*
- Sin cambios de esquema, RLS, triggers, CSV ni dependencias.

## Decisiones

### D1. Mecanismo de transferencia de la ubicación del dibujo

Opciones evaluadas:

| Opción | Pros | Contras |
|---|---|---|
| **A. `sessionStorage` + query param de intención (elegida)** | Sobrevive a la navegación hash en la misma pestaña; muere con la pestaña (sin estado colgado entre sesiones); coincide con el precedente `agrimind:meteo:v1`; el hash solo lleva la intención (`?dibujar=1`), sin coordenadas largas ni filtrables en URLs compartidas | Necesita TTL y limpieza al cambiar de sesión |
| B. Coordenadas en el hash (`#/mapa?lat=..&lon=..`) | Sin almacenamiento | URLs feas y compartibles que exponen ubicación; coordenadas en historial; no resuelve preservar el resto del formulario |
| C. Estado compartido en React (contexto/App) | Sin serialización | `Mapa` se desmonta/remonta y `Panel` cierra su diálogo al ocultarse; habría de elevar estado a `App` y añadir un contexto nuevo para un caso de una sola ruta; más invasivo |

**Decisión: A.** El query param `#/mapa?dibujar=1` es solo la señal de intención (sobrevive a refresco en la ruta del mapa); los datos viajan en `sessionStorage`.

### D2. Alcance de la ubicación de solo lectura

`FormularioParcela` es compartido y la rama no-mapa se usa igual para crear y editar desde el panel. **Decisión: aplicar ubicación de solo lectura + botón «Dibujar parcela» a ambos** (coherencia; sin él, una parcela existente nunca podría fijar ubicación desde el panel). La rama `modoMapa` no se toca. *(Duda abierta: el orquestador/planteamiento pedía decidir si solo el de creación; se propone ambos.)*

### D3. El usuario nunca dibuja

Latitud/longitud quedan `null` (comportamiento actual del campo opcional). La columna Tiempo del panel ya muestra «Sin ubicación» y no se lanza petición meteo para esa parcela (spec `meteorologia-parcelas`). Ningún cambio adicional.

### D4. Flujo «Crear parcela» del mapa

No cambia. El modo «captura» es un modo nuevo y aparte (`modo === 'captura'`), activado solo por `?dibujar=1`; si el usuario pulsa «Crear parcela» desde la cabecera durante la captura, se abandona la captura y entra al flujo normal (el borrador caduca por TTL).

### D5. Borrador de formulario (preservar lo escrito)

Sin borrador, el viaje panel → mapa perdería nombre/cultivo/superficie/humedad/umbrales/notas escritos (el diálogo del panel se cierra al ocultarse: `useEffect(() => { if (!visible) setDialogo(null); })` en `Panel.jsx`). **Decisión: guardar el objeto `campos` completo del formulario en `sessionStorage` antes de navegar y restaurarlo al reabrir el diálogo correspondiente.**

## Contrato de datos/UI

### Nuevo módulo `src/datos/borrador.js`

Capa de datos (no lógica de UI), igual que `src/datos/meteo.js` usa `localStorage` sin DOM. Todo envuelto en `try/catch`: si `sessionStorage` está bloqueado, las funciones degradan a `null`/no-op sin lanzar.

```js
export const CLAVE_BORRADOR = 'agrimind:borrador-parcela:v1';
export const TTL_BORRADOR_MS = 60 * 60 * 1000; // 60 minutos

// Guarda { proposito: 'crear' | 'editar', parcelaId: string|null, campos, ts }.
// Sobrescribe cualquier borrador previo. No lanza.
export function guardarBorrador({ proposito, parcelaId, campos }) { ... }

// Devuelve `campos` y BORRA la entrada solo si hay borrador vigente
// (ts dentro del TTL) y coincide con { proposito, parcelaId }.
// Si está caducado lo purga y devuelve null; si no coincide, no lo consume.
export function consumirBorrador({ proposito, parcelaId }) { ... }

// Si hay borrador vigente, actualiza sus campos.latitud/longitud (lo usa
// el mapa al pulsar «Usar ubicación y volver»). Si no hay, no hace nada.
export function fijarUbicacionEnBorrador(latitud, longitud) { ... }

// Elimina la entrada. No lanza. Lo usa Panel al cambiar de sesión.
export function limpiarBorrador() { ... }
```

`campos` es el objeto de estado del formulario tal cual (`VACIO` + valores), con `latitud`/`longitud` como strings (el display de solo lectura y `leerCuerpo()` ya los consumen).

### `Mapa.jsx`

- Prop nueva: `dibujarSolicitado` (boolean). `App.jsx` la calcula como `ruta.nombre === 'mapa' && ruta.parametros.get('dibujar') === '1'`.
- Nuevo valor de `modo`: `'captura'`. Al cambiar `dibujarSolicitado` a `true`: `setModo('captura')`, `setTipoDibujo('poligono')`, geometría/color por defecto, aviso limpio. El effect existente de cambio de sesión (`cerrarModo`) ya lo limpia; añadir `limpiarBorrador()` en el effect de sesión de `Panel.jsx`.
- Con `modo === 'captura'`:
  - Se muestra la barra `mapa-dibujo` existente con Polígono/Rectángulo (mismo comportamiento que en creación) y dos botones: «Usar ubicación y volver» (habilitado solo con `esGeometriaValida(geometria)`) y «Cancelar» (vuelve al panel sin escribir).
  - NO se renderiza `DialogoParcela` (la condición actual `{modo && ...}` pasa a excluir `'captura'`).
  - La forma temporal punteada (effect de dibujo) también se pinta en captura (cambiar `modo === 'crear'` por `modo !== 'editar'` o equivalente).
  - El botón «Crear parcela» de la cabecera se deshabilita durante la captura.
- «Usar ubicación y volver»: `const centro = centroideDePolygon(geometria)` → `fijarUbicacionEnBorrador(centro.latitud, centro.longitud)` → `window.location.hash = '#/panel'`.
- Cancelar / cierre: `window.location.hash = '#/panel'` sin escribir (el borrador queda; lo caduca el TTL o lo consume el formulario correspondiente).
- **Bug 2:** línea ~408, `editando={modo === 'editar' ? parcelaSeleccionada : null}` → `parcela={modo === 'editar' ? parcelaSeleccionada : null}`. Nada más: `DialogoParcela` ya mapea `editando={parcela ?? null}` y el modo edición (título, botón «Guardar cambios», `actualizarParcela`) funciona al recibir la parcela.

### `FormularioParcela.jsx` (rama no-mapa)

- Sustituir el fieldset «Ubicación (opcional)» con inputs manuales por un fieldset de solo lectura:
  - Texto de estado: «Sin ubicación» si `campos.latitud`/`campos.longitud` vacíos; si no, «{latitud}, {longitud}» (usar el valor tal cual lo guarda el centroide, 6 decimales).
  - Botón `type="button"` «Dibujar parcela» (`btn secundario pequeno`): `guardarBorrador({ proposito: editando ? 'editar' : 'crear', parcelaId: editando?.id ?? null, campos })` → `window.location.hash = '#/mapa?dibujar=1'`.
  - Texto de ayuda: la ubicación es opcional, se obtiene del dibujo en el mapa y habilita la consulta del tiempo.
- Effect de sincronización existente (`[editando?.id, usoMapa]`):
  - Alta (`!editando`): tras `setCampos(camposIniciales(usoMapa))`, consumir borrador de propósito `'crear'` y mezclar (`{ ...camposIniciales(false), ...borrador }` si hay).
  - Edición (`editando`): tras sincronizar desde `editando`, consumir borrador de propósito `'editar'` y `parcelaId` coincidente; si llega, sobrescribir solo `campos.latitud`/`campos.longitud`.
- `leerCuerpo()` y `guardar()` NO cambian: ya leen `campos.latitud`/`campos.longitud` y los envían como `null` cuando están vacíos.
- La rama `modoMapa` no se toca.

### `Panel.jsx`

- En el effect existente de cambio de sesión (`[sesion?.user?.id]`), añadir `limpiarBorrador()` para que una cuenta no vea el borrador de otra.
- El resto no cambia: el consumo del borrador vive en `FormularioParcela`.

### Estilos

Probablemente ninguno: reutilizar `.grupo`, `.fila`, `.ayuda`, `.btn secundario pequeno`. Si hiciera falta alinear el display de solo lectura, un ajuste mínimo en `src/estilos/` (dominio parcelas); no crear parcial nuevo salvo estricta necesidad.

## Riesgos y mitigaciones

- **Borrador huérfano** (usuario abandona la captura): TTL 60 min + purga al cambiar de sesión + consumo selectivo por propósito/parcelaId.
- **`sessionStorage` bloqueado** (modo privado estricto): todas las funciones degradan sin lanzar; el botón «Dibujar parcela» sigue navegando y el flujo del mapa funciona; solo se pierde la preservación del formulario.
- **Duplicación residual del bug 2:** la corrección es de una línea; el tester verifica que editar desde el mapa no aumenta el nº de parcelas y que el diálogo muestra «Editar {nombre}» / «Guardar cambios».
- **Regresión del flujo de creación del mapa:** el modo «captura» debe quedar excluido de las condiciones que renderizan `DialogoParcela`; el tester cubre ambos flujos.

## Decisiones pendientes (para el usuario en Plannotator)

1. ¿Confirmar que la ubicación de solo lectura + «Dibujar parcela» aplica también al formulario de **edición** del panel (D2), o solo al de creación?
2. ¿Confirmar que solo se transfiere latitud/longitud (centro del dibujo) y no la geometría completa (la parcela creada desde el panel no se pintará como forma en el mapa)? Alternativa: transferir también la geometría para que aparezca en el mapa (amplía el alcance: `leerCuerpo()` no-mapa enviaría `geometria`).
3. ¿Confirmar el mecanismo A (sessionStorage + `?dibujar=1`) frente a coordenadas en el hash o estado compartido?