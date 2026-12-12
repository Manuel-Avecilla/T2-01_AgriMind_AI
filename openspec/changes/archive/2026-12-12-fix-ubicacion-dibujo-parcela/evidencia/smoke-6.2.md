# Evidencia smoke 6.2 — fix-ubicacion-dibujo-parcela

Fecha: 2026-12-12. Entorno: `vite dev` en `http://localhost:5199` (cerrado al terminar),
Chromium vía Playwright MCP, cuenta `tester@gmail.com` (baseline: 0 parcelas).
Datos de prueba creados durante el smoke: PARCELA TEST VERIF, SIN UBICACION TEST,
DIBUJADA MAPA TEST (renombrada a EDITADA DESDE MAPA). **Todos borrados al terminar
(verificado: contador «Parcelas» = 0).**

## Verificación 6.1 (comandos)

| Comprobación | Comando | Resultado |
|---|---|---|
| Build | `node node_modules/vite/bin/vite.js build` | exit 0 (✓ 128 módulos; sólo warning preexistente de chunks >500 kB) |
| Validación OpenSpec | `openspec validate fix-ubicacion-dibujo-parcela --strict` | exit 0 («Change is valid») |
| No-regresión inputs lat/long | `grep -n 'id="latitud"\|id="longitud"\|inputMode="decimal"' src/componentes/parcelas/FormularioParcela.jsx` | sin coincidencias (exit 1) |
| schema.sql intacto | `git diff --name-only \| grep -c 'supabase/schema.sql'` | 0 |

## Matriz de escenarios (specs/formulario-parcelas/spec.md)

| # | Escenario | Veredicto | Evidencia |
|---|---|---|---|
| 1 | Formulario de alta sin ubicación | PASA | Snapshot Playwright: dialog «Añadir parcela» sin inputs de lat/long; fieldset «Ubicación (opcional)» con texto «Sin ubicación» + botón «Dibujar parcela». |
| 2 | Formulario de edición con ubicación previa | PASA | Editar PARCELA TEST VERIF desde panel: sin inputs lat/long, display solo lectura «40.215181, -3.609712», botón «Dibujar parcela» presente. |
| 3 | Guardar sin ubicación sigue siendo válido | PASA | SIN UBICACION TEST creada; columna Tiempo «Sin ubicación»; red de open-meteo.com: 1 sola petición (la de la parcela CON ubicación; coords redondeadas 40.215/-3.61 en la URL). |
| 4 | Almacenamiento del navegador bloqueado | PASA | `addInitScript` con getter de `sessionStorage` que lanza: app carga, formulario funciona, 0 errores de consola/pageerror, «Dibujar parcela» navega a `#/mapa?dibujar=1`, captura operativa (rectángulo → «Usar ubicación y volver» habilitado → `#/panel`), sin preservación (esperado). |
| 5 | Dibujo completado | PASA | Polígono de 4 vértices en captura → «Usar ubicación y volver» → `#/panel`; borrador queda con `latitud:"40.215181", longitud:"-3.609712"` (6 decimales, `centroideDePolygon`). |
| 6 | Botón de volver deshabilitado sin geometría | PASA | En captura sin geometría: «Usar ubicación y volver» [disabled]; tras dibujar: habilitado. |
| 7 | Cancelar la captura | PASA | «Cancelar» → `#/panel` sin escribir; borrador intacto (por diseño); al volver a `#/mapa` no hay estado de dibujo activo (Mapa se monta fresco en cada entrada a la ruta; ver O1). |
| 8 | Refresco en la ruta de captura | PASA | `page.reload()` en `#/mapa?dibujar=1`: captura reactivada (barra de dibujo, «Crear parcela» deshabilitado, sin DialogoParcela). El refresco purga el borrador (decisión aceptada por el orquestador; la spec sólo exige reactivar la captura). |
| 9 | Cambio de sesión durante la captura | PASA | Borrador «DRAFT CAMBIO SESION» vivo antes de cerrar sesión → tras logout: `null` (effect de sesión de Panel con `limpiarBorrador()`). |
| 10 | Recuperación tras dibujar | PASA | Tras «Usar ubicación y volver» y reabrir alta: nombre/cultivo/superficie/humedad/notas restaurados, ubicación solo lectura «40.215181, -3.609712»; borrador consumido (`sessionStorage` → null). |
| 11 | Recuperación tras cancelar | PASA | Tras cancelar captura y reabrir alta: nombre «BORRADOR CANCELAR TEST» y superficie «9» restaurados; ubicación «Sin ubicación». |
| 12 | Borrador caducado | PASA | `ts` manipulado a −61 min: el formulario de alta abre vacío y la entrada se purga (`getItem` → null). |
| 13 | Borrador de otro propósito | PASA | Con borrador «crear» vivo, abrir edición de SIN UBICACION TEST: el formulario muestra los datos de la parcela (no el borrador) y la entrada «crear» sigue intacta en sessionStorage. |
| 14 | Editar y guardar (bug 2) | PASA | «Editar parcela» desde ficha del mapa: diálogo titulado «Editar DIBUJADA MAPA TEST» con botón «Guardar cambios»; tras renombrar a EDITADA DESDE MAPA y guardar: contador de parcelas sigue en 3 (sin duplicado) y el cambio queda reflejado. Diff confirma `parcela={...}` en lugar de `editando={...}` (Mapa.jsx). |
| 15 | Editar sin dibujo previo no entra en modo edición | PASA (estática) | Guarda en `Mapa.jsx:147-150` (`empezarEdicion` → aviso «Esta parcela todavía no tiene un dibujo que se pueda editar.» y `return` sin setModo). No ejercitable por UI: la barra lateral «Parcelas ubicadas» del mapa sólo lista parcelas con geometría válida (observado: PARCELA TEST VERIF y SIN UBICACION TEST, sin geometría, no aparecen). No se crea ninguna parcela al intentarlo (no hay ruta UI para ello). |

## No regresiones adicionales observadas

- Flujo «Crear parcela» propio del mapa: intacto (barra de dibujo, diálogo «Añadir parcela» con fieldset «Ubicación en el mapa» + «Volver a dibujar», validación «Dibuja el perímetro… antes de guardar», guardado con geometría → aparece en «Parcelas ubicadas»).
- Meteo del panel: previsión funcionando en parcelas con ubicación («Ver previsión de … 12 °C» / «7 °C»), «Sin ubicación»/«—» en la sin ubicación; 1 sola petición Open-Meteo con coords redondeadas.
- El error de consola `400 …/auth/v1/token?grant_type=refresh_token` observado al abrir es un token de refresco viejo del perfil de Chromium del tester; ajeno al cambio (no se reproduce en una sesión limpia de login).

## Observaciones (no son fallos de spec)

- **O1.** `seleccionar()` (`Mapa.jsx:95-96`) ejecuta `cerrarModo()` para cualquier modo activo, incluido `'captura'`: clicar el marcador de una parcela durante la captura cancela la captura en silencio (se queda en `#/mapa` con modo null). Es comportamiento preexistente (afectaba igual al modo «crear»); la spec no lo cubre. Sugerencia futura: mantener la captura o avisar al usuario.
- **O2.** Un refresco completo de página en `#/mapa?dibujar=1` purga el borrador (effect de sesión de Panel corre al montar). Decisión conocida y aceptada por el orquestador; el escenario de spec («Refresco en la ruta de captura» → captura reactivada) se cumple.
- **O3.** Build con warning preexistente de chunks >500 kB (no relacionado con el cambio).
