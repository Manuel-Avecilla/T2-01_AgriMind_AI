# Fase 6 · Mapa interactivo de parcelas

**Objetivo:** añadir una página dedicada al mapa de parcelas, separada de Panel, donde el usuario ubique sus parcelas dibujando sobre el terreno en lugar de escribir coordenadas a mano. La vista es privada y comparte el formulario global con el Panel.

## Decisiones de esta fase

- **Leaflet 1.9.4 + @geoman-io/leaflet-geoman-free 2.20.8** integrados desde React con `useEffect` y refs. No se usa `react-leaflet`: Geoman Free es UMD y espera un global `L`, así que se carga con `import()` dinámico tras asignar `window.L = L`.
- **Capas 100 % gratuitas y sin claves:** satélite EOX Sentinel-2 cloudless 2024 (activo por defecto) y mapa normal de OpenStreetMap, con sus atribuciones.
- **Persistencia en la tabla existente `parcelas`:** `geometria jsonb` guarda un GeoJSON `Polygon` en EPSG:4326 (`[longitud, latitud]`) y `color text` guarda `#RRGGBB`. El relleno usa siempre `OPACIDAD_RELLENO = 0,35`.
- **Centroide automático:** al crear o cambiar la geometría se calcula el centro del anillo exterior y se guarda en `latitud`/`longitud`. Si la geometría no cambia, se respetan las coordenadas ya existentes (incluidas las escritas a mano desde Panel).
- **Sin cálculo de superficie:** el usuario sigue introduciendo `superficie_ha`; el dibujo no la sobrescribe.
- **Formulario único:** `FormularioParcela` y `DialogoParcela` admiten `modoMapa`, `geometria`, `color` y `onRedibujar`. En Panel siguen siendo un `<dialog>` modal; en Mapa pasan a un `<aside>` lateral para no bloquear el lienzo.
- Las parcelas generadas por «Cargar parcelas de ejemplo» no se dibujan: no tienen geometría y su generación queda fuera de alcance.

## Qué se hace

- Añadir las dependencias y los CSS de Leaflet/Geoman antes de `src/styles.css` en `src/main.jsx`, para que los tokens propios puedan sobrescribir los estilos de librería.
- Ampliar `supabase/schema.sql` con las dos columnas y sus constraints, de forma idempotente, sin tocar RLS, GRANTs ni la vista `parcelas_con_umbrales` (`select p.*` ya propaga las columnas nuevas).
- Crear `src/datos/geometria.js`, capa pura sin DOM: validación GeoJSON y de color, `colorSeguro`, `centroideDePolygon`, `boundsDeGeoJSON` y `mismoGeoJSON`.
- Registrar la ruta `#/mapa` en `useRuta`, protegerla como `#/panel`, añadir el enlace «Mapa» a la cabecera y a Inicio, y montar `Mapa` desde `App.jsx` solo en esa ruta.
- Sustituir el stub `Mapa.jsx` por la vista real y crear `ListaParcelasMapa.jsx` y `FichaParcelaMapa.jsx`.
- Integrar Geoman para dibujar rectángulo o polígono, redibujar y editar/mover la forma de la parcela seleccionada.
- Cerrar cualquier diálogo del Panel al navegar (`Panel.jsx`) y limpiar mapa, herramientas, selección y avisos al salir de la vista o cambiar de usuario.

## Comportamiento esperado

1. Al abrir `#/mapa` sin sesión se redirige a `#/acceso`; con sesión se ve la península ibérica centrada (zoom 6) y la capa satélite activa.
2. El selector «Satélite» / «Mapa» cambia de base en cualquier momento.
3. «Crear parcela» activa el dibujo de polígono; la barra de herramientas permite cambiar a rectángulo y cancelar. Al terminar el trazo se abre el formulario lateral con color y centroide calculado.
4. Guardar persiste datos, geometría y color; Cancelar descarta el dibujo sin tocar la base de datos.
5. Cada parcela con geometría válida se pinta con su color y opacidad fija, borde marino y etiqueta permanente con su nombre. El listado superior derecho solo incluye esas parcelas.
6. Al pulsar una parcela en el listado o en el mapa, la cámara hace `fitBounds` sobre su forma y se abre la ficha con «Editar parcela» y «Eliminar».
7. En edición se pueden cambiar datos, color y forma. «Volver a dibujar» reinicia el trazo; si la geometría cambia, se recalcula el centroide.
8. Cualquier parcela creada o editada desde el mapa aparece de inmediato en Panel y viceversa, porque ambas vistas usan el mismo `recargar()` de `usePanel`.

## Base de datos

La migración remota `add_parcela_geometria_color` añadió `geometria jsonb` y `color text` a `public.parcelas` con:

- `parcelas_geometria_check`: `type = 'Polygon'`, `coordinates` no vacío, primer anillo con al menos 4 puntos y anillo cerrado.
- `parcelas_color_check`: `color is null or color ~ '^#[0-9A-Fa-f]{6}$'`.

Se verificó con `list_tables(verbose => true)` que ambas columnas y sus checks existen. Los *advisors* de seguridad siguen mostrando solo el aviso ya conocido de *Leaked Password Protection Disabled*, sin nuevos problemas.

## Cómo verificarlo

- `pnpm build` (o `node node_modules/vite/bin/vite.js build`): pasa con aviso no bloqueante de tamaño de chunk por Leaflet/Geoman.
- Probar la redirección de `#/mapa` sin sesión y el enlace del menú con sesión.
- Dibujar un rectángulo y un polígono, guardarlos, recargar y comprobar que conservan forma, color, etiqueta y centroide.
- Editar una parcela desde el mapa y desde Panel, y comprobar que ambos listados se actualizan.
- Comprobar en Panel y en el CSV que `latitud`/`longitud` contienen el centroide calculado.
- Cancelar una creación y una edición, y verificar que la parcela original queda intacta.
- Probar el selector de capas, el encuadre desde el listado, el borrado con confirmación y el diseño en móvil.
- Confirmar que no hay claves de API de pago en el cliente y que las teselas cargan con sus atribuciones.

## Commits de la fase

- `4537a1d` — mapa: añadir dependencias y estilos base
- `60bdbe1` — mapa: persistir geometría y color de parcelas
- `165f053` — mapa: ruta protegida y navegación
- `8d069f7` — mapa: formulario global con geometria y color
- `b28e36e` — mapa: vista interactiva con capas, listado y ficha
- Documentación: este archivo y `README.md`

**Anterior:** [Fase 5 · Limpieza y verificación final](./fase-5-limpieza-y-verificacion.md).
