# Verification — update-tiempo-iconos-svg

- **Rama:** main (única; sin push, sin commit por parte del tester)
- **Fecha:** 2026-12-12
- **Veredicto:** APROBADO
- **Entorno de smoke:** `vite dev` en `http://localhost:5199` (Build exitoso), Chrome (Playwright MCP, chrome-for-testing v1259), Supabase real `gynmkklankmfntvltlcj` con cuenta de prueba creada durante la verificación (`agrind.tester.qa@gmail.com`, confirmada vía SQL; las 4 parcelas QA insertadas se han borrado al terminar; la cuenta de auth se deja intacta — el orquestador decide si la conserva para demos o la elimina).

## 2.1 Comprobaciones automáticas

| Comprobación | Resultado |
|---|---|
| `node node_modules/vite/bin/vite.js build` | Exit 0 (`✓ built in 3.45s`; único aviso: tamaño de chunk >500 kB, preexistente) |
| `npx --no-install openspec validate update-tiempo-iconos-svg --strict` | Exit 0 (`Change 'update-tiempo-iconos-svg' is valid`) |
| Grep emojis meteorológicos en `src/` (☀️ 🌤️ ⛅ ☁️ 🌫️ 🌦️ 🌧️ 🌨️ ⛈️ ❓ 💧) | 0 coincidencias en los 11 emojis (búsqueda literal uno a uno + rango Unicode \u{1F300}-\u{1FAFF}, \u{2600}-\u{27BF}, \u{FE0F}) |
| `git diff --stat` | Solo 4 archivos: `DialogoMeteo.jsx`, `ListaParcelas.jsx`, `meteo.css`, `utilidades/meteo.js` (+ archivo nuevo `IconoClima.jsx` sin trackear). **No** toca `supabase/schema.sql` ni `src/datos/` |
| Extra: bundle `dist/` | Sin emojis del contexto meteorológico; el único carácter emoji del bundle es ⚠️ (U+26A0) de un aviso de dependencia («Node.js 20 and below is deprecated»), ajeno a este cambio |
| Extra: grep `.icono` en `src/` | Sin consumidores del campo eliminado (solo `src/estilos/controles.css` usa la clase `.btn.icono`, no meteorológica) |

## 2.2 Matriz de trazabilidad de escenarios (smoke en navegador)

Método: la app real contra Supabase real; para los códigos WMO concretos se interceptó `https://api.open-meteo.com/**` con `page.route` devolviendo `weather_code` controlado por latitud (37.769→0, 37.389→45, 41.652→61, 1.071→71, 1.095→95, 1.999→999) y se purgó la caché `agrimind:meteo:v1` entre pruebas.

| Requisito / escenario | Evidencia | Resultado |
|---|---|---|
| Cabecera renombrada («Tiempo» escritorio) | Snapshot ARIA: `columnheader "Tiempo"`; `git diff` `<th className="num">Tiempo` | OK |
| Cabecera renombrada («Tiempo» móvil) | Viewport 360 px: `td[data-label="Tiempo"]`, `::before` content `"Tiempo"`; captura `evidencia/panel-movil-360.png` | OK |
| Parcela con previsión (icono SVG + temp + prob. + botón→diálogo) | Celdas con `<svg viewBox="0 0 24 24" width="1em" stroke="currentColor" aria-hidden="true" focusable="false">`; botón abre diálogo (título «Meteo de QA code 95», cierre con Escape) | OK |
| Código conocido 0 → sol | Trazo `M12 2.5v3…` (círculo+rayos), title «Cielo despejado» | OK |
| Código conocido 45 → niebla | Trazo `M5 18.5h14M8 21.5h8`, title «Niebla» | OK |
| Código conocido 61 → lluvia | Trazo `M8.5 17v3M12 18v3M15.5 17v3`, title «Lluvia ligera» | OK |
| Código conocido 71 → nieve | Trazo `M8.3 16.5v4…`, title «Nieve ligera» | OK |
| Código conocido 95 → tormenta | Trazo `M13.8 13.2…` (rayo), title «Tormenta»; bloque «Ahora» del diálogo con SVG tormenta | OK |
| Código desconocido (999) | Icono «desconocido» (círculo r=9 + signo ?), title «Condición desconocida», sin errores en consola; tolerante también con null (celda sin ubicación no lanza) | OK |
| Ausencia de emojis (incluido 💧) | `emojiEnBody=false` en tabla, diálogo y panel; 💧 sustituido por SVG gota en las 7 filas de la lista (`gotasSvg=7`); grep src = 0 | OK |
| aria-hidden en SVG + aria-label intacto | Todos los SVG `aria-hidden="true"` `focusable="false"`; aria-labels: «Ver previsión de {nombre}: {temp}, {prob} de lluvia en 24 h, {n} avisos» | OK |
| Carga | Estado «Cargando…» con `aria-busy` durante la carga real (observado en la primera carga) | OK |
| Error | Con Open-Meteo abortado (`route.abort`): celdas «—No disponible», aria-label «…no disponible», tabla completa operativa (7 filas), sin errores no controlados | OK |
| Sin ubicación | Parcela con latitud NULL: celda «Sin ubicación», sin botón ni petición para ella | OK |
| Diálogo sin regresión | Título «Meteo de {nombre}» (decisión aprobada: no cambia), 15 SVG todos aria-hidden, 7 etiquetas de tiempo con SVG, cierre con Escape | OK |

## 2.3 Accesibilidad básica

- Árbol de accesibilidad real (Chrome CDP `Accessibility.getFullAXTree`): 518 nodos, **0 nodos imagen/graphic** → los SVG decorativos no se exponen como contenido.
- Los 6 botones de previsión conservan su nombre accesible «Ver previsión de {nombre}: …» (verificado también en el snapshot ARIA de Playwright).
- La parcela sin ubicación no genera botón fantasma (texto «Sin ubicación» plano).

## Incidencias

Ninguna. Sin regresiones detectadas en tabla, diálogo, alerts ni navegación.

## Observaciones

- La cuenta de prueba `agrind.tester.qa@gmail.com` queda en el proyecto Supabase (sin parcelas tras la limpieza). El orquestador puede eliminarla o reutilizarla.
- El aviso de chunk >500 kB del build es preexistente (no introducido por este cambio).
- Capturas de evidencia en `openspec/changes/update-tiempo-iconos-svg/evidencia/` (escritorio, móvil 360 px, diálogo móvil).
