# Tasks

## 1. Corrección del bug de duplicación (mapa)

- [x] 1.1 [frontend] En `src/componentes/vistas/Mapa.jsx` (~línea 408), cambiar `editando={modo === 'editar' ? parcelaSeleccionada : null}` por `parcela={...}` en el render de `DialogoParcela`. Verificación: `pnpm build`; smoke manual: editar una parcela desde el mapa no aumenta el nº de parcelas, el diálogo dice «Editar {nombre}» y el botón «Guardar cambios».

## 2. Borrador en sessionStorage

- [x] 2.1 [frontend] Crear `src/datos/borrador.js` según el contrato de `design.md`: `CLAVE_BORRADOR`, `TTL_BORRADOR_MS` (60 min), `guardarBorrador`, `consumirBorrador` (solo consume si hay entrada vigente y coincide propósito/parcelaId; purga si caducó), `fijarUbicacionEnBorrador`, `limpiarBorrador`. Todo envuelto en `try/catch` (degrada a no-op si `sessionStorage` está bloqueado), comentarios en español, sin DOM ni Supabase. Verificación: `pnpm build`.

## 3. Formulario del panel: ubicación de solo lectura + «Dibujar parcela»

- [x] 3.1 [frontend] En `src/componentes/parcelas/FormularioParcela.jsx`, sustituir en la rama no-mapa el fieldset «Ubicación (opcional)» con inputs de latitud/longitud por: fieldset de solo lectura con el estado de ubicación («Sin ubicación» o «{latitud}, {longitud}»), botón «Dibujar parcela» (`btn secundario pequeno`) que hace `guardarBorrador({ proposito: editando ? 'editar' : 'crear', parcelaId: editando?.id ?? null, campos })` y navega con `window.location.hash = '#/mapa?dibujar=1'`, y texto de ayuda (ubicación opcional, se obtiene del dibujo, habilita el tiempo). No tocar la rama `modoMapa` ni `leerCuerpo()`/`guardar()`. (depende de 2.1) Verificación: `pnpm build`; smoke: el formulario del panel ya no tiene inputs numéricos de latitud/longitud.
- [x] 3.2 [frontend] En el mismo componente, en el effect de sincronización `[editando?.id, usoMapa]`: en alta (`!editando`) consumir el borrador de propósito «crear» y mezclarlo con `camposIniciales`; en edición consumir el de propósito «editar» y `parcelaId` coincidente y sobrescribir solo `latitud`/`longitud`. (depende de 2.1) Verificación: smoke del viaje completo (alta con dibujo y con cancelación).

## 4. Modo captura en el mapa

- [x] 4.1 [frontend] En `src/App.jsx`, pasar a `Mapa` la prop `dibujarSolicitado={ruta.nombre === 'mapa' && ruta.parametros.get('dibujar') === '1'}`. Verificación: `pnpm build`.
- [x] 4.2 [frontend] En `src/componentes/vistas/Mapa.jsx`: nuevo modo `'captura'` activado por `dibujarSolicitado`; en captura mostrar la barra de dibujo existente (Polígono/Rectángulo) más «Usar ubicación y volver» (habilitado solo con `esGeometriaValida(geometria)`) y «Cancelar» (ambos navegan a `#/panel`; «Usar ubicación» hace antes `fijarUbicacionEnBorrador(centro.latitud, centro.longitud)` con `centroideDePolygon`). Excluir `'captura'` del render de `DialogoParcela`, pintar la forma temporal también en captura y deshabilitar «Crear parcela» de la cabecera durante la captura. (depende de 2.1 y 4.1) Verificación: smoke de todos los escenarios de captura (completar, cancelar, refresco, geometría inválida).

## 5. Limpieza de estado

- [x] 5.1 [frontend] En `src/componentes/vistas/Panel.jsx`, añadir `limpiarBorrador()` al effect existente de cambio de sesión (`[sesion?.user?.id]`). (depende de 2.1) Verificación: smoke: cambiar de cuenta no muestra borrillos de la cuenta anterior.

## 6. Verificación

- [x] 6.1 [tester] Ejecutar `pnpm build` (o `node node_modules/vite/bin/vite.js build`) y `openspec validate fix-ubicacion-dibujo-parcela --strict`; comprobar con grep que la rama no-mapa de `FormularioParcela.jsx` no conserva inputs manuales de latitud/longitud y que `git diff --stat` no toca `supabase/schema.sql`. Verificación: ambos comandos con código 0; evidencia en tasks.
- [x] 6.2 [tester] Verificar manualmente con la cuenta `tester@gmail.com` todos los escenarios de `specs/formulario-parcelas/spec.md`: ubicación solo lectura en alta y edición, viaje dibujar → volver con coordenadas del centro, cancelación, borrador preservado/caducado, `sessionStorage` bloqueado (degrada sin errores), edición desde el mapa sin duplicar, y no regresión del flujo «Crear parcela» propio del mapa ni de la meteo («Sin ubicación» sin petición). Verificación: evidencia por escenario (capturas o notas).

## 7. Documentación y cierre

- [ ] 7.1 [orquestador] Actualizar `README.md`/`AGENTS.md` solo si procede (mención mínima del módulo `src/datos/borrador.js` y del modo captura en la estructura); archivar el cambio con `openspec archive fix-ubicacion-dibujo-parcela --yes` tras aprobación del usuario y verificación, y comprobar que `openspec/specs/formulario-parcelas/spec.md` queda creada con sus requisitos.