# Design

## Context

- El panel se compone en `src/componentes/vistas/Panel.jsx`; `usePanel` carga parcelas y alertas con `Promise.allSettled` y descarta respuestas obsoletas con `generacionRef`. La tabla vive en `src/componentes/parcelas/ListaParcelas.jsx` y ya recibe `latitud`/`longitud` en cada parcela.
- No hay servidor propio ni endpoints `/api/*`: la app es estática en Vercel y habla directamente con Supabase desde el navegador. Open-Meteo es una API pública sin clave y con CORS abierto (`Access-Control-Allow-Origin: *`), por lo que se puede consultar desde el cliente.
- `evaluarParcela(humedad, prevision, umbrales)` en `src/utilidades/alertas.js` ya acepta `prevision.probabilidadLluvia24h` y cambia el mensaje cuando la probabilidad es ≥ 60 %. Hoy no hay ninguna integración que rellene ese dato.
- La tabla `parcelas` ya tiene `latitud numeric(9,6)` y `longitud numeric(9,6)`, ambas opcionales. No hace falta cambiar el esquema.
- Open-Meteo no ofrece alertas oficiales (Meteoalarm/AEMET): los avisos de esta funcionalidad son derivados y orientativos, con umbrales explícitos del proyecto.
- Documentación consultada (diciembre de 2026):
  - Variables `current`, `hourly` y `daily`; `timezone=auto`; `forecast_days` de 0 a 16; múltiples coordenadas separadas por comas; `location_id` para identificar cada localización; respuesta en lista cuando hay varias coordenadas.
  - Unidades por defecto: °C, km/h, mm, %, índice UV y m³/m³ para humedad del suelo.
  - Plan gratuito: uso no comercial, menos de 10.000 peticiones/día, 5.000/hora y 600/minuto. Una petición con más de 10 variables o más de 2 semanas puede contar como varias llamadas. Proveedores con IP compartida (Vercel, Netlify, etc.) pueden verse limitados antes.
  - Licencia CC BY 4.0 y atribución obligatoria junto a los datos: enlace a `https://open-meteo.com/` (por ejemplo, «Weather data by Open-Meteo.com»).
  - La API acepta hoy `soil_moisture_0_to_7cm` y `soil_temperature_0_to_7cm`, pero no aparecen en la documentación vigente; se usan los nombres documentados `soil_moisture_0_to_1cm` y `soil_temperature_0cm`.

## Goals / Non-Goals

**Goals:**

- Mostrar por parcela un resumen meteorológico útil en el panel, sin salir de la vista.
- Ofrecer un detalle con tiempo actual, próximas 24 h, 7 días, suelo, avisos y recomendaciones.
- Evitar N peticiones por parcela: deduplicar, redondear, agrupar y cachear.
- Mantener el panel operativo si Open-Meteo falla o tarda.
- Integrar la probabilidad de lluvia en la recomendación de riego existente sin cambiar el estado persistido.
- Cumplir atribución, privacidad y accesibilidad.

**Non-Goals:**

- No se añaden alertas oficiales ni se sustituye a Meteoalarm/AEMET.
- No se modifica el mapa ni se añade una vista meteorológica global.
- No se guardan previsiones en Supabase ni se crean tablas, RLS, triggers o RPC.
- No se añaden dependencias, claves ni variables de entorno.
- No se modifican las reglas del trigger `on_lectura_inserted` ni el estado `parcela.estado` que calcula la base de datos.

## Decisions

### 1. Consulta directa desde el navegador, sin proxy

Se usa `fetch` contra `https://api.open-meteo.com/v1/forecast`. Alternativas descartadas: un proxy/Edge Function (añade infraestructura y secretos innecesarios) y datos de ejemplo (no cumplen el objetivo). La API es pública, no requiere clave y permite CORS. No se envía `apikey`, `service_role`, `user_id` ni el nombre de la parcela; solo latitud y longitud.

### 2. UX: columna compacta + diálogo de detalle

La opción recomendada es una columna **Meteo** en la tabla existente, con icono, temperatura actual y probabilidad máxima de lluvia en 24 h. La celda es un botón que abre `DialogoMeteo` para esa parcela, reutilizando el patrón de `DialogoMedir`/`DialogoHistorial`/`DialogoParcela` y el componente base `Dialogo`.

- **Por qué:** asocia el tiempo a cada parcela sin añadir una sección separada que obligue a cruzar datos; ocupa poco espacio y funciona en la vista de fichas móvil.
- **Alternativas descartadas:** una sección independiente con selector (más vertical, separa el tiempo de la parcela) y mostrar solo en el mapa (el usuario pidió el panel; el mapa tiene otra interacción).
- La celda muestra «Sin ubicación» si faltan coordenadas, un estado de carga mientras llega la previsión y «No disponible» si falla; nunca rompe la fila.

### 3. Separación de capas

- `src/utilidades/meteo.js`: funciones puras, sin `fetch`, Supabase ni DOM. Contiene el catálogo WMO, los umbrales, el resumen de 24 h, `evaluarMeteo` y `evaluarRiegoConMeteo`.
- `src/datos/meteo.js`: acceso a Open-Meteo, construcción de URL, deduplicación, troceado, normalización y caché. Puede importar las funciones puras para enriquecer la respuesta, pero no contiene reglas de negocio duplicadas.
- `src/hooks/useMeteo.js`: estado React, carga al mostrarse el panel, descarte de respuestas obsoletas con `generacionRef` y recarga manual.
- `DialogoMeteo.jsx` y `ListaParcelas.jsx`: presentación; no construyen URLs ni calculan umbrales.

### 4. Petición por lotes, deduplicada y troceada

- Se redondea cada coordenada a 3 decimales (~110 m) para agrupar parcelas cercanas y aumentar aciertos de caché. Open-Meteo ya ajusta la coordenada a su celda; no se pierde precisión útil.
- Se deduplica por `claveCoordenada(lat, lon)`. Cada coordenada única recibe un `location_id` numérico; la respuesta se mapea de vuelta a todas las parcelas con esa clave.
- Se envía una petición con listas separadas por comas. Si hay más de 50 coordenadas únicas, se trocea en peticiones sucesivas (`Promise.allSettled`) para limitar la longitud de la URL y el impacto de un fallo.
- Se usa `timezone=auto`, `forecast_days=7` y las unidades por defecto (métricas). No se hace *polling*: la caché de 20 minutos evita peticiones repetidas.

Ejemplo de consulta (una parcela):

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=40.4168
  &longitude=-3.7038
  &current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,is_day
  &hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,uv_index,soil_moisture_0_to_1cm,soil_temperature_0cm
  &daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset,et0_fao_evapotranspiration
  &timezone=auto
  &forecast_days=7
```

Con varias parcelas se añaden `latitude=lat1,lat2,...`, `longitude=lon1,lon2,...` y `location_id=1,2,...`.

### 5. Caché de 20 minutos en memoria y localStorage

- Clave versionada `agrimind:meteo:v1`; las entradas se guardan por `claveCoordenada` con `{ actualizadoEn, datos }`.
- TTL de 20 minutos. Si la entrada es fresca, no se hace petición. `forzar: true` (botón Reintentar o recarga manual) ignora la caché fresca.
- Si la petición falla y hay una entrada anterior, se devuelve como `cache-obsoleta` con la marca de tiempo; la UI avisa y permite reintentar. Si no hay caché, se devuelve el error.
- Los errores de `localStorage` (bloqueo, cuota, JSON corrupto) se ignoran y se sigue con la caché en memoria. La caché se purga de entradas con más de 7 días.
- Se cachea la respuesta normalizada, no la evaluación de avisos: si cambian los umbrales, se recalcula sin invalidar la caché.

### 6. Variables y contrato de la previsión

Se solicitan las variables que cubren actual, próximas 24 h, 7 días y suelo:

- `current`: `temperature_2m`, `relative_humidity_2m`, `apparent_temperature`, `precipitation`, `weather_code`, `wind_speed_10m`, `wind_gusts_10m`, `is_day`.
- `hourly`: `temperature_2m`, `precipitation_probability`, `precipitation`, `weather_code`, `wind_speed_10m`, `wind_gusts_10m`, `uv_index`, `soil_moisture_0_to_1cm`, `soil_temperature_0cm`.
- `daily`: `weather_code`, `temperature_2m_max`, `temperature_2m_min`, `precipitation_sum`, `precipitation_probability_max`, `wind_speed_10m_max`, `wind_gusts_10m_max`, `uv_index_max`, `sunrise`, `sunset`, `et0_fao_evapotranspiration`.

La respuesta se normaliza a:

```js
// PrevisionParcela
{
  coordenada: { lat: number, lon: number }, // coordenada solicitada (redondeada)
  timezone: string,
  actual: {
    hora: string,
    temperatura: number | null,
    sensacion: number | null,
    humedadRelativa: number | null,
    precipitacion: number | null,
    codigoTiempo: number | null,
    viento: number | null,
    rachas: number | null,
    esDia: boolean | null,
  },
  horario: Array<{
    hora: string,
    temperatura: number | null,
    probabilidadLluvia: number | null,
    precipitacion: number | null,
    codigoTiempo: number | null,
    viento: number | null,
    rachas: number | null,
    uv: number | null,
    humedadSuelo: number | null,
    temperaturaSuelo: number | null,
  }>,
  diario: Array<{
    fecha: string,
    codigoTiempo: number | null,
    temperaturaMax: number | null,
    temperaturaMin: number | null,
    precipitacion: number | null,
    probabilidadLluviaMax: number | null,
    vientoMax: number | null,
    rachasMax: number | null,
    uvMax: number | null,
    amanecer: string | null,
    atardecer: string | null,
    et0: number | null,
  }>,
  evaluacion: {
    probabilidadLluvia24h: number | null,
    lluviaPrevista24h: number | null,
    avisos: Array<{
      id: string,
      tipo: string,
      nivel: 'info' | 'aviso' | 'peligro',
      titulo: string,
      detalle: string,
      recomendacion: string,
    }>,
    recomendaciones: string[],
  },
}
```

`evaluacion` se calcula al leer la previsión (red o caché) con `evaluarMeteo`. La ventana de 24 h se ancla en `actual.hora` (truncada a la hora) y avanza 24 entradas ISO de `horario`; no se usa `new Date()` ni la zona horaria del navegador. La lluvia de 24 h es la suma de `precipitation` y la probabilidad es el máximo de `precipitation_probability` en esa ventana.

### 7. Avisos y recomendaciones derivados

`evaluarMeteo(prevision)` aplica estos umbrales, en este orden, sobre la ventana de 24 h y el día actual (`diario[0]`):

| Aviso | Condición | Nivel | Recomendación |
|---|---|---|---|
| Lluvia intensa | `lluvia24h >= 20 mm`; `>= 40 mm` | aviso; peligro | Revisar drenaje y posponer tratamientos |
| Tormenta | código WMO 95; 96/97/99 | aviso; peligro | Asegurar material y no trabajar al aire libre |
| Viento | `rachasMax24h >= 60 km/h`; `>= 90` | aviso; peligro | Asegurar estructuras y proteger cultivos |
| Helada | `tempMin >= 0 °C`; `<= -3 °C` | aviso; peligro | Proteger cultivos sensibles y revisar riego |
| Calor | `tempMax >= 35 °C`; `>= 40 °C` | aviso; peligro | Regar a primera/última hora y sombrear si procede |
| UV alto | `uvMax >= 8`; `>= 11` | aviso; peligro | Evitar labores al mediodía y proteger la piel |
| Demanda hídrica | `et0 >= 5 mm` y `lluviaDia < 1 mm` | aviso | Revisar el riego y el acolchado |
| Nieve | códigos 71, 73, 75, 77, 85, 86 | info | Proteger cultivos y revisar accesos |
| Niebla | códigos 45, 48 | info | Extremar precauciones en tratamientos |
| Lluvia útil | `probabilidad24h >= 60 %` y `lluvia24h >= 5 mm` | info | Retrasar el riego previsto |

Los niveles se representan con los tokens existentes: `info` en esmeralda, `aviso` en amarillo y `peligro` en rojo. Las recomendaciones se deduplican y se muestran en español. Los umbrales viven en `UMBRALES_METEO` (objeto congelado) para poder ajustarlos y verificarlos.

### 8. Integración con `evaluarParcela`

`evaluarRiegoConMeteo(parcela, prevision)` llama a `evaluarParcela(parcela.humedad_suelo, { probabilidadLluvia24h }, umbralesDeParcela(parcela))` y devuelve el mismo objeto que ya usa la UI. No se cambia la firma ni la pureza de `evaluarParcela`. El estado persistido de la parcela (`parcelas.estado`) y las alertas de la base de datos no se tocan: la previsión solo mejora el texto de recomendación que se muestra en el panel/diálogo. Si no hay humedad o no hay previsión, se conserva el comportamiento actual.

### 9. Estados, accesibilidad y atribución

- La celda Meteo usa un `<button>` con `aria-label` completo («Ver previsión de {nombre}: {temperatura} °C, {probabilidad} % de lluvia en 24 h, {n} avisos»). El icono lleva `aria-hidden="true"` y la información textual está visible.
- `DialogoMeteo` reutiliza `Dialogo` (foco, `showModal`, Escape y cierre) y añade un `aria-live="polite"` para carga/error/actualización.
- Atribución visible en el pie de la tabla y en el diálogo: «Datos meteorológicos de [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)», con `target="_blank"` y `rel="noopener noreferrer"`.
- Texto orientativo: «Previsión orientativa; no sustituye avisos meteorológicos oficiales».
- La vista de Privacidad actualiza la frase que hoy dice que las coordenadas no se envían a ningún servicio meteorológico.

### 10. Sin cambios de esquema ni secretos

No se modifica `supabase/schema.sql`, RLS, políticas, GRANTs, triggers, índices ni la vista `parcelas_con_umbrales`. No se añaden variables `VITE_*` ni claves. Las coordenadas ya están en `parcelas` y se leen con la sesión del usuario; la consulta a Open-Meteo no pasa por Supabase.

## Contrato de datos y UI

```js
// src/utilidades/meteo.js (puro: sin fetch, Supabase ni DOM)
export const UMBRALES_METEO = Object.freeze({ /* lluvia, rachas, helada, calor, uv, et0... */ });

export function describirCodigoTiempo(codigo) {
  // -> { etiqueta: string, icono: string, lluvia: boolean, nieve: boolean, tormenta: boolean }
}

export function resumirProximas24h(prevision) {
  // -> { horas: number, probabilidadLluviaMax: number|null, precipitacionTotal: number|null,
  //      rachasMax: number|null, uvMax: number|null }
}

export function evaluarMeteo(prevision) {
  // -> { probabilidadLluvia24h, lluviaPrevista24h, avisos: AvisoMeteo[], recomendaciones: string[] }
}

export function evaluarRiegoConMeteo(parcela, prevision) {
  // -> { estado, nivel, tipo, mensaje, causa } (mismo contrato que evaluarParcela)
}
```

```js
// src/datos/meteo.js (red + caché)
export const METEO_TTL_MS = 20 * 60 * 1000;
export const METEO_CACHE_KEY = 'agrimind:meteo:v1';
export const MAX_COORDENADAS_POR_PETICION = 50;

export function claveCoordenada(lat, lon) {
  // -> "lat,lon" redondeado a 3 decimales
}

export async function cargarMeteoParcelas(parcelas, { forzar = false, ahora = Date.now() } = {}) {
  // -> {
  //      porParcela: Record<parcelaId, PrevisionParcela>,
  //      actualizadoEn: number | null,
  //      origen: 'red' | 'cache' | 'mixta',
  //      errores: Array<{ mensaje: string, parcelaIds: string[] }>
  //    }
  // No lanza por fallos parciales; devuelve errores y las previsiones disponibles.
}
```

```js
// src/hooks/useMeteo.js
export function useMeteo({ parcelas, visible }) {
  // -> { porParcela, cargando, error, actualizadoEn, origen, recargar }
  // recargar({ forzar = true }) fuerza una actualización.
  // Solo carga si visible y hay parcelas con coordenadas.
  // Usa generacionRef para descartar respuestas obsoletas.
  // No depende de la identidad del array: usa una firma de id + latitud + longitud.
}
```

```jsx
// ListaParcelas: props nuevas
<ListaParcelas
  // ...props actuales
  meteoPorParcela={{}}
  meteoCargando={false}
  onMeteo={(parcela) => abrirDialogo(parcela, 'meteo')}
/>
// La celda lee meteoPorParcela[parcela.id].evaluacion.probabilidadLluvia24h
// y pinta temperatura, icono, probabilidad y nº de avisos.

// DialogoMeteo: props
<DialogoMeteo
  parcela={parcela}
  prevision={meteoPorParcela[parcela.id] ?? null}
  cargando={cargando}
  error={error}
  onReintentar={recargar}
  onCerrar={cerrarDialogo}
  onEditar={empezarEdicion} // para el estado sin ubicación
/>
```

- `Panel.jsx` añade `const meteo = useMeteo({ parcelas, visible });`, el tipo de diálogo `'meteo'` y pasa los props a la tabla y al diálogo.
- La celda y el diálogo no bloquean `cargando`, `errorParcelas` ni `errorAlertas`.
- No se usan endpoints `/api/*` ni se inventan campos de Supabase.

## Risks / Trade-offs

- **Límite del plan gratuito y IP compartida de Vercel** → caché de 20 min, consulta por lotes, sin polling y solo 7 días. Si el proyecto deja de ser no comercial, habrá que contratar un plan de Open-Meteo o cambiar de proveedor; se documenta en README/AGENTS.
- **Cambios o caídas de Open-Meteo** → normalización tolerante a campos ausentes, estados de error reintentables y el panel sigue operativo con los datos de Supabase.
- **Precisión orientativa** → se muestra el aviso «no sustituye avisos oficiales»; no se generan alertas persistentes ni se cambia el estado de la parcela.
- **Privacidad de coordenadas** → solo se envían latitud/longitud redondeadas; se actualiza la vista de Privacidad y no se envían nombre, `user_id` ni datos de cuenta.
- **Muchas parcelas** → deduplicación, troceado de 50 coordenadas y caché; si el panel crece mucho, se podría cargar solo lo visible en una iteración futura.
- **Zona horaria y cambio de hora** → la ventana de 24 h usa las horas ISO de la respuesta y `actual.hora`, no la hora del navegador.
- **Caché obsoleta** → se marca con la hora de actualización y se ofrece reintento; no se oculta que los datos pueden no ser actuales.
- **Accesibilidad de iconos** → los iconos siempre van acompañados de texto y `aria-label`; la tabla mantiene sus etiquetas `data-label` en móvil.
- **Sin suite de tests** → las funciones puras se verifican con un script Node temporal y la interfaz con smoke manual; `pnpm build` sigue siendo la verificación automática del proyecto.

## Migration Plan

- No hay migración de base de datos ni cambios de RLS/trigger. Es un despliegue estático normal.
- La caché se versiona (`v1`); si cambia el contrato, se incrementa la versión y las entradas antiguas se ignoran/purgan.
- Rollback: retirar la columna, el diálogo, el hook y la capa de datos; no hay datos persistidos que deshacer. Las previsiones no se guardan en Supabase.
- Orden de despliegue: utilidades puras → datos/caché → hook → UI/estilos → documentación. Verificación final con `pnpm build`, `openspec validate --strict` y smoke manual.

## Open Questions

Ninguna que cambie el alcance, las specs o las tareas. El nombre visual de la columna («Meteo») y los textos concretos pueden ajustarse en implementación sin alterar el contrato.
