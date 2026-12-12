# Cambiar: corregir coherencia dibujo/ubicación entre panel y mapa

## Why

Hoy el dibujo de parcelas queda desincronizado entre el panel y el mapa: al crear o editar desde el panel, la geometría se pierde al navegar al mapa (solo se guarda el centroide en el borrador), el formulario del panel se cierra al volver del modo captura y da sensación de pérdida, y al editar vértices en el mapa no se persisten porque los eventos de edición de Leaflet-Geoman se emiten en las capas y no en el mapa. Además, el flujo debe ser coherente: lo que se edita en un lado debe reflejarse en el otro para atributos de dibujo y ubicación.

## What Changes

- Llevar la geometría (GeoJSON Polygon) completa en el borrador de captura (sessionStorage, TTL 60 min), junto con latitud/longitud y campos del formulario, para permitir persistir el dibujo al confirmar alta/edición desde el panel.
- Al volver del modo captura desde el panel, reabrir automáticamente el formulario (crear/editar) respetando el propósito y `parcelaId` del borrador, sin que el efecto de cierre por `visible` o la lógica actual oculte el diálogo.
- Al guardar desde el panel, si hay geometría válida en el borrador: enviar `geometria` a Supabase y calcular `latitud`/`longitud` como centroide (6 decimales); si no hay geometría, mantener comportamiento actual (ubicación nula o previa según el caso).
- En edición desde el panel, reemplazar geometría si el usuario dibuja una nueva; si no dibuja, conservar la geometría actual.
- En el mapa, enganchar handlers de edición de vértices a cada feature layer (`pm:edit`, `pm:update`, `pm:dragend`, `pm:markerdragend`) con guard de modo/selección, para que el estado y el guardado reflejen los movimientos de vértices.
- Actualizar la especificación `formulario-parcelas` (delta) para cubrir escenarios de creación/edición con dibujo desde panel, reapertura del formulario al volver del mapa, cancelación y guardado de edición de vértices en mapa.

## Impact

- **Specs afectadas:** `openspec/specs/formulario-parcelas/` (delta en `fix-dibujo-parcela-panel-mapa/specs/formulario-parcelas/spec.md`).
- **Código afectado (rutas reales):**
  - `src/datos/borrador.js` (añadir soporte de `geometria`, posible lectura no destructiva/vigente para reabrir formulario).
  - `src/componentes/parcelas/FormularioParcela.jsx` (guardar/consumir geometría del borrador, calcular centroide al guardar en panel, flujos de alta/edición).
  - `src/componentes/vistas/Panel.jsx` (reabrir diálogo al volver del modo captura según borrador vigente, sin cerrar indebidamente).
  - `src/componentes/vistas/Mapa.jsx` (guardar geometría en borrador al capturar, enganchar eventos de edición a capas, actualizar estado al mover vértices).
- **Posible ajuste:** `src/utilidades/geometria.js` solo si se requiere helper (no obligatorio).
- **Agentes implicados:** `frontend` (implementación), `tester` (verificación manual guiada). El planificador prepara el plan de pruebas manual tras implementación (tarea final de este cambio).
- **No se toca:** `supabase/schema.sql`, RLS, triggers, CSV, dependencias.