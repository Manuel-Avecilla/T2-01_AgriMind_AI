# formulario-parcelas Specification

## Purpose

El formulario de parcela del panel obtiene la ubicación exclusivamente del dibujo en el mapa (sin entrada manual de latitud/longitud), preserva los datos del formulario de alta durante el viaje panel → mapa → panel mediante un borrador en `sessionStorage`, y garantiza que editar una parcela desde la página del mapa actualice el registro existente sin duplicarlo.

## Requirements

### Requirement: Ubicación obtenida solo del dibujo en el formulario del panel

El formulario de parcela del panel (alta y edición, fuera de la página del mapa) SHALL NOT ofrecer entrada manual de latitud y longitud. La ubicación SHALL mostrarse en solo lectura y fijarse exclusivamente desde el dibujo en el mapa, siendo opcional. Además, el dibujo realizado en el modo captura del mapa SHALL poder persistirse al confirmar el guardado en el panel.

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
- **THEN** la parcela se crea o actualiza con latitud y longitud `null` (salvo que se conserve la ubicación previa en edición sin cambios de dibujo)
- **AND** la app sigue funcionando: la columna Tiempo muestra «Sin ubicación» y no se lanza petición meteorológica para esa parcela

#### Scenario: Almacenamiento del navegador bloqueado

- **WHEN** `sessionStorage` está bloqueado o no disponible
- **THEN** el formulario funciona sin lanzar errores
- **AND** el botón «Dibujar parcela» navega al mapa y el flujo de dibujo sigue operativo, sin preservación del borrador

#### Scenario: Crear parcela desde el panel con dibujo

- **WHEN** el usuario completa el formulario de alta en el panel, dibuja una geometría válida en el modo captura del mapa, confirma «Usar ubicación y volver» y guarda la parcela
- **THEN** la parcela se crea con `geometria` igual al dibujo realizado
- **AND** `latitud` y `longitud` corresponden al centroide de esa geometría (6 decimales)
- **AND** la parcela aparece en el mapa con esa forma

#### Scenario: Editar parcela desde el panel con nuevo dibujo

- **WHEN** el usuario edita una parcela desde el panel, dibuja una nueva geometría válida en el modo captura y guarda
- **THEN** se actualiza `geometria` con el nuevo dibujo y el centroide se recalcula
- **AND** si el usuario guarda sin realizar un nuevo dibujo, se conserva la geometría anterior

### Requirement: Captura de ubicación desde el panel

Al pulsar «Dibujar parcela» en el formulario del panel, la app SHALL navegar a `#/mapa?dibujar=1`, activar un modo de captura con herramientas de dibujo y devolver al panel la ubicación calculada como centro del dibujo junto con la geometría completa para su persistencia al guardar.

#### Scenario: Dibujo completado

- **WHEN** el usuario llega al mapa con `?dibujar=1`, dibuja un polígono o rectángulo válido y pulsa «Usar ubicación y volver»
- **THEN** se navega de vuelta a `#/panel`
- **AND** el centro del dibujo (`centroideDePolygon`, 6 decimales) y la geometría completa quedan registrados en el borrador para el formulario

#### Scenario: Botón de volver deshabilitado sin geometría

- **WHEN** el modo de captura está activo y no hay geometría válida dibujada
- **THEN** el botón «Usar ubicación y volver» está deshabilitado

#### Scenario: Cancelar la captura

- **WHEN** el usuario pulsa «Cancelar» en el modo de captura
- **THEN** se navega a `#/panel` sin escribir ubicación ni geometría nuevas en el borrador
- **AND** no queda ningún estado de dibujo activo en el mapa

#### Scenario: Refresco en la ruta de captura

- **WHEN** el usuario recarga la página estando en `#/mapa?dibujar=1`
- **THEN** el modo de captura se reactiva con las herramientas de dibujo disponibles

#### Scenario: Cambio de sesión durante la captura

- **WHEN** cambia la sesión autenticada
- **THEN** el modo de captura se cierra y el borrador pendiente se elimina

### Requirement: Preservación del borrador del formulario de alta

El viaje panel → mapa → panel iniciado desde «Dibujar parcela» SHALL preservar los datos escritos en el formulario y la geometría dibujada, sin dejar estado colgado si el usuario cancela o abandona el flujo. El panel SHALL reabrir el formulario al regresar cuando exista un borrador vigente.

#### Scenario: Recuperación tras dibujar

- **WHEN** el usuario rellena el formulario de alta, pulsa «Dibujar parcela», dibuja y vuelve al panel
- **AND** el formulario se reabre automáticamente (o se abre de nuevo)
- **THEN** los campos nombre, cultivo, tipo de suelo, superficie, humedad, umbrales, notas y color se restauran
- **AND** la ubicación de solo lectura muestra las coordenadas del dibujo y la geometría queda disponible para persistir al guardar

#### Scenario: Recuperación tras cancelar

- **WHEN** el usuario pulsa «Dibujar parcela» y cancela la captura en el mapa
- **AND** regresa al panel
- **THEN** el formulario se reabre con los campos escritos restaurados y la ubicación sigue «Sin ubicación» salvo que ya existiera previamente

#### Scenario: Borrador caducado

- **WHEN** el borrador guardado tiene más de 60 minutos
- **THEN** se ignora y se purga al consumirlo; el formulario se abre vacío

#### Scenario: Borrador de otro propósito

- **WHEN** existe un borrador de propósito «crear» y el usuario abre la edición de otra parcela
- **THEN** el borrador no se consume ni sobrescribe los campos de la edición

### Requirement: Edición desde el mapa no duplica la parcela

El botón «Editar parcela» de la página del mapa SHALL editar la parcela existente: el formulario debe entrar en modo edición y guardar con `actualizarParcela` sobre el registro seleccionado, sin crear parcelas nuevas. Los cambios de vértices realizados en el mapa SHALL guardarse al confirmar.

#### Scenario: Editar y guardar

- **WHEN** el usuario pulsa «Editar parcela» en la ficha del mapa, modifica datos y/o la forma y guarda
- **THEN** el diálogo se titula «Editar {nombre}» y el botón principal es «Guardar cambios»
- **AND** el número de parcelas no aumenta y la parcela existente refleja los cambios

#### Scenario: Editar sin dibujo previo no entra en modo edición

- **WHEN** la parcela seleccionada no tiene geometría válida y el usuario intenta editar su forma
- **THEN** se muestra el aviso «Esta parcela todavía no tiene un dibujo que se pueda editar.»
- **AND** no se crea ninguna parcela nueva

### Requirement: Reapertura del formulario al volver del modo captura

El panel SHALL reabrir automáticamente el formulario de parcela al volver desde el modo de captura del mapa cuando exista un borrador vigente, para que el usuario no perciba pérdida del estado del diálogo.

#### Scenario: Volver del mapa con borrador vigente de alta

- **WHEN** el usuario inició “Dibujar parcela” desde el formulario de alta, navegó a `#/mapa?dibujar=1`, completó o canceló la captura y regresó a `#/panel`
- **AND** existe un borrador vigente con `proposito` `crear`
- **THEN** el diálogo de creación se abre automáticamente
- **AND** el formulario se restaura con los campos y, si corresponde, la geometría/ubicación provenientes del borrador

#### Scenario: Volver del mapa con borrador vigente de edición

- **WHEN** el usuario inició “Dibujar parcela” desde el formulario de edición, fue al mapa, completó o canceló la captura y regresó a `#/panel`
- **AND** existe un borrador vigente con `proposito` `editar` y el mismo `parcelaId`
- **THEN** el diálogo de edición se abre automáticamente para esa parcela
- **AND** el formulario muestra los datos de la parcela más las modificaciones pendientes del borrador

#### Scenario: Cancelar captura y reabrir

- **WHEN** el usuario cancela el modo de captura en el mapa y regresa al panel
- **AND** el borrador vigente conserva campos editados
- **THEN** el formulario se reabre con esos campos
- **AND** la ubicación y geometría pendientes no se modifican respecto al estado anterior al viaje al mapa, salvo que el usuario haya confirmado una nueva captura

### Requirement: Guardado de vértices editados en el mapa

La página del mapa SHALL persistir los cambios de forma cuando el usuario edita vértices de una parcela en modo edición.

#### Scenario: Mover vértices y guardar

- **WHEN** el usuario edita una parcela en el mapa, activa la edición de forma, mueve uno o más vértices y guarda los cambios
- **THEN** la geometría persistida corresponde a la forma resultante tras la edición
- **AND** la ubicación (centroide) se recalcula a partir de la geometría guardada

#### Scenario: Arrastrar vértice individual

- **WHEN** el usuario arrastra un vértice (manejo) de la geometría en modo edición
- **THEN** el estado del formulario/dibujo refleja la nueva geometría antes de guardar
- **AND** al guardar se envía la geometría actualizada a Supabase
