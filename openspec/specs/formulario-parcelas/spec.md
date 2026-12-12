# formulario-parcelas Specification

## Purpose

El formulario de parcela del panel obtiene la ubicación exclusivamente del dibujo en el mapa (sin entrada manual de latitud/longitud), preserva los datos del formulario de alta durante el viaje panel → mapa → panel mediante un borrador en `sessionStorage`, y garantiza que editar una parcela desde la página del mapa actualice el registro existente sin duplicarlo.

## Requirements

### Requirement: Ubicación obtenida solo del dibujo en el formulario del panel

El formulario de parcela del panel (alta y edición, fuera de la página del mapa) SHALL NOT ofrecer entrada manual de latitud y longitud. La ubicación SHALL mostrarse en solo lectura y fijarse exclusivamente desde el dibujo en el mapa, siendo opcional.

#### Scenario: Formulario de alta sin ubicación

- **WHEN** el usuario abre el formulario de alta de parcela desde el panel y nunca ha dibujado
- **THEN** no hay inputs editables de latitud/longitud
- **AND** se muestra el estado «Sin ubicación» con un botón opcional «Dibujar parcela»

#### Scenario: Formulario de edición con ubicación previa

- **WHEN** el usuario abre la edición de una parcela que ya tiene latitud y longitud
- **THEN** ve la ubicación en solo lectura con sus coordenadas actuales
- **AND** puede pulsar «Dibujar parcela» para reemplazarla

#### Scenario: Guardar sin ubicación sigue siendo válido

- **WHEN** el usuario guarda una parcela del panel sin haber dibujado
- **THEN** la parcela se crea o actualiza con latitud y longitud `null`
- **AND** la app sigue funcionando: la columna Tiempo muestra «Sin ubicación» y no se lanza petición meteorológica para esa parcela

#### Scenario: Almacenamiento del navegador bloqueado

- **WHEN** `sessionStorage` está bloqueado o no disponible
- **THEN** el formulario funciona sin lanzar errores
- **AND** el botón «Dibujar parcela» navega al mapa y el flujo de dibujo sigue operativo, sin preservación del borrador

### Requirement: Captura de ubicación desde el panel

Al pulsar «Dibujar parcela» en el formulario del panel, la app SHALL navegar a `#/mapa?dibujar=1`, activar un modo de captura con herramientas de dibujo y devolver al panel la ubicación calculada como centro del dibujo.

#### Scenario: Dibujo completado

- **WHEN** el usuario llega al mapa con `?dibujar=1`, dibuja un polígono o rectángulo válido y pulsa «Usar ubicación y volver»
- **THEN** se navega de vuelta a `#/panel`
- **AND** el centro del dibujo (`centroideDePolygon`, 6 decimales) queda registrado como ubicación pendiente para el formulario

#### Scenario: Botón de volver deshabilitado sin geometría

- **WHEN** el modo de captura está activo y no hay geometría válida dibujada
- **THEN** el botón «Usar ubicación y volver» está deshabilitado

#### Scenario: Cancelar la captura

- **WHEN** el usuario pulsa «Cancelar» en el modo de captura
- **THEN** se navega a `#/panel` sin escribir ubicación alguna
- **AND** no queda ningún estado de dibujo activo en el mapa

#### Scenario: Refresco en la ruta de captura

- **WHEN** el usuario recarga la página estando en `#/mapa?dibujar=1`
- **THEN** el modo de captura se reactiva con las herramientas de dibujo disponibles

#### Scenario: Cambio de sesión durante la captura

- **WHEN** cambia la sesión autenticada
- **THEN** el modo de captura se cierra y el borrador pendiente se elimina

### Requirement: Preservación del borrador del formulario de alta

El viaje panel → mapa → panel iniciado desde «Dibujar parcela» SHALL preservar los datos escritos en el formulario de alta, sin dejar estado colgado si el usuario cancela o abandona el flujo.

#### Scenario: Recuperación tras dibujar

- **WHEN** el usuario rellena el formulario de alta, pulsa «Dibujar parcela», dibuja y vuelve al panel
- **AND** abre de nuevo el formulario de alta
- **THEN** los campos nombre, cultivo, tipo de suelo, superficie, humedad, umbrales, notas y color se restauran
- **AND** la ubicación de solo lectura muestra las coordenadas del dibujo

#### Scenario: Recuperación tras cancelar

- **WHEN** el usuario pulsa «Dibujar parcela» y cancela la captura en el mapa
- **AND** vuelve a abrir el formulario de alta
- **THEN** los campos escritos se restauran y la ubicación sigue «Sin ubicación»

#### Scenario: Borrador caducado

- **WHEN** el borrador guardado tiene más de 60 minutos
- **THEN** se ignora y se purga al consumirlo; el formulario se abre vacío

#### Scenario: Borrador de otro propósito

- **WHEN** existe un borrador de propósito «crear» y el usuario abre la edición de otra parcela
- **THEN** el borrador no se consume ni sobrescribe los campos de la edición

### Requirement: Edición desde el mapa no duplica la parcela

El botón «Editar parcela» de la página del mapa SHALL editar la parcela existente: el formulario debe entrar en modo edición y guardar con `actualizarParcela` sobre el registro seleccionado, sin crear parcelas nuevas.

#### Scenario: Editar y guardar

- **WHEN** el usuario pulsa «Editar parcela» en la ficha del mapa, modifica datos y/o la forma y guarda
- **THEN** el diálogo se titula «Editar {nombre}» y el botón principal es «Guardar cambios»
- **AND** el número de parcelas no aumenta y la parcela existente refleja los cambios

#### Scenario: Editar sin dibujo previo no entra en modo edición

- **WHEN** la parcela seleccionada no tiene geometría válida y el usuario intenta editar su forma
- **THEN** se muestra el aviso «Esta parcela todavía no tiene un dibujo que se pueda editar.»
- **AND** no se crea ninguna parcela nueva
