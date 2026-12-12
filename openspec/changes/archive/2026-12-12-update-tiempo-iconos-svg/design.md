# Design

## Context

- El cambio recién archivado `add-avisos-meteo-open-meteo` dejó: `src/utilidades/meteo.js` (puro: catálogo `CODIGOS_WMO` con campo `icono` emoji, `describirCodigoTiempo`, umbrales y avisos), `src/datos/meteo.js`, `src/hooks/useMeteo.js`, `ListaParcelas.jsx` (columna «Meteo») y `DialogoMeteo.jsx` (secciones Ahora / 24 h / 7 días).
- Consumo actual del campo `icono` (verificado con grep en todo `src/`): solo `ListaParcelas.jsx` (celda de la tabla, línea del `<span className="meteo-icono">`) y `DialogoMeteo.jsx` (`EtiquetaTiempo` y bloque «Ahora»). No hay otros consumidores del emoji, ni en `src/datos/`, ni en hooks, ni en CSV.
- Emojis del contexto meteorológico localizados: los 10 del catálogo en `src/utilidades/meteo.js` (☀️ 🌤️ ⛅ ☁️ 🌫️ 🌦️ 🌧️ 🌨️ ⛈️ ❓) y un 💧 suelto en `DialogoMeteo.jsx` (probabilidad de lluvia de la lista de 7 días). El resto de símbolos de la app (°, ©, ×, ⋮, +) no son emojis meteorológicos y quedan fuera.
- Estilos existentes: `.meteo-icono { @apply text-base leading-none; }` y `.meteo-actual-icono { @apply text-3xl leading-none; }` en `src/estilos/meteo.css`; los emojis escalaban con la fuente. Los SVG deben integrarse igual.
- Specs principales: `openspec/specs/meteorologia-parcelas/spec.md` tiene el requisito «Columna Meteo en la tabla de parcelas» (nombre y cuerpo mencionan «Meteo»); `openspec/specs/avisos-meteo/spec.md` no menciona emojis ni el texto de la columna.

## Goals / Non-Goals

**Goals:**

- Cabecera de columna «Tiempo» (y `data-label` móvil coherente).
- Cero emojis en la UI meteorológica: iconos SVG inline, minimalistas, consistentes con la tipografía y los tokens.
- Mantener la separación de capas: `src/utilidades/meteo.js` sigue puro (datos: `etiqueta`, `lluvia`, `nieve`, `tormenta`); la presentación del icono vive en un componente.
- Accesibilidad intacta: el botón de la celda conserva su `aria-label` descriptivo; los SVG son decorativos (`aria-hidden="true"`).
- Sin dependencias nuevas, sin tocar Supabase ni esquemas.

**Non-Goals:**

- No cambia el título del diálogo («Meteo de {nombre}») ni otros textos con «Meteo» (duda abierta para el usuario; si se aprueba, sería un ajuste mínimo adicional).
- No rediseña la celda ni el diálogo; solo el icono y la cabecera.
- No introduce un sistema de iconos global ni sustituye los símbolos no meteorológicos de la app.
- No modifica lógica de avisos, umbrales, caché ni petición a Open-Meteo.

## Decisions

### 1. Un único componente `IconoClima` en `src/componentes/parcelas/`

Se crea `src/componentes/parcelas/IconoClima.jsx`: componente funcional que recibe `{ codigo, className }` y pinta el SVG correspondiente.

- **Por qué en `src/componentes/parcelas/`:** los dos únicos consumidores (`ListaParcelas.jsx` y `DialogoMeteo.jsx`) viven ahí; no contamina las piezas compartidas de `src/componentes/` raíz ni rompe la regla de capas (componentes React en `componentes/`, lógica pura en `utilidades/`).
- **Alternativas descartadas:**
  - Módulo de paths SVG en `src/utilidades/`: mezclaría presentación en la capa pura (aunque sea solo strings) y obligaría a cada consumidor a montar su propio `<svg>`.
  - Asset `.svg` en `public/` con `<img>`: no hereda `currentColor` ni escala con la fuente; peor accesibilidad y más peticiones.
  - Librería de iconos: prohibido por la restricción de no añadir dependencias.

### 2. Contrato SVG común

- `viewBox="0 0 24 24"`, `width="1em" height="1em"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `aria-hidden="true"` y `focusable="false"`.
- Al medir `1em`, el icono escala con `.meteo-icono` (text-base) y `.meteo-actual-icono` (text-3xl) sin reglas nuevas de tamaño; el color hereda del texto (`currentColor`), integrándose con los tokens existentes.
- Trazo simple y geométrico (círculos, líneas, gotas): mismo lenguaje visual que el resto de la app.

### 3. Mapeo código WMO → icono

| Código(s) WMO | Icono | Descripción |
|---|---|---|
| 0 | `sol` | círculo + rayos |
| 1 | `sol-nube-pequeña` | sol con nube pequeña |
| 2 | `sol-nube` | sol + nube |
| 3 | `nube` | nube |
| 45, 48 | `niebla` | nube con líneas horizontales |
| 51–57 | `llovizna` | nube con gotas pequeñas (puntos) |
| 61–67 | `lluvia` | nube con gotas |
| 71–77, 85, 86 | `nieve` | nube con copos (asteriscos simples) |
| 80–82 | `chubascos` | nube con gotas inclinadas/gruesas |
| 95–99 | `tormenta` | nube con rayo |
| desconocido / null / NaN | `desconocido` | círculo con signo de interrogación |
| (lista 7 días) | `gota` | gota única para 💧 de `DialogoMeteo` |

- El mapeo vive como objeto congelado dentro de `IconoClima.jsx` (clave → JSX del trazado). `describirCodigoTiempo` sigue siendo la fuente de la etiqueta y de los flags; `IconoClima` solo necesita el número de código.
- Códigos no listados → `desconocido`, sin lanzar (mismo criterio tolerante que `describirCodigoTiempo`).

### 4. Eliminación del campo `icono` de `src/utilidades/meteo.js`

- Se retira `icono` de las 28 entradas de `CODIGOS_WMO` y de `DESCONOCIDO`, y se actualiza el comentario de las líneas 20–21. El resto del módulo (umbrales, ventana 24 h, avisos, `evaluarRiegoConMeteo`) no se toca.
- **Por qué eliminarlo y no dejarlo:** grep confirma que los únicos consumidores son los dos componentes que pasan a usar `IconoClima`; dejar un emoji muerto en la capa pura sería código muerto engañoso y contradice «no emojis» en este contexto.
- Contrato resultante de `describirCodigoTiempo(codigo)`: `{ etiqueta, lluvia, nieve, tormenta }`. Ninguna spec exige el campo `icono`, así que no hay delta en `avisos-meteo`.

### 5. Textos observables

- `ListaParcelas.jsx`: `<th className="num">Meteo</th>` → `<th className="num">Tiempo</th>` y `data-label="Meteo"` → `data-label="Tiempo"` (la vista móvil de fichas usa `data-label`).
- El `aria-label` del botón de la celda («Ver previsión de {nombre}: …») no cambia.
- El título del diálogo `Meteo de ${parcela.nombre}` queda igual (duda abierta).

### 6. Estilos

- En `src/estilos/meteo.css` solo se añade lo necesario para que el SVG quede alineado con el texto en la celda y en el bloque «Ahora» (p. ej. `.meteo-icono svg, .meteo-actual-icono svg { display: inline-block; vertical-align: -0.125em; }` o equivalente con Tailwind en el propio componente si resulta más limpio). Se mantiene el orden de importación de `styles.css`.

## Contrato de datos y UI

```js
// src/utilidades/meteo.js (puro; único cambio: se elimina el campo `icono`)
export function describirCodigoTiempo(codigo) {
  // ANTES: { etiqueta: string, icono: string, lluvia, nieve, tormenta }
  // DESPUÉS: { etiqueta: string, lluvia: boolean, nieve: boolean, tormenta: boolean }
}
// Resto de exports (UMBRALES_METEO, resumirProximas24h, evaluarMeteo,
// evaluarRiegoConMeteo) sin cambios de firma ni comportamiento.
```

```jsx
// src/componentes/parcelas/IconoClima.jsx (nuevo)
export function IconoClima({ codigo, className }) {
  // -> <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"
  //      focusable="false" fill="none" stroke="currentColor" ...>…</svg>
  // codigo null/NaN/desconocido -> icono `desconocido`; nunca lanza.
}
```

- `ListaParcelas.jsx`: la celda sustituye `<span className="meteo-icono">{descripcion.icono}</span>` por `<span className="meteo-icono"><IconoClima codigo={…} /></span>`; cabecera y `data-label` a «Tiempo».
- `DialogoMeteo.jsx`: `EtiquetaTiempo` y el bloque «Ahora» usan `<IconoClima>`; el 💧 de la lista de 7 días se sustituye por un SVG `gota` (exportado por el mismo módulo o como variante de `IconoClima`).
- No cambian las props de `ListaParcelas`, `DialogoMeteo` ni `Panel.jsx`.

## Risks / Trade-offs

- **Renombre «Meteo» → «Tiempo» en specs**: el requisito principal se renombra vía delta RENAMED; si el usuario prefiere mantener el título del diálogo «Meteo de {nombre}», queda la incoherencia aceptada (duda abierta explícita en el plan).
- **Eliminar `icono` del contrato**: cualquier consumidor futuro que espere el emoji will fallar en revisión de código; se prefiere a código muerto. Grep confirma hoy cero otros consumidores.
- **SVG manuales**: riesgo de trazados inconsistentes; se mitigó con un contrato único (viewBox, trazo, currentColor, 1em) y verificación visual por el tester a 360 px y escritorio.
- **Accesibilidad**: los SVG son decorativos y siempre acompañan de texto/aria-label; no se elimina ningún texto accesible.
- **Sin tests automatizados**: verificación con `pnpm build`, grep de emojis ausentes y smoke manual.

## Migration Plan

- Sin migración de datos ni de esquema. Despliegue estático normal.
- Rollback: revertir el commit del cambio (componente nuevo, dos componentes, utilidades y css). No hay datos persistidos afectados.