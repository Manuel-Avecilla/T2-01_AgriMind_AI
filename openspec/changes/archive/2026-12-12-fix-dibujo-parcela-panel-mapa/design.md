# Diseño: coherencia dibujo/ubicación panel–mapa

## Contexto

- App sin backend propio; datos en Supabase (`parcelas.geometria` jsonb, Polygon). RLS y triggers intactos.
- Flujo actual: panel → `#/mapa?dibujar=1` guarda solo `campos` del formulario (sin geometría) y el mapa guarda solo lat/lon del centroide en borrador; al volver, `Panel` cierra el diálogo y el usuario debe reabrir «+» para ver el borrador. En mapa, la edición de vértices no persiste porque los eventos `pm:edit/update/dragend/markerdragend` se emiten en la capa, no en el mapa global (Leaflet-Geoman 2.20.8).
- Restricciones: no tocar SQL/RLS/triggers, no añadir dependencias, mantener `sessionStorage` + TTL 60 min, degradar si almacenamiento bloqueado.

## Objetivos / no objetivos

- **Objetivos:** persistir geometría dibujada desde el panel (alta/edición), reapertura automática del formulario al volver del modo captura, guardado correcto de vértices editados en el mapa, coherencia panel↔mapa para dibujo y ubicación.
- **No objetivos:** cambiar UX del flujo de creación en el mapa (excepto lo necesario para guardado), añadir soporte de MultiPolygon u otras formas, migraciones de esquema.

## Decisiones

### D1. Forma del borrador (extensión de `src/datos/borrador.js`)

- Extender la entrada guardada con un campo opcional `geometria` (GeoJSON Polygon o `null`).
- Mantener `proposito`, `parcelaId`, `campos` (incluye `latitud`/`longitud` como strings, compatibilidad), `ts`.
- Añadir función de lectura no destructiva (ej. `leerBorradorVigente()`) que devuelve la entrada vigente o `null` sin eliminarla; útil para que `Panel` decida si reabrir el diálogo al volver del mapa. Consumir (`consumirBorrador`) sigue siendo responsabilidad de `FormularioParcela` al montar, para no perder datos si el usuario cancela.
- `guardarBorrador` acepta `geometria` opcional; si no se pasa, se omite o se guarda `null` según implementación mínima (preferir `null` cuando no hay dibujo).
- `fijarUbicacionEnBorrador` puede seguir actualizando solo centroide; en modo captura desde mapa, también se debe guardar la `geometria` completa (nueva función o extensión). Propuesta: `guardarGeometriaCaptura({ geometria, latitud, longitud })` que actualiza la entrada vigente del contexto de captura, o extender `fijarUbicacionEnBorrador` para recibir también `geometria` opcional. Mantener nombres claros y en español en comentarios/vars.

### D2. Reapertura del formulario en `Panel`

- Mantener el efecto que cierra el diálogo al salir del panel (`visible === false`) por seguridad.
- Añadir lógica al entrar/estar en panel (`visible === true`) o en el efecto de cambio de `visible`: si hay un borrador vigente (`leerBorradorVigente()`), reabrir el diálogo con `tipo` = `crear` si `proposito === 'crear'`, o `tipo` = 'editar' y `parcelaId` si `proposito === 'editar'`. Esto permite que el usuario vuelva del mapa con el diálogo abierto (la sensación de “se cerró” desaparece) y `FormularioParcela` consuma el borrador al montar.
- Evitar reabrir en bucle: la reapertura debe ocurrir cuando el borrador esté vigente y el diálogo esté cerrado; tras montar, `FormularioParcela` consumirá el borrador (y lo limpiará si coincide). Si el usuario cierra el diálogo manualmente, el borrador puede seguir vigente hasta TTL o hasta acción explícita; decidir: si el usuario pulsa “Cancelar” en el formulario, ¿se limpia el borrador? (comportamiento actual implícito al no guardarse). Se recomienda: al cerrar el diálogo desde `Panel` (cancelar en formulario llama `onCerrar`), si hay intención de descartar, no limpiar automáticamente el borrador aquí salvo que sea cambio de sesión; el borrador expira por TTL. Esto mantiene el borrador útil si el usuario cierra accidentalmente.
- Cobertura: “Cancelar” en modo captura del mapa vuelve a `#/panel` sin geometría nueva pero el borrador (campos) puede existir; al volver, el diálogo debe reabrirse con esos campos.

### D3. Persistencia en `FormularioParcela` (panel)

- En `leerCuerpo()` / `guardar()`, cuando `usoMapa === false` (panel): si existe geometría válida en el borrador consumido, incluirla en `cuerpo.geometria` y recalcular `latitud`/`longitud` desde `centroideDePolygon(geometria)` (6 decimales). Si no existe geometría en el borrador, no incluir `geometria` en el payload (o enviarla como estaba) para no alterar parcelas existentes sin dibujo. Para alta sin dibujo: `latitud`/`longitud` según lo que traiga el borrador (o null).
- Consumir el borrador debe devolver también `geometria` (si estaba guardada). Ajustar `consumirBorrador` para retornar `{ campos, geometria? }` o extender `campos` con metadatos; mantener compatibilidad: si el borrador antiguo no tiene `geometria`, tratar como `null`.
- En edición desde panel: si el usuario dibuja una nueva geometría (vuelve del mapa con geometría en borrador), reemplazar; si vuelve sin geometría nueva, conservar la geometría actual de la parcela (`editando.geometria`).

### D4. Guardado de geometría en modo captura del mapa (`Mapa.jsx`)

- En `usarUbicacionYVolver()`: además de llamar `fijarUbicacionEnBorrador(centro.latitud, centro.longitud)`, guardar también `geometria` (el GeoJSON actual) en el borrador vigente. Requiere extender `borrador.js` (ej. `guardarGeometriaCaptura(geometria, latitud, longitud)`).
- En modo `captura`, el estado `geometria` ya se actualiza al crear/editar temporalmente; al confirmar, se persiste en borrador y se navega a panel.

### D5. Edición de vértices en el mapa (Leaflet-Geoman)

- Los eventos `pm:edit`, `pm:update`, `pm:dragend`, `pm:markerdragend` se emiten en la capa editada (no en el mapa). En el código actual se escuchan en `mapa` y nunca se disparan para capas. Solución: en `onEachFeature`, al crear cada capa de parcela existente, registrar handlers en `layer.on(...)` que, si `modo === 'editar'` y `layer.parcelaId === seleccionadaId`, extraigan `layer.toGeoJSON().geometry`, validen y llamen `apiRef.current.onGeometria(...)`.
- También registrar en la capa temporal cuando aplique? No: en edición se trabaja sobre la capa de la parcela seleccionada; el temporal se usa para creación/captura. Mantener guard consistente.
- Incluir `pm:markerdragend` (arrastra un vértice) además de los ya considerados.

## Riesgos y mitigaciones

- **Borrador antiguo sin `geometria`:** tratar como `null` (compatibilidad). No romper flujos existentes.
- **Reapertura en bucle:** condicionar a `visible && !dialogo && leerBorradorVigente()`; `FormularioParcela` consume y limpia el borrador al montar.
- **Almacenamiento bloqueado:** todas las operaciones de borrador ya degradan; guardar geometría puede fallar silenciosamente (flujo sigue sin preservar dibujo desde panel).
- **Geoman API:** verificar que `layer.pm` existe antes de enganchar; envolver en try/catch si fuera necesario (no obligatorio si se sigue patrón actual).

## Contrato de datos/UI (resumen)

- `borrador.js`: entrada `{ proposito, parcelaId, campos, geometria?, ts }`. `consumirBorrador(...)` devuelve `campos` (objeto) o `null` (mantener firma actual) y además, internamente, si se desea exponer geometría, se puede cambiar a devolver `{ campos, geometria } | null`. **Recomendación:** mantener `consumirBorrador` devolviendo `campos` y añadir `consumirGeometriaBorrador({proposito,parcelaId})` o incluir `geometria` dentro de `campos` no es ideal; mejor: `consumirBorrador` devuelve el objeto completo `{ campos, geometria } | null` y adaptar `FormularioParcela`. (Ajustar en tareas.)
- `Parcelas` (Supabase): `geometria` jsonb Polygon | null, `latitud`/`longitud` numeric | null. No se envía `user_id`.
- UI: el panel muestra coordenadas del centroide cuando hay geometría; el mapa dibuja el Polygon. Estados de carga/error/vacío ya existentes se mantienen.