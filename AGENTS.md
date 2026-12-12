# AgriMind AI

App de agricultura de precisión: **Vite 7 + React 19 + Tailwind 4 + Supabase**, desplegada en Vercel. Fuente de verdad: `package.json`, `src/` y `README.md`. El contenido de `docs/legacy/` es documentación histórica: no se usa como fuente de verdad ni se enlaza desde el README.

## Comandos

- `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm preview` (`packageManager: pnpm@9.15.9`, ESM). No hay test, lint, *formatter* ni typecheck: `pnpm build` es la única verificación automática.
- Si pnpm/npm no están en el PATH: `node node_modules/vite/bin/vite.js build`.
- Copiar `.env.example` a `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`; `src/supabaseClient.js` lanza error si faltan. Solo claves públicas: nunca `service_role` ni una key de modelo con prefijo `VITE_`.

## Estructura del código

- `src/componentes/vistas/`: páginas de cada ruta. `src/componentes/layout/`: cabecera, pie y logo. `src/componentes/parcelas/`: formulario, listas, diálogos y ficha (incluidos `DialogoMeteo.jsx` e `IconoClima.jsx`, con los 12 trazados SVG de código WMO; la capa pura ya no expone emojis). La raíz de `src/componentes/` conserva las piezas compartidas (`Dialogo`, `Resumen`, `AlertasActivas`, `GraficoHumedad`, `enlaces.js`).
- `src/utilidades/`: lógica pura, sin Supabase ni DOM (`alertas.js`, `meteo.js`, `csv.js`, `geometria.js`). `src/datos/`: llamadas a Supabase y descarga de CSV (`supabase.js`, `parcelas.js`, `lecturas.js`, `alertas.js`, `cultivos.js`, `meteo.js`, `borrador.js`, `csv.js`, `datosEjemplo.js`). No mezclar las dos capas. `borrador.js` guarda en `sessionStorage` el formulario de parcela en el viaje panel → mapa (`#/mapa?dibujar=1` activa el modo captura en `Mapa.jsx`).
- `src/config/navegacion.js`: rutas y visibilidad de la navegación. `src/hooks/`: sesión, ruta, carga del panel y previsión (`useSesion`, `useRuta`, `usePanel`, `useMeteo`). `src/supabaseClient.js` y `src/styles.css` se quedan en la raíz de `src/`. Los estilos por dominio viven en `src/estilos/` y se importan desde `styles.css` en ese orden (`meteo.css` después de `dialogos.css`).
- `public/agrimind_logo.svg` se sirve en `/agrimind_logo.svg`; `supabase/schema.sql` es el único SQL del proyecto; `dist/` es generado e ignorado.

## Arranque y navegación

- `index.html` en la raíz carga `/src/main.jsx` (`createRoot`), **no** `main.js`. No hay servidor propio ni endpoints `/api/*`.
- `useSesion` (`src/hooks/`) resuelve `getSession()` antes de pintar, ignora el `INITIAL_SESSION` posterior del listener y serializa cambios en una cola. No dupliques ese flujo al tocar autenticación.
- `useRuta`: hash `#/inicio`, `#/acceso`, `#/panel`, `#/mapa`, `#/privacidad` y `#/acceso?tab=registro`; sin sesión panel y mapa → acceso, con sesión acceso → panel. Privacidad es pública. Las vistas siguen ocultas hasta conocer la sesión (`App.jsx`).
- `usePanel` carga parcelas + alertas con `Promise.allSettled` y usa `generacionRef` para descartar respuestas obsoletas; conserva ese patrón al recargar. `useMeteo` sigue el mismo patrón, carga solo con el panel visible y firma las parcelas por `id + latitud + longitud` para no repetir peticiones al renombrar o medir.
- `window.supabase` queda expuesto a propósito solo en desarrollo; no existe en producción.

## Datos y reglas de negocio

- Única capa de datos: `src/datos/` (supabase-js). Tablas `profiles`, `cultivos`, `parcelas`, `lecturas`, `alertas`, con RLS por `auth.uid()`; `user_id` usa `default auth.uid()` y no se envía desde el cliente. La vista `parcelas_con_umbrales` expone los umbrales efectivos (personalizados > cultivo > históricos). Toda tabla nueva necesita RLS + políticas + GRANTs en `supabase/schema.sql` (idempotente) y pasar los *advisors* de seguridad; la anon key es segura solo mientras RLS esté activo.
- No meter parcelas de ejemplo en SQL: los inserta el botón de `Panel.jsx` mediante `insertarEjemplos()` (`src/datos/parcelas.js` → `datosEjemplo.js`). El catálogo de cultivos sí se siembra en SQL con `ON CONFLICT DO NOTHING`.
- `evaluarParcela()` en `src/utilidades/alertas.js` es pura (se reexporta desde `src/datos/alertas.js` por compatibilidad); umbrales históricos en `UMBRALES` (20/30/70/80). Si los cambias, actualiza los tokens de `src/estilos/tokens.css`, las franjas `bandasUmbral` en `src/componentes/GraficoHumedad.jsx` y los valores por defecto de `supabase/schema.sql`.
- Guardar lectura (`src/datos/lecturas.js`): el cliente solo inserta en `lecturas`; el trigger `on_lectura_inserted` calcula el estado, actualiza `humedad_suelo` y `estado` en `parcelas`, y sincroniza alertas de forma atómica. No elimines el índice único parcial `(parcela_id, tipo) where estado = 'activa'` ni su `ON CONFLICT`: cubre dobles clics y pestañas concurrentes.
- Meteo (`src/datos/meteo.js` + `src/utilidades/meteo.js`): Open-Meteo se consulta **desde el navegador** a `https://api.open-meteo.com/v1/forecast` con las coordenadas de cada parcela, sin proxy, sin `apikey` y sin variables `VITE_*` adicionales. Solo se envían coordenadas redondeadas; nunca `user_id`, el nombre de la parcela ni datos de la cuenta. Agrupa y deduplica coordenadas, trocea en lotes de 50 y cachea 20 min en memoria + `localStorage` (`agrimind:meteo:v1`, purga >7 días). No añadas polling. `src/utilidades/meteo.js` es puro (códigos WMO, ventana de 24 h, umbrales `UMBRALES_METEO`, avisos y `evaluarRiegoConMeteo`); `evaluarRiegoConMeteo` reutiliza `evaluarParcela` con `probabilidadLluvia24h` (lluvia ≥ 60 % cambia el mensaje de humedad baja). Los avisos son orientativos y no sustituyen a los oficiales. Atribución CC BY 4.0 visible («Datos meteorológicos de Open-Meteo»). Esta funcionalidad no requiere cambios de esquema, RLS, triggers ni `supabase/schema.sql`.
- CSV generado en el cliente con BOM, separador `;` y comillas dobles para Excel en español; conserva ese formato.

## Convenciones y operación

- Interfaz y variables/funciones en español; componentes funcionales con hooks, sin framework de UI; estilos en `src/styles.css` + `src/estilos/` (Tailwind 4 + tokens propios, un parcial por dominio). Al mover archivos, ajusta los imports relativos y comprueba con `pnpm build`.
- Cambios pequeños, un archivo o función por petición; no reescribir lo que ya funciona. Estilo de trabajo: plan breve → confirmación → implementación → verificación con build → commit por cambio.
- `opencode.json` define el plugin DCP y los MCPs remotos Supabase (limitado por `project_ref` y `features`) y Vercel; las skills viven en `.opencode/skills/`. No instalar MCPs ni skills que no se vayan a usar: el enunciado lo exige.
- Despliegue sin `vercel.json`: Vercel detecta Vite. Definir las dos variables `VITE_*` en Vercel y registrar la URL como Site URL y Redirect URL en Supabase Auth. El plan gratuito pausa proyectos inactivos: reactivar antes de una demo.

## Cuenta de prueba (para verificación manual)

Cuenta compartida para que agentes/personas prueben la app sin registrarse cada vez (ya confirmada en Supabase Auth):

- **Correo:** `tester@gmail.com`
- **Contraseña:** `tester`

Reglas: no borrarla ni cambiar su contraseña salvo petición explícita; no usarla para datos reales. Si se necesita aislamiento, crear datos de prueba dentro de esta cuenta y limpiarlos al terminar.

## Política de trabajo con agentes

- Se trabaja **solo en `main`**. No crear ramas `feature/`, `improvement/`, `fix/` ni otras.
- **Sin push**. Los commits sí se hacen al cerrar cambios (cuando corresponda).
- **Ejecución lineal**: un solo agente/subagente a la vez; esperar su resultado antes de lanzar el siguiente.
- **Sin flujo fijo**: el orquestador elige el agente más adecuado según la tarea y puede alternar (por ejemplo, llamar a `tester` a mitad de desarrollo y volver a `backend`/`frontend`).
- Toda petición que implique cambios pasa por **OpenSpec + plan revisado en Plannotator** antes de implementar. El planificador prepara/envía el plan en Plannotator y la implementación solo continúa tras aprobación del usuario.

