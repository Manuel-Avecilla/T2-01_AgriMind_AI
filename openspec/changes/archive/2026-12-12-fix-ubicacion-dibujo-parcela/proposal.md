# Proposal

## Why

Dos bugs del formulario de parcelas:

1. **Ubicación manual innecesaria en el panel.** El formulario de alta/edición del panel (`FormularioParcela`, rama no-mapa) pide latitud y longitud a mano. La app ya tiene un mapa con dibujo (Geoman) que calcula la ubicación por centroide; pedir coordenadas manuales es redundante, propenso a errores y rompe la coherencia con el flujo del mapa.
2. **Duplicar parcela al editar desde el mapa.** `Mapa.jsx` pasa `editando={...}` a `DialogoParcela`, pero el componente solo acepta la prop `parcela`. Al no coincidir el nombre, `editando` queda `null` en `FormularioParcela`, el formulario entra en modo creación y «Editar parcela» desde el mapa **crea una parcela nueva encima de la vieja** en vez de actualizarla.

## What Changes

- **Bug 2 (corrección mínima):** alinear props en `Mapa.jsx` (`editando={...}` → `parcela={...}`). Con la prop alineada, `DialogoParcela` recibe la parcela, `FormularioParcela` entra en modo edición (título «Editar {nombre}», botón «Guardar cambios») y se llama a `actualizarParcela` en vez de `crearParcela`. No se refuerza nada más: el modo edición ya está implementado y depende solo de recibir `editando` no nulo.
- **Bug 1 (cambio de UX):** en la rama no-mapa de `FormularioParcela` (alta y edición desde el panel) se sustituye el fieldset «Ubicación (opcional)» con inputs de latitud/longitud por:
  - Display de ubicación **solo lectura** («Sin ubicación» o las coordenadas actuales).
  - Botón opcional **«Dibujar parcela»** que guarda un borrador del formulario en `sessionStorage`, navega a `#/mapa?dibujar=1` y vuelve al panel con la ubicación escrita desde el centro del dibujo.
- **Nuevo módulo `src/datos/borrador.js`:** persistencia del borrador en `sessionStorage` (clave `agrimind:borrador-parcela:v1`, TTL 60 min, tolerante a bloqueos), siguiendo el precedente de la caché `agrimind:meteo:v1` en `src/datos/meteo.js`.
- **Nuevo modo «captura» en `Mapa.jsx`:** activado solo por `#/mapa?dibujar=1` (prop nueva en `App.jsx`). Muestra las herramientas de dibujo existentes, un aviso de contexto y un botón «Usar ubicación y volver» habilitado solo con geometría válida; al pulsarlo escribe el centroide en el borrador y vuelve a `#/panel`. El flujo propio «Crear parcela» del mapa **no cambia**.
- **BREAKING**: ninguna. Sin cambios de esquema, RLS, triggers, `supabase/schema.sql`, CSV ni dependencias. La ubicación sigue siendo opcional (latitud/longitud null cuando el usuario nunca dibuja).

## Capabilities

### New Capabilities

- `formulario-parcelas`: ubicación de parcelas derivada del dibujo, captura de ubicación desde el panel y no-duplicación al editar desde el mapa.

### Modified Capabilities

- Ninguna. `meteorologia-parcelas` ya cubre el estado «Sin ubicación» (no hay petición meteo sin coordenadas), que es exactamente lo que ocurre si el usuario nunca dibuja.

## Impact

- **Componentes:** `src/componentes/vistas/Mapa.jsx` (prop `editando`→`parcela`; modo «captura»), `src/componentes/vistas/App.jsx` (pasa `dibujarSolicitado` a `Mapa`), `src/componentes/vistas/Panel.jsx` (limpiar borrador al cambiar de sesión), `src/componentes/parcelas/FormularioParcela.jsx` (rama no-mapa: ubicación solo lectura + botón «Dibujar parcela» + consumo de borrador).
- **Nuevo módulo:** `src/datos/borrador.js` (sessionStorage; capa de datos, no lógica de UI).
- **Sin cambios:** `src/componentes/parcelas/DialogoParcela.jsx` (no necesita cambios: la corrección es alinear quien pasa la prop), `supabase/schema.sql`, RLS, triggers, índice único parcial, CSV, `src/utilidades/geometria.js`, `src/hooks/useRuta.js` (ya parsea query params), dependencias.
- **Agentes:** frontend (todo el cambio), tester (build + escenarios manuales con `tester@gmail.com`), orquestador (documentación mínima y archivo).