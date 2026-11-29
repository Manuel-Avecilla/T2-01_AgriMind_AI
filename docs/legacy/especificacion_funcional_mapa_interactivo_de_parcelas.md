# Funcionalidad: Mapa Interactivo de Parcelas

## 1. Descripción General
Esta funcionalidad incorpora una **página dedicada exclusivamente al mapa interactivo de parcelas**, separada de la vista actual de **Panel**. Su objetivo es permitir al usuario gestionar y visualizar sus parcelas reales sobre un entorno cartográfico de forma visual e intuitiva, sustituyendo la necesidad de introducir coordenadas manuales para ubicar el terreno.

El acceso a esta vista está **restringido únicamente a usuarios con sesión iniciada**.

---

## 2. Vista Inicial y Capas del Mapa
* **Encuadre inicial:** Al abrir la página por primera vez (o cuando el usuario aún no tiene parcelas ubicadas en el mapa), la cámara se sitúa en una vista muy alejada mostrando **toda la península ibérica** con la **vista satélite activada por defecto**.
* **Selector de vista (Satélite / Mapa normal):** El usuario dispone de un control sencillo en pantalla para alternar en cualquier momento entre la **vista satélite** y el **mapa estándar** (calles, caminos y referencias geográficas).

---

## 3. Visualización de Parcelas en el Mapa
* **Representación visual:** Cada parcela que tenga una zona dibujada se muestra sobre el mapa con la forma trazada por el usuario (rectángulo o polígono libre).
* **Color y transparencia:** El usuario puede elegir el color identificativo de cada parcela, pero el relleno en el mapa mantendrá siempre una **opacidad/transparencia fija** para que se siga distinguiendo el terreno real bajo el dibujo.
* **Etiqueta identificativa:** Cada parcela muestra su **nombre** de forma clara (centrado sobre la figura o en una etiqueta/marcador visible asociado a ella) para identificarla de un vistazo sin necesidad de pulsar sobre ella.
* **Parcelas sin dibujo / Parcelas de ejemplo:** Las parcelas existentes que aún no tengan geometría asignada —incluidas las generadas mediante el botón de *parcelas de ejemplo*, que se adaptarán en una iteración futura— simplemente no se dibujarán en el mapa hasta que el usuario las ubique o edite.

---

## 4. Panel Rápido de Parcelas (Superior Derecha)
En la esquina **superior derecha** del mapa flota una pequeña tabla/listado compacto con las parcelas que el usuario tiene dibujadas en el mapa:
* Permite consultar rápidamente qué parcelas están ubicadas y navegar entre ellas con un solo clic.
* **Al seleccionar una parcela en esta lista** (o pulsar directamente sobre su dibujo en el mapa):
  1. La cámara del mapa **se desplaza y hace zoom automáticamente** hasta encuadrar esa parcela.
  2. Se abre una **ficha o panel de detalle** con la información de la parcela y las acciones disponibles (**Editar** y **Eliminar**).

---

## 5. Creación y Edición de Parcelas
Las herramientas de dibujo en el mapa (**no están activas de forma permanente** para evitar trazos accidentales al navegar); únicamente se habilitan al entrar en modo **Crear parcela** o **Editar parcela**.

### 5.1. Flujo de Creación
1. El usuario pulsa el botón **Crear parcela** dentro de la página del mapa.
2. Se activa el modo dibujo, permitiendo elegir entre **trazar un rectángulo** o **dibujar una forma geométrica libre (polígono)** sobre la zona deseada del mapa.
3. Se abre/muestra el **formulario global de parcela** (reutilizando los mismos campos que en la vista de Panel, sin pedir latitud/longitud manuales) junto con un **selector de color** para la parcela.
4. El usuario puede **Guardar** (persistiendo tanto los datos de la parcela como su geometría y color en la base de datos) o **Cancelar** (descartando el dibujo y volviendo al modo normal de visualización).

### 5.2. Flujo de Edición
1. Desde la ficha de una parcela seleccionada, el usuario pulsa **Editar parcela**.
2. Se activa el modo edición, permitiendo tanto **modificar los datos del formulario y el color** como **ajustar, mover o volver a dibujar la forma geométrica** en el mapa.
3. Al **Guardar**, se actualizan los cambios; al **Cancelar**, la parcela conserva su forma y datos originales.

---

## 6. Reutilización del Formulario y Coherencia con el Panel
* El formulario de creación/edición de parcelas será **único/global** para toda la aplicación, compartiendo la misma estructura de datos tanto si se accede desde la pestaña de **Panel** como desde la página del **Mapa**.
* De este modo, cualquier parcela creada o editada desde el mapa queda reflejada inmediatamente en el Panel general y viceversa.

---

## 7. Criterios de Stack y Alcance
* Implementación 100 % gratuita, sin claves de API de pago ni tarjetas asociadas (usando herramientas cartográficas open-source y capas gratuitas compatibles con el proyecto).
* Persistencia integrada directamente con el sistema actual de autenticación y base de datos del usuario.
* **Fuera de alcance en esta iteración:** Generación automática de coordenadas/dibujos para las parcelas creadas con el botón de *datos de ejemplo*.