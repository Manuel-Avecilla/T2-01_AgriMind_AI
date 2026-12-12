# Tareas: fix-dibujo-parcela-panel-mapa

## 1. Datos / borrador
- [x] 1.1 [frontend] Extender `src/datos/borrador.js`: permitir guardar y leer `geometria` (GeoJSON Polygon o null) en la entrada vigente, manteniendo TTL 60 min y degradación si `sessionStorage` está bloqueado. Añadir función no destructiva para obtener el borrador vigente (ej. `leerBorradorVigente()`) que no lo elimine.
- [x] 1.2 [frontend] Ajustar `consumirBorrador` (o API derivada) para que, al coincidir propósito y `parcelaId`, devuelva también `geometria` (o un objeto `{ campos, geometria }`) sin romper compatibilidad con entradas antiguas sin `geometria`.

## 2. Mapa (captura y edición de vértices)
- [x] 2.1 [frontend] En `src/componentes/vistas/Mapa.jsx`, en modo captura (`usarUbicacionYVolver`), guardar en el borrador vigente la `geometria` completa además del centroide (lat/lon 6 decimales) usando la API de `borrador.js`.
- [x] 2.2 [frontend] En `src/componentes/vistas/Mapa.jsx`, enganchar handlers de edición de vértices a cada feature layer en `onEachFeature`: escuchar `pm:edit`, `pm:update`, `pm:dragend`, `pm:markerdragend`; si `modo === 'editar'` y `layer.parcelaId === seleccionadaId`, extraer `toGeoJSON().geometry`, validar con `esGeometriaValida` y llamar a `apiRef.current.onGeometria(...)`. Mantener guard existente y no interferir con creación/captura.
- [x] 2.3 [frontend] Verificar que el redibujado y la activación de `pm.enable()` sobre la capa seleccionada siguen funcionando tras añadir listeners en capas (sin duplicados problemáticos).

## 3. Panel y reapertura del formulario
- [x] 3.1 [frontend] En `src/componentes/vistas/Panel.jsx`, usar la lectura no destructiva del borrador vigente para reabrir automáticamente el diálogo al volver al panel (`visible === true`) cuando exista borrador válido: `proposito === 'crear'` → diálogo `crear`; `proposito === 'editar'` → diálogo `editar` con `parcelaId` del borrador. Evitar bucles y respetar que `FormularioParcela` consume el borrador al montar.
- [x] 3.2 [frontend] Ajustar comportamiento al cerrar diálogo (cancelar en formulario): no limpiar automáticamente el borrador vigente salvo cambio de sesión (mantener TTL). Confirmar que “Cancelar” en captura del mapa lleva a panel y el diálogo se reabre con campos preservados cuando aplique.

## 4. FormularioParcela (panel)
- [x] 4.1 [frontend] En `src/componentes/parcelas/FormularioParcela.jsx`, adaptar consumo del borrador para obtener también `geometria` (si existe). En alta: si hay geometría válida del borrador, incluirla en el payload al guardar (`geometria`, y calcular `latitud`/`longitud` desde centroide). En edición: si hay geometría nueva del borrador, reemplazar y recalcular centroide; si no hay geometría nueva, conservar `editando.geometria` y no alterar coordenadas salvo comportamiento previo.
- [x] 4.2 [frontend] Mantener regla: en modo panel (`usoMapa=false`) no enviar `geometria` al crear/editar cuando no proviene del borrador de captura (comportamiento actual para ubicaciones manuales previas ya no aplica, pero no debe romperse). Asegurar que parcelas sin dibujo siguen guardándose con `latitud`/`longitud` `null` cuando corresponda.

## 4b. Ajustes de cierre (post-plan)
- [x] 4b.1 [frontend] En la rama de edición del `useEffect` de `FormularioParcela.jsx`, mezclar todos los campos del borrador sobre `base` conservando el `id` de la parcela editada (no solo lat/lon).
- [x] 4b.2 [frontend] En `alEditarCapa` de `Mapa.jsx`, descartar geometrías idénticas a la actual con `mismoGeoJSON` para evitar actualizaciones/redraw redundantes por eventos duplicados de Geoman.

## 5. Verificación y documentación
- [x] 5.1 [usuario] Prueba manual guiada (sin agente `tester`): ejecutar `plan-pruebas.md` y verificar los escenarios del delta `formulario-parcelas`: crear con dibujo desde panel, editar con dibujo desde panel, volver del mapa y reapertura del formulario, cancelar captura, editar vértices en mapa y guardar, no regresión de parcelas sin dibujo.
- [x] 5.2 [planificador] Tras implementación (frontend), preparar plan de pruebas manual detallado (`plan-pruebas.md`) y enviarlo a Plannotator para aprobación del usuario. Aprobación sin comentarios = correcto; rechazo con comentarios → analizar fallos, proponer nuevo plan y reenviar a frontend si aplica.

## 6. Validación OpenSpec
- [x] 6.1 [planificador] Ejecutar `openspec validate fix-dibujo-parcela-panel-mapa --strict` y corregir errores hasta pasar.