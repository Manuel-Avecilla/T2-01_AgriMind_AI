# meteorologia-parcelas Specification

## Purpose

Muestra en el panel la previsión de Open-Meteo para la ubicación de cada parcela, con detalle por parcela, caché y estados de error no bloqueantes.

## Requirements

### Requirement: Consulta por lotes de la previsión por parcela

El panel SHALL obtener la previsión de Open-Meteo para las parcelas que tengan latitud y longitud, agrupando coordenadas en una o varias peticiones y sin enviar claves de API.

#### Scenario: Varias parcelas con coordenadas

- **WHEN** el panel se abre con parcelas que tienen latitud y longitud
- **THEN** se realiza una petición a `https://api.open-meteo.com/v1/forecast` con las coordenadas separadas por comas, `timezone=auto` y `forecast_days=7`
- **AND** cada parcela recibe la previsión de su coordenada

#### Scenario: Coordenadas repetidas

- **WHEN** dos parcelas comparten la misma coordenada redondeada
- **THEN** la coordenada se envía una sola vez y la respuesta se reutiliza para ambas parcelas

#### Scenario: Muchas parcelas

- **WHEN** hay más parcelas con coordenadas que el máximo por petición
- **THEN** las coordenadas se reparten en peticiones sucesivas y una petición fallida no impide mostrar las demás

#### Scenario: Sin coordenadas

- **WHEN** ninguna parcela tiene latitud y longitud
- **THEN** no se realiza ninguna petición meteorológica y el panel sigue funcionando

### Requirement: Previsión normalizada y en hora local

La previsión de cada parcela SHALL normalizarse a un contrato estable con datos actuales, horarios y diarios, en °C, km/h, mm, % e índice UV, usando la zona horaria devuelta por Open-Meteo.

#### Scenario: Datos actuales y diarios

- **WHEN** la API responde correctamente
- **THEN** la parcela expone temperatura, sensación, humedad relativa, precipitación, código WMO, viento, rachas y si es de día
- **AND** expone siete días con máximas, mínimas, lluvia, probabilidad máxima, viento, rachas, UV, salida y puesta de sol y ET0

#### Scenario: Series horarias

- **WHEN** la API devuelve las horas de la previsión
- **THEN** la parcela expone las series horarias de temperatura, probabilidad de lluvia, precipitación, código WMO, viento, rachas, UV y humedad y temperatura del suelo
- **AND** las horas se interpretan con la zona horaria de la parcela, no con la del navegador

### Requirement: Caché con caducidad y reintento

El panel SHALL reutilizar previsiones durante 20 minutos en memoria y `localStorage`, y SHALL permitir reintentar sin bloquear el resto del panel.

#### Scenario: Caché fresca

- **WHEN** se abre el panel y existe una previsión de menos de 20 minutos
- **THEN** no se hace una nueva petición y se muestran los datos cacheados

#### Scenario: Caché caducada

- **WHEN** la previsión cacheada tiene 20 minutos o más
- **THEN** se solicita una actualización

#### Scenario: Fallo con caché previa

- **WHEN** la petición falla y existe una previsión cacheada anterior
- **THEN** se muestran los datos anteriores marcados como no actualizados y un aviso reintentable

#### Scenario: localStorage no disponible

- **WHEN** el navegador bloquea o no soporta `localStorage`
- **THEN** la consulta sigue funcionando con la caché en memoria

### Requirement: Columna Tiempo en la tabla de parcelas

La tabla SHALL mostrar una columna Tiempo por parcela, con cabecera y etiqueta de la vista móvil llamadas «Tiempo», con un resumen compacto y un acceso al detalle. El icono del estado meteorológico SHALL ser un SVG inline decorativo (`aria-hidden="true"`), sin emojis.

#### Scenario: Parcela con previsión

- **WHEN** la parcela tiene coordenadas y previsión disponible
- **THEN** la celda muestra un icono SVG del código meteorológico con nombre accesible, la temperatura actual y la probabilidad máxima de lluvia en 24 h
- **AND** la celda es un botón que abre el diálogo Meteo de esa parcela

#### Scenario: Parcela sin ubicación

- **WHEN** la parcela no tiene latitud o longitud
- **THEN** la celda muestra «Sin ubicación» sin error y sin lanzar una petición para esa parcela

#### Scenario: Carga o error

- **WHEN** la previsión de la parcela aún se está cargando o no está disponible
- **THEN** la celda muestra un estado de carga o «No disponible» y el resto de la tabla sigue operativo

#### Scenario: Cabecera renombrada

- **WHEN** se renderiza la tabla del panel en escritorio o en la vista móvil de fichas
- **THEN** la cabecera de la columna meteorológica se titula «Tiempo» (antes «Meteo») y la etiqueta móvil correspondiente es «Tiempo»

### Requirement: Diálogo de detalle meteorológico

El diálogo SHALL mostrar la previsión completa de la parcela y mantener el foco, el cierre con Escape y los estados de carga, error y sin ubicación del resto de diálogos.

#### Scenario: Detalle con datos

- **WHEN** el usuario abre el diálogo de una parcela con previsión
- **THEN** ve el tiempo actual, las próximas 24 h, los 7 días, la humedad y temperatura del suelo, los avisos, las recomendaciones y la recomendación de riego con la probabilidad de lluvia
- **AND** puede cerrar con Escape o con el botón Cerrar

#### Scenario: Detalle sin ubicación

- **WHEN** el usuario abre el diálogo de una parcela sin latitud o longitud
- **THEN** ve un estado vacío claro con una acción para editar la parcela

#### Scenario: Detalle con error

- **WHEN** la previsión no se puede cargar
- **THEN** el diálogo muestra el error y un botón de reintento sin cerrarse

### Requirement: Atribución de Open-Meteo

La interfaz SHALL mostrar la atribución a Open-Meteo con enlace a `https://open-meteo.com/` siempre que muestre datos meteorológicos.

#### Scenario: Atribución visible

- **WHEN** el panel o el diálogo muestran datos de Open-Meteo
- **THEN** aparece el texto «Weather data by Open-Meteo.com» o equivalente en español con un enlace a `open-meteo.com`
- **AND** el enlace se abre en una pestaña nueva sin exponer la ventana de origen

### Requirement: Fallos meteorológicos no bloqueantes

Un fallo de Open-Meteo SHALL NOT impedir la carga de parcelas o alertas ni mostrar el panel como error global.

#### Scenario: API caída

- **WHEN** Open-Meteo devuelve un error de red o HTTP
- **THEN** las parcelas y alertas siguen visibles y aparece un aviso meteorológico reintentable

#### Scenario: Respuesta parcial

- **WHEN** una petición por lotes falla y otras responden
- **THEN** se muestran las previsiones disponibles y se indica qué parcelas no se pudieron actualizar

### Requirement: Privacidad y ausencia de secretos

La integración SHALL enviar a Open-Meteo solo coordenadas públicas de las parcelas, sin claves, tokens ni datos de usuario.

#### Scenario: Petición sin credenciales

- **WHEN** el navegador construye la petición
- **THEN** la URL no contiene `apikey`, `service_role` ni variables `VITE_*`
- **AND** no se envía el `user_id` ni el nombre de la parcela

### Requirement: Aviso de privacidad sobre el servicio externo

La vista de Privacidad SHALL informar de que las coordenadas de las parcelas se envían a Open-Meteo para obtener la previsión.

#### Scenario: Nota visible

- **WHEN** el usuario abre la vista de Privacidad
- **THEN** lee que las coordenadas se envían a Open-Meteo y que no se envían datos de la cuenta

### Requirement: Iconos SVG de código meteorológico

La interfaz SHALL representar los códigos meteorológicos con iconos SVG inline minimalistas definidos en un único componente, sin emojis y sin dependencias externas. Los SVG SHALL ser decorativos (`aria-hidden="true"`), escalan con la fuente (`1em`) y heredan el color del texto (`currentColor`), y SHALL incluir un icono para códigos desconocidos.

#### Scenario: Código conocido

- **WHEN** una parcela muestra un código WMO del catálogo (por ejemplo 0, 45, 61, 71 o 95)
- **THEN** la celda de la tabla, la etiqueta de tiempo del diálogo y el bloque «Ahora» muestran el icono SVG correspondiente a ese grupo meteorológico

#### Scenario: Código desconocido

- **WHEN** el código meteorológico no está en el catálogo o falta
- **THEN** se muestra el icono SVG de «condición desconocida» sin lanzar errores y la etiqueta textual sigue siendo «Condición desconocida»

#### Scenario: Sin emojis en la UI meteorológica

- **WHEN** se revisa el código de la tabla de parcelas y del diálogo meteorológico
- **THEN** no aparece ningún emoji (incluido el 💧 de la lista de 7 días, sustituido por un SVG de gota) en la UI de ese contexto

#### Scenario: Accesibilidad preservada

- **WHEN** un lector de pantalla recorre la celda meteorológica o el diálogo
- **THEN** los SVG son ignorados (`aria-hidden="true"`) y la información sigue disponible mediante el `aria-label` del botón («Ver previsión de {nombre}: …») y los textos visibles
