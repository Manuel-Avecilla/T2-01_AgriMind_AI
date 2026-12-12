# Spec Delta

## Purpose

Muestra en el panel la previsión de Open-Meteo para la ubicación de cada parcela, con detalle por parcela, caché y estados de error no bloqueantes.

## RENAMED Requirements

- FROM: `### Requirement: Columna Meteo en la tabla de parcelas`
- TO: `### Requirement: Columna Tiempo en la tabla de parcelas`

## MODIFIED Requirements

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

## ADDED Requirements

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