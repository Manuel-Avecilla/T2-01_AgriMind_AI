# Verification — fix-ubicacion-dibujo-parcela

- **Agente:** tester · **Rama:** main · **Fecha:** 2026-12-12
- **Veredicto: APROBADO**
- Comprobaciones: build OK (exit 0) · `openspec validate --strict` OK (exit 0) · smoke manual Playwright/Chromium OK · tests automatizados: N/A (el proyecto no tiene suite de tests)
- Cobertura de escenarios: 15 de 15 (14 ejercitados en UI real; 1 verificado estáticamente por no tener ruta de UI — ver escenario 15 de la matriz).
- Evidencia detallada: `evidencia/smoke-6.2.md`. Datos de prueba creados en la cuenta `tester@gmail.com` y eliminados al terminar (contador «Parcelas» = 0). Servidor dev detenido; árbol de trabajo solo con los cambios del cambio.

## Resumen por requisito

| Requisito | Escenarios | Resultado |
|---|---|---|
| Ubicación obtenida solo del dibujo en el formulario del panel | alta sin ubicación; edición con ubicación previa; guardar sin ubicación válido; sessionStorage bloqueado | 4/4 PASA |
| Captura de ubicación desde el panel | dibujo completado; botón deshabilitado sin geometría; cancelar; refresco en ruta de captura; cambio de sesión | 5/5 PASA |
| Preservación del borrador del formulario de alta | recuperación tras dibujar; tras cancelar; caducado; otro propósito | 4/4 PASA |
| Edición desde el mapa no duplica la parcela | editar y guardar (bug 2); editar sin dibujo previo | 2/2 PASA (1 estático) |

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **O1.** `seleccionar()` (`src/componentes/vistas/Mapa.jsx:95-96`) cierra cualquier modo activo, incluido `'captura'`: clicar un marcador de parcela durante la captura la cancela en silencio. Comportamiento preexistente (también afectaba a «crear»); fuera del alcance de esta spec. Sugerencia para un cambio futuro: preservar el modo captura o avisar.
- **O2.** Refresco completo en `#/mapa?dibujar=1` purga el borrador (el effect de sesión de Panel corre al montar). Decisión conocida, aceptada por el orquestador; el escenario de spec solo exige reactivar la captura, y se cumple.
- **O3.** Warning preexistente de build por chunks >500 kB, ajeno al cambio.

## Estado

Listo para archivo (tareas 7.1 del orquestador) previa aprobación del usuario.
