# AgriMind AI

**Agricultura de precisión: decisiones de riego que se pueden explicar.**

AgriMind AI es una aplicación web para gestionar parcelas, registrar lecturas de humedad del suelo y recibir alertas de riego que indican **qué ocurre, por qué ocurre y qué conviene hacer**. Cada usuario ve solo sus propios datos gracias al Row Level Security de Supabase.

Proyecto **T2-01 · Desarrollo de una aplicación web con herramientas de inteligencia artificial**.
Repositorio: <https://github.com/Manuel-Avecilla/T2-01_AgriMind_AI>.

La aplicación no incluye pasarela de pago, sensores IoT reales ni modelos de IA en el cliente: las decisiones se basan en reglas agronómicas explícitas y auditables, tanto en la interfaz como en la base de datos.

## Funcionalidades

- **Acceso:** registro con nombre, inicio de sesión con correo/contraseña, botón de Google (si el proveedor está habilitado en Supabase), cierre de sesión y nombre del perfil en la cabecera. Los errores se muestran traducidos y hay cuenta atrás de 60 s cuando Supabase devuelve un *rate limit*.
- **Parcelas:** alta, edición y borrado con confirmación; nombre, cultivo, superficie (ha), tipo de suelo, coordenadas opcionales, humedad, notas y umbrales personalizados. El cultivo aporta umbrales propios y los valores de la parcela tienen prioridad sobre él.
- **Mapa interactivo:** ruta `#/mapa` solo con sesión. Capa satélite EOX Sentinel-2 cloudless por defecto y capa normal de OpenStreetMap, sin claves de pago. Permite dibujar rectángulos o polígonos con Leaflet + Geoman, elegir color por parcela, ver etiquetas con el nombre, navegar desde un listado flotante y editar o borrar desde una ficha. La geometría se guarda como GeoJSON y su centroide actualiza latitud y longitud.
- **Datos de ejemplo:** el botón «Cargar parcelas de ejemplo» inserta tres parcelas (verde/amarillo/rojo) con sus lecturas; los datos se generan en el cliente, nunca en SQL.
- **Lecturas:** registro de humedad (0–100 %), pH opcional (0–14), profundidad, origen y fecha/hora; historial de hasta 100 lecturas ordenadas por fecha.
- **Gráfica:** evolución de la humedad con Chart.js, franjas de color según los umbrales efectivos de la parcela, escala 0–100 % y *tooltip* con el pH. Chart.js se carga de forma diferida.
- **Alertas explicables:** la base de datos crea o actualiza la alerta al insertar una lectura; cada una muestra su motivo (p. ej. «Humedad 18 % < umbral 20 % (crítico)») y se puede **resolver** o **descartar**.
- **Panel resumen:** contadores de parcelas totales, en verde, amarillo y rojo, y de alertas activas, derivados de los datos cargados sin estado duplicado.
- **Meteo por parcela:** previsión de [Open-Meteo](https://open-meteo.com/) para las coordenadas de cada parcela: tiempo actual, próximas 24 h, 7 días, humedad y temperatura del suelo, avisos derivados y recomendación de riego. Se consulta desde el navegador, con peticiones agrupadas y caché de 20 minutos; no necesita clave de API y muestra la atribución CC BY 4.0.
- **Exportación:** CSV de parcelas y de lecturas por parcela, generado en el cliente con BOM, separador `;` y comillas dobles para Excel en español.
- **Accesibilidad y diseño:** interfaz en español, navegación por teclado, `aria-live` para avisos y cambios de vista, foco al navegar, tabla adaptada a fichas en móvil, tipografía Public Sans y tokens de marca propios.

## Stack

| Capa | Tecnología |
|---|---|
| Interfaz | **React 19**, componentes funcionales con hooks; un único `index.html` con `<div id="root">` |
| Estilos | **Tailwind CSS 4** (`@tailwindcss/vite`); `src/styles.css` importa los parciales de `src/estilos/` y los tokens están en `tokens.css` |
| Build y servidor de desarrollo | **Vite 7**; Vercel lo detecta sin necesidad de `vercel.json` |
| Auth y base de datos | **Supabase** (Postgres + Auth + RLS) mediante `@supabase/supabase-js` v2 |
| Gráficas | **Chart.js 4** |
| Mapas | **Leaflet 1.9.4** + **@geoman-io/leaflet-geoman-free 2.20.8**; capas EOX Sentinel-2 cloudless y OpenStreetMap |
| Meteo | **Open-Meteo** (API pública, sin clave) consultada desde el navegador |
| Tipografía | `@fontsource-variable/public-sans` |
| Despliegue | **Vercel** (plan Hobby). No hay servidor propio ni endpoints `/api/*` |
| Entorno de desarrollo | pnpm 9.15.9 y OpenCode con MCPs y skills (ver más abajo) |

## Requisitos

- Node.js `^20.19.0 || >=22.12.0` (exigido por Vite 7) y **pnpm 9.15.9**. Hay `pnpm-lock.yaml`; usar npm puede reescribirlo.
- Un proyecto de Supabase. Vercel solo hace falta para desplegar.

## Puesta en marcha

1. Copia `.env.example` a `.env` y rellena `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con los valores públicos de tu proyecto Supabase.
2. En Supabase → *SQL Editor*, ejecuta [`supabase/schema.sql`](supabase/schema.sql). Es idempotente: crea `profiles`, `cultivos`, `parcelas`, `lecturas` y `alertas`, la vista `parcelas_con_umbrales`, los triggers, los índices, las políticas de RLS y los GRANTs. Siembra el catálogo de cultivos con `ON CONFLICT DO NOTHING`, pero **no inserta parcelas de ejemplo**.
3. En Supabase → *Authentication*, activa el proveedor email/contraseña. Para una demo conviene desactivar «Confirm email»; para el botón de Google, habilita y configura el proveedor.
4. Instala y arranca:

   ```bash
   pnpm install
   pnpm dev
   ```

5. Abre <http://localhost:5173>, regístrate y pulsa «Cargar parcelas de ejemplo».

### Cuenta de prueba

Para pruebas manuales/E2E sin registrar una cuenta nueva existe una cuenta compartida ya confirmada en Supabase:

- **Correo:** `tester@gmail.com`
- **Contraseña:** `tester`

Está pensada para agentes y pruebas funcionales (login, panel, parcelas, alertas, mapa). No usar para datos reales ni cambiarla/borrarla sin coordinación.

Si `pnpm` o `npm` no están en el PATH de la sesión, el build funciona con `node node_modules/vite/bin/vite.js build`.

En desarrollo, `src/supabaseClient.js` expone el cliente como `window.supabase` para poder iniciar sesión desde la consola. Esa exposición desaparece en el build de producción (`import.meta.env.DEV`).

## Comandos

| Comando | Acción |
|---|---|
| `pnpm dev` | Servidor de desarrollo de Vite |
| `pnpm build` | Genera `dist/` (salida estática, ignorada por Git) |
| `pnpm preview` | Sirve localmente el contenido de `dist/` |

No hay scripts de test, lint, *formatter* ni typecheck: `pnpm build` es la única verificación automática.

## Estructura del proyecto

```
index.html                  # única página; carga /src/main.jsx
vite.config.js              # plugins de React y Tailwind
package.json / pnpm-lock.yaml
.env.example / .gitignore
public/agrimind_logo.svg    # se sirve desde /agrimind_logo.svg
supabase/schema.sql         # esquema, RLS, triggers y permisos
src/
├── main.jsx                # montaje de React (createRoot) e imports de CSS
├── App.jsx                 # compone sesión, ruta, cabecera, vistas y pie
├── supabaseClient.js       # createClient con las variables VITE_*
├── styles.css              # punto de entrada: Tailwind 4 + imports de estilos
├── estilos/                # CSS por dominio, importado desde styles.css
│   ├── tokens.css          # @theme y estilos base
│   ├── comunes.css         # contenedor, panel, mensajes y enlaces
│   ├── controles.css       # botones, campos y agrupaciones de formulario
│   ├── alertas.css         # insignias, semáforo y lista de alertas
│   ├── tablas.css          # tabla y su vista de fichas en móvil
│   ├── menu-acciones.css   # menú flotante de acciones
│   ├── dialogos.css        # diálogos, historial y gráfico
│   ├── meteo.css           # celda y diálogo de previsión meteorológica
│   ├── acceso.css          # caja de login, Google y contraseña
│   ├── carga.css           # pantalla de arranque
│   ├── mapa.css            # mapa, paneles flotantes y Leaflet
│   └── preferencias.css    # prefers-reduced-motion
├── config/
│   └── navegacion.js       # enlaces, rutas hash y visibilidad según sesión
├── hooks/
│   ├── useSesion.js        # sesión resuelta antes de pintar; cola de cambios
│   ├── useRuta.js          # rutas hash, títulos, foco y redirecciones
│   ├── usePanel.js         # carga parcelas + alertas en paralelo y recarga
│   └── useMeteo.js         # previsión del panel, firma de parcelas y recarga
├── utilidades/             # funciones puras: sin Supabase ni DOM
│   ├── alertas.js          # UMBRALES, umbralesDeParcela y evaluarParcela
│   ├── meteo.js            # códigos WMO, resumen 24 h, avisos y riego
│   ├── csv.js              # nombreArchivo
│   └── geometria.js        # validación GeoJSON, color, centroide y bounds
├── datos/                  # acceso a Supabase y exportación al navegador
│   ├── supabase.js         # sesión, login, registro, OAuth y errores de auth
│   ├── parcelas.js         # CRUD de parcelas + inserción de ejemplos
│   ├── lecturas.js         # historial y guardado de lecturas
│   ├── alertas.js          # consulta, resolución y descarte de alertas
│   ├── cultivos.js         # catálogo de cultivos
│   ├── meteo.js            # Open-Meteo: URL, normalización y caché
│   ├── borrador.js         # borrador del formulario de parcela en sessionStorage
│   ├── csv.js              # generación y descarga de CSV
│   └── datosEjemplo.js     # parcelas y lecturas del botón de demo
└── componentes/
    ├── vistas/             # páginas completas: Inicio, Acceso, Panel, Mapa, Privacidad
    ├── layout/             # estructura compartida: Cabecera, Pie, Logo
    ├── parcelas/           # formulario, listas, diálogos, ficha e IconoClima (SVG de código WMO)
    ├── Dialogo.jsx         # diálogo base, compartido por los modales
    ├── Resumen.jsx         # contadores derivados del panel
    ├── AlertasActivas.jsx  # resolver / descartar
    ├── GraficoHumedad.jsx  # Chart.js con franjas de umbral
    └── enlaces.js          # enlaces externos compartidos
docs/legacy/                # documentación histórica; no es fuente de verdad
.opencode/ / opencode.json / skills-lock.json  # configuración de OpenCode
dist/                       # generado por Vite, ignorado por Git
```

La convención es sencilla: `vistas/` contiene lo que se ve en cada ruta, `layout/` la estructura repetida en todas, `parcelas/` los componentes de esa entidad, y la raíz de `componentes/` las piezas compartidas. `utilidades/` guarda lógica pura reutilizable; `datos/` concentran las llamadas a Supabase y la descarga de archivos. No existen `server.js`, `Dockerfile`, carpetas `db/` ni endpoints `/api/*`.

## Arquitectura y rutas

- **Rutas por hash** ([`src/hooks/useRuta.js`](src/hooks/useRuta.js)): `#/inicio`, `#/acceso`, `#/panel`, `#/mapa`, `#/privacidad` y `#/acceso?tab=registro`. Sin sesión, `#/panel` y `#/mapa` redirigen a acceso; con sesión, acceso redirige a panel. Privacidad es pública. Se actualizan `document.title`, el foco del título y un anuncio `aria-live`.
- **Sesión** ([`src/hooks/useSesion.js`](src/hooks/useSesion.js)): se resuelve con `getSession()` antes de pintar para evitar parpadeo, ignora el `INITIAL_SESSION` posterior del listener y serializa los cambios en una cola. Mientras no se conozca, `App.jsx` muestra una pantalla de arranque.
- **Datos** ([`src/hooks/usePanel.js`](src/hooks/usePanel.js)): `usePanel` carga parcelas y alertas con `Promise.allSettled`, descarta respuestas obsoletas con `generacionRef` y expone `recargar()` tras cada cambio. Las vistas solo reciben props.
- **Mapa** ([`src/componentes/vistas/Mapa.jsx`](src/componentes/vistas/Mapa.jsx)): se monta solo en `#/mapa`, inicializa Leaflet con `useEffect` y refs, carga Geoman de forma dinámica y limpia mapa y listeners al salir. El formulario global se convierte en panel lateral en esta vista para no bloquear el dibujo.
- **Base de datos:** `profiles`, `cultivos`, `parcelas`, `lecturas` y `alertas`, filtradas por `auth.uid()` mediante RLS. `user_id` lo pone el `default auth.uid()` de la tabla y el cliente nunca lo envía. La vista `parcelas_con_umbrales` expone los umbrales efectivos (personalizados > cultivo > históricos).
- **Meteo:** [`src/datos/meteo.js`](src/datos/meteo.js) consulta `https://api.open-meteo.com/v1/forecast` desde el navegador con las coordenadas de cada parcela, sin proxy ni clave. Las peticiones se agrupan por coordenadas redondeadas y se trocean en lotes de 50; una caché de 20 minutos en memoria y `localStorage` (`agrimind:meteo:v1`) evita llamadas repetidas y se purga a los 7 días. [`src/utilidades/meteo.js`](src/utilidades/meteo.js) es puro: traduce los códigos WMO y deriva avisos y recomendaciones. `useMeteo` carga solo con el panel visible y no bloquea la tabla; un fallo de Open-Meteo no rompe parcelas ni alertas. El servicio es gratuito para uso no comercial (≈10.000 peticiones/día); se envía solo la coordenada, nunca el usuario ni el nombre de la parcela. Atribución obligatoria: «Datos meteorológicos de Open-Meteo (CC BY 4.0)».

### Semáforo y alertas

[`evaluarParcela()`](src/utilidades/alertas.js) es una función pura y no consulta la BD. Los umbrales históricos son 20 / 30 / 70 / 80 y se pueden ajustar por cultivo o por parcela:

| Humedad del suelo | Estado | Mensaje |
|---|---|---|
| < umbral crítico bajo | 🔴 rojo | Humedad crítica: riega hoy |
| Entre crítico bajo y mínimo óptimo | 🟡 amarillo | Humedad baja: planifica el riego |
| Entre mínimo y máximo óptimos | 🟢 verde | Sin incidencias |
| Entre máximo óptimo y crítico alto | 🟡 amarillo | Exceso de agua: evita regar |
| > umbral crítico alto | 🔴 rojo | Encharcamiento: revisa el drenaje |

Si cambias los umbrales históricos, actualiza también los tokens de color de `src/estilos/tokens.css`, las franjas `bandasUmbral` de `src/componentes/GraficoHumedad.jsx` y los valores por defecto de `supabase/schema.sql`. Cada alerta guarda su causa.

**Meteo y recomendación de riego:** `evaluarRiegoConMeteo(parcela, prevision)` reutiliza `evaluarParcela()` y `umbralesDeParcela()` y le pasa `prevision.evaluacion.probabilidadLluvia24h`; con lluvia ≥ 60 % el mensaje de humedad baja pasa a «Espera a la lluvia prevista». Los avisos meteorológicos son orientativos (lluvia, tormenta, rachas, helada, calor, UV, ET0, nieve y niebla) y no sustituyen a los avisos oficiales. Los umbrales viven en `UMBRALES_METEO` (`src/utilidades/meteo.js`).

**Flujo al guardar una lectura** ([`src/datos/lecturas.js`](src/datos/lecturas.js)): el cliente inserta la lectura y el trigger `on_lectura_inserted` de la BD calcula el estado, actualiza la caché de la parcela y crea o actualiza la alerta en una sola escritura atómica. Existe un índice único parcial `(parcela_id, tipo) where estado = 'activa'` con `ON CONFLICT` que evita duplicados por doble clic o pestañas concurrentes: **no lo elimines**.

## Variables de entorno y seguridad

| Variable | Dónde | Pública | Uso |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env` local y Vercel | Sí | URL del proyecto Supabase |
| `VITE_SUPABASE_ANON_KEY` | `.env` local y Vercel | Sí, por diseño | Clave pública; segura **solo mientras RLS esté activo** |

- Nunca uses la clave `service_role` en el cliente ni la subas a Git: `.env` está en `.gitignore` y solo se versiona `.env.example`.
- Open-Meteo no necesita clave. Envía solo coordenadas redondeadas: no añadas `apikey`, `service_role`, variables `VITE_*`, `user_id` ni el nombre de la parcela a la petición.
- `user_id` lo rellena el `default auth.uid()` de la tabla; el cliente nunca lo envía.
- Si se añade un asistente IA, la clave del modelo irá solo en variables de entorno de Vercel **sin** prefijo `VITE_`.
- Tras cualquier cambio de esquema, pasa los *advisors* de seguridad de Supabase.

## Despliegue en Vercel

1. Importa el repositorio desde GitHub: Vercel detecta Vite automáticamente, sin `vercel.json`.
2. Añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en *Settings → Environment Variables*.
3. En Supabase → *Authentication → URL Configuration*, registra la URL de Vercel como **Site URL** y añádela a **Redirect URLs**.
4. Cada push a la rama principal despliega solo. El enlace de producción se obtiene en el dashboard de Vercel.
5. El plan gratuito de Supabase pausa proyectos inactivos: reactívalo antes de una demo.

## Documentación y entorno de desarrollo

La memoria del proyecto, el enunciado de la tarea, la justificación de herramientas de IA y los registros de prompts se conservan en [`docs/legacy/`](docs/legacy/) como referencia histórica. El estado actual del proyecto se describe en este README; la fuente de verdad del código es `src/` y `package.json`.

[`opencode.json`](opencode.json) configura el plugin **Dynamic Context Pruning** (DCP) y los MCPs remotos de **Supabase** (limitado por `project_ref` y `features`) y **Vercel**. Las skills locales se listan en `skills-lock.json` y viven en `.opencode/skills/` (entre ellas `supabase`, `frontend-design` y `supabase-postgres-best-practices`). El proveedor de modelos se conecta desde OpenCode (`/connect`, `/models`); no se guardan claves en el repositorio. No instalar MCPs ni skills que no se vayan a usar.

## Trabajo futuro

- **Extras opcionales:** asistente IA con la clave del modelo en Vercel (sin prefijo `VITE_`) o consulta por voz con Web Speech API.
- Fuera de alcance: pasarela de pago, sensores IoT reales, procesado propio de imágenes Sentinel, CNN, aprendizaje por refuerzo, cooperativas multiusuario, app móvil nativa y modo sin conexión.

Las reglas para agentes que trabajen en este repositorio están en [`AGENTS.md`](AGENTS.md).
