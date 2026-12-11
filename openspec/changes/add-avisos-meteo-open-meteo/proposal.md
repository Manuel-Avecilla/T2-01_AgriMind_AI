# Proposal

## Why

El panel ya guarda la ubicación y la humedad de cada parcela, pero no consulta la previsión meteorológica. Sin ella, las recomendaciones de riego ignoran la lluvia próxima y el usuario no ve heladas, tormentas, viento, calor o UV que afectan al cultivo. Open-Meteo ofrece previsiones abiertas, sin clave y con cobertura para las coordenadas ya guardadas.

## What Changes

- Nueva capa de datos `src/datos/meteo.js`: consulta a Open-Meteo desde el navegador, por lotes, con coordenadas deduplicadas/redondeadas, `timezone=auto`, `forecast_days=7` y caché de 20 minutos en memoria y `localStorage`.
- Nuevas utilidades puras `src/utilidades/meteo.js`: descripción de códigos WMO, resumen de las próximas 24 h, avisos y recomendaciones agrarias con umbrales explícitos, y recomendación de riego que integra `probabilidadLluvia24h` con `evaluarParcela`.
- Nueva columna compacta **Meteo** en la tabla de parcelas (temperatura actual, icono y probabilidad de lluvia en 24 h) y diálogo de detalle por parcela con tiempo actual, próximas 24 h, 7 días, suelo, avisos, recomendaciones y atribución.
- Estados claros de carga, error reintentable, caché obsoleta y parcela sin coordenadas, sin bloquear parcelas ni alertas.
- Nota de privacidad sobre el envío de coordenadas a Open-Meteo y atribución visible (CC BY 4.0).
- Sin cambios de esquema, RLS, triggers, GRANTs ni dependencias; sin claves ni secretos. La consulta se hace directamente contra la API pública.
- **BREAKING**: ninguna.

## Capabilities

### New Capabilities

- `meteorologia-parcelas`: consulta, caché, normalización y presentación de la previsión de Open-Meteo por parcela en el panel.
- `avisos-meteo`: reglas puras de avisos y recomendaciones derivadas de la previsión y su integración con la recomendación de riego existente.

### Modified Capabilities

- Ninguna. `openspec/specs/` aún no contiene capacidades principales (solo `.gitkeep`), por lo que ambas capacidades son nuevas.

## Impact

- **Datos y utilidades:** `src/datos/meteo.js`, `src/utilidades/meteo.js`, `src/hooks/useMeteo.js`.
- **Interfaz:** `src/componentes/parcelas/ListaParcelas.jsx`, `src/componentes/parcelas/DialogoMeteo.jsx`, `src/componentes/vistas/Panel.jsx`, `src/componentes/vistas/Privacidad.jsx`.
- **Estilos:** `src/estilos/meteo.css`, `src/styles.css`.
- **Documentación:** `README.md`, `AGENTS.md`.
- **Sin cambios:** `supabase/schema.sql`, RLS, triggers, `src/datos/parcelas.js` y `/api/*` (no existe servidor propio).
- **Servicio externo:** `https://api.open-meteo.com/v1/forecast` (plan gratuito no comercial, límites orientativos de 10.000 peticiones/día, 5.000/hora y 600/minuto; atribución CC BY 4.0).
- **Agentes:** backend/datos (utilidades y acceso a Open-Meteo), frontend (hook, tabla, diálogo, estilos y privacidad), tester (verificación) y orquestador (documentación y archivo).
