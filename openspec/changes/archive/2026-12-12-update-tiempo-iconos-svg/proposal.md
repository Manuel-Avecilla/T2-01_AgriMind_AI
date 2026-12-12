# Proposal

## Why

La funcionalidad meteorológica recién archivada muestra el estado del tiempo con emojis (☀️ 🌧️ ❓ …) pintados como texto y la columna de la tabla se titula «Meteo». Los emojis dependen del sistema y del navegador (renderizado inconsistente, color fono del emoji no integrable con los tokens), y el usuario pidió que en este contexto no se utilicen emojis y que la columna se llame «Tiempo».

## What Changes

- La cabecera de la columna de la tabla del panel pasa de «Meteo» a «Tiempo» (texto visible `<th>` y `data-label` de la vista móvil de fichas).
- Se crea un componente nuevo `IconoClima` (SVG inline, minimalista, `stroke="currentColor"`, tamaño `1em`, `aria-hidden="true"`) que mapea código WMO → icono, incluidos los códigos desconocidos.
- Se sustituyen todos los emojis del contexto meteorológico por los SVG del componente: celda de la tabla (`ListaParcelas.jsx`), `EtiquetaTiempo` e icono «Ahora» (`DialogoMeteo.jsx`) y el emoji 💧 de la lista de 7 días.
- Se elimina el campo `icono` (emoji) del catálogo `CODIGOS_WMO` y del fallback `DESCONOCIDO` en `src/utilidades/meteo.js`; el módulo puro sigue devolviendo `{ etiqueta, lluvia, nieve, tormenta }` y la presentación (icono) vive solo en el componente.
- Ajuste menor de estilos en `src/estilos/meteo.css` para alinear/escalar los SVG con la tipografía existente.
- **BREAKING**: ninguna. No hay cambios de esquema, RLS, triggers, ni dependencias. El título del diálogo («Meteo de {nombre}») NO cambia en este cambio (queda como duda abierta para el usuario).

## Capabilities

### New Capabilities

- Ninguna.

### Modified Capabilities

- `meteorologia-parcelas`: RENAMED del requisito «Columna Meteo en la tabla de parcelas» → «Columna Tiempo en la tabla de parcelas» (texto visible observable) y ADDED del requisito «Iconos SVG de código meteorológico».
- `avisos-meteo`: sin delta; ningún requisito menciona emojis ni el texto de la columna.

## Impact

- **Componentes:** `src/componentes/parcelas/IconoClima.jsx` (nuevo), `src/componentes/parcelas/ListaParcelas.jsx`, `src/componentes/parcelas/DialogoMeteo.jsx`.
- **Utilidades puras:** `src/utilidades/meteo.js` (solo retirar el campo `icono` y su comentario; sin cambios de lógica, umbrales ni firmas públicas salvo esa propiedad).
- **Estilos:** `src/estilos/meteo.css` (alineado de `.meteo-icono` / `.meteo-actual-icono` para SVG).
- **Sin cambios:** `supabase/schema.sql`, RLS, triggers, `src/datos/*`, `src/hooks/*`, configuración, dependencias, `README.md`/`AGENTS.md` (salvo nota mínima si el orquestador lo estima).
- **Agentes:** frontend (componente, tabla, diálogo, utilidades, estilos), tester (verificación build + escenarios), orquestador (documentación y archivo).