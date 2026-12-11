# avisos-meteo Specification

## Purpose

Define avisos y recomendaciones agrarias derivadas de la previsión meteorológica, con umbrales explícitos y funciones puras que no dependen de Supabase ni del DOM.

## Requirements

### Requirement: Evaluación pura de avisos meteorológicos

La evaluación SHALL ser una función pura, determinista y sin acceso a red, Supabase o DOM, que reciba una previsión normalizada y devuelva avisos, recomendaciones y el resumen de las próximas 24 h.

#### Scenario: Misma entrada, misma salida

- **WHEN** se evalúa dos veces la misma previsión
- **THEN** se obtienen los mismos avisos, recomendaciones, probabilidad y lluvia prevista

#### Scenario: Previsión incompleta

- **WHEN** faltan series horarias o diarias
- **THEN** la función devuelve una lista vacía o parcial sin lanzar excepciones

### Requirement: Ventana de 24 horas

El resumen SHALL calcular la probabilidad máxima de lluvia y la precipitación total desde la hora actual de la previsión hasta 24 horas después, sin usar la hora local del navegador.

#### Scenario: Ventana completa

- **WHEN** la previsión tiene horas suficientes
- **THEN** la probabilidad es el máximo de `precipitation_probability` y la lluvia es la suma de `precipitation` en 24 entradas horarias

#### Scenario: Cambio de hora

- **WHEN** la ventana cruza un cambio de hora o la zona horaria de la parcela difiere de la del navegador
- **THEN** el cálculo sigue usando las horas ISO devueltas por Open-Meteo

### Requirement: Avisos de lluvia y tormenta

La evaluación SHALL generar avisos cuando la lluvia prevista o el código WMO superen los umbrales definidos.

#### Scenario: Lluvia intensa

- **WHEN** la lluvia acumulada en 24 h es de 20 mm o más
- **THEN** se genera un aviso de lluvia intensa con recomendación de revisar el drenaje y posponer tratamientos
- **AND** con 40 mm o más el nivel es de peligro

#### Scenario: Tormenta

- **WHEN** alguna hora de las próximas 24 h tiene un código WMO de tormenta (95, 96, 97 o 99)
- **THEN** se genera un aviso de tormenta; los códigos 96, 97 y 99 son de nivel peligro

### Requirement: Avisos de viento

La evaluación SHALL generar avisos por rachas máximas en las próximas 24 h.

#### Scenario: Rachas fuertes

- **WHEN** la racha máxima prevista es de 60 km/h o más
- **THEN** se genera un aviso de viento con recomendación de asegurar estructuras y proteger cultivos
- **AND** con 90 km/h o más el nivel es de peligro

### Requirement: Avisos de helada y calor

La evaluación SHALL generar avisos por temperatura mínima y máxima del día actual.

#### Scenario: Helada

- **WHEN** la temperatura mínima prevista es de 0 °C o menos
- **THEN** se genera un aviso de helada
- **AND** con -3 °C o menos el nivel es de peligro

#### Scenario: Calor

- **WHEN** la temperatura máxima prevista es de 35 °C o más
- **THEN** se genera un aviso de calor
- **AND** con 40 °C o más el nivel es de peligro

### Requirement: Avisos de radiación y demanda hídrica

La evaluación SHALL generar avisos por UV máximo y por ET0 alta con lluvia escasa.

#### Scenario: UV alto

- **WHEN** el UV máximo del día es de 8 o más
- **THEN** se genera un aviso de UV con recomendación de evitar labores al mediodía
- **AND** con 11 o más el nivel es de peligro

#### Scenario: Demanda hídrica

- **WHEN** la ET0 del día es de 5 mm o más y la lluvia del día es menor de 1 mm
- **THEN** se genera un aviso de demanda hídrica con recomendación de revisar el riego

### Requirement: Avisos de nieve, niebla y lluvia útil

La evaluación SHALL generar avisos informativos para nieve, niebla y lluvia suficiente para retrasar el riego.

#### Scenario: Nieve o niebla

- **WHEN** alguna hora de las próximas 24 h tiene un código WMO de nieve (71, 73, 75, 77, 85 u 86) o de niebla (45 o 48)
- **THEN** se genera un aviso informativo con la recomendación correspondiente

#### Scenario: Lluvia útil

- **WHEN** la probabilidad de lluvia en 24 h es de 60 % o más y la lluvia prevista es de 5 mm o más
- **THEN** se genera un aviso informativo que recomienda retrasar el riego

### Requirement: Recomendaciones agrarias sin duplicados

Cada aviso SHALL incluir una recomendación agraria en español y la evaluación SHALL devolver una lista de recomendaciones sin duplicados.

#### Scenario: Varios avisos

- **WHEN** se activan varios avisos con la misma recomendación
- **THEN** la lista final contiene esa recomendación una sola vez

### Requirement: Integración con la recomendación de riego existente

La interfaz SHALL usar `evaluarParcela` con la probabilidad de lluvia de 24 h para la recomendación de riego, sin cambiar su firma, su pureza ni el estado persistido de la parcela.

#### Scenario: Humedad baja con lluvia

- **WHEN** la humedad está por debajo del umbral bajo y la probabilidad de lluvia en 24 h es de 60 % o más
- **THEN** la recomendación muestra «Espera a la lluvia prevista» con la causa de la previsión

#### Scenario: Humedad baja sin lluvia

- **WHEN** la humedad está por debajo del umbral bajo y la probabilidad de lluvia es menor de 60 %
- **THEN** la recomendación mantiene «Humedad baja: planifica el riego»

#### Scenario: Sin lectura o sin previsión

- **WHEN** la parcela no tiene humedad o no tiene previsión
- **THEN** la recomendación mantiene el comportamiento actual sin errores

### Requirement: Descripción de códigos WMO

La interfaz SHALL traducir los códigos WMO a descripciones en español y SHALL usar una descripción segura para códigos desconocidos.

#### Scenario: Código conocido

- **WHEN** el código es 0
- **THEN** la descripción es «Cielo despejado»

#### Scenario: Código desconocido

- **WHEN** el código no está en el catálogo
- **THEN** la descripción es «Condición desconocida» sin lanzar errores
