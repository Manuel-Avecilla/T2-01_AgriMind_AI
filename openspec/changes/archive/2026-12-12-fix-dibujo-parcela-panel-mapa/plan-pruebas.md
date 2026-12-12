# Plan de pruebas manual — fix-dibujo-parcela-panel-mapa

- **Cambio OpenSpec:** `fix-dibujo-parcela-panel-mapa`
- **Rama:** `main` (sin crear ramas, sin push)
- **Ejecutor:** usuario (prueba manual guiada). No se usa el agente `tester`.
- **Estado:** pendiente de aprobación en Plannotator y ejecución.
- **Implementación:** frontend terminada; `node node_modules/vite/bin/vite.js build` → correcto.
- **Documento de referencia:** `openspec/changes/fix-dibujo-parcela-panel-mapa/specs/formulario-parcelas/spec.md`.

## 1. Objetivo y alcance

Validar manualmente que los tres fallos originales quedan corregidos y que no hay regresiones:

1. **Geometría perdida panel → mapa:** al crear o editar desde el panel, el dibujo se guardaba solo como centroide y la forma se perdía. Ahora debe persistirse el GeoJSON completo y calcularse latitud/longitud desde su centroide.
2. **Formulario cerrado al volver del mapa:** al regresar de `#/mapa?dibujar=1`, el diálogo debe reabrirse con los campos y la geometría del borrador.
3. **Vértices no persistidos en el mapa:** al arrastrar vértices de una parcela en el mapa, la geometría y el centroide deben guardarse al confirmar, sin duplicar la parcela.

Cada caso indica el escenario del delta que cubre. Un caso solo se considera correcto si se cumple **todo** lo indicado en «Resultado esperado».

## 2. Preparación

### 2.1 Entorno

- [ ] Estar en la rama `main`: `git branch --show-current` → `main`.
- [ ] Dependencias instaladas: `pnpm install` (solo si hace falta).
- [ ] `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (claves públicas).
- [ ] Arrancar la app con `pnpm dev` (o, para probar el bundle de producción, `pnpm build && pnpm preview`).
- [ ] Abrir la app en el navegador y tener a mano DevTools (consola, Application → Session Storage, pestaña Network).

### 2.2 Cuenta y datos

- [ ] Iniciar sesión con la cuenta de prueba: **`tester@gmail.com` / `tester`**.
- [ ] No introducir datos reales. Usar nombres de parcela con prefijo `PRUEBA-` para localizarlas y limpiarlas al final.
- [ ] Anotar el número de parcelas inicial (visible en el resumen del panel) y/o comprobarlo en Supabase:

```sql
select count(*) as total
from public.parcelas
where user_id = (select id from auth.users where email = 'tester@gmail.com');
```

### 2.3 Comprobaciones en Supabase

En el SQL Editor del proyecto (o con el MCP de Supabase), consultar las parcelas de prueba:

```sql
select nombre,
       latitud,
       longitud,
       geometria is not null as tiene_geometria,
       geometria->>'type' as tipo,
       jsonb_array_length(geometria->'coordinates'->0) as vertices,
       created_at
from public.parcelas
where user_id = (select id from auth.users where email = 'tester@gmail.com')
  and nombre like 'PRUEBA-%'
order by created_at desc;
```

Qué mirar:

- `geometria` no nula y `tipo = 'Polygon'`, con al menos 4 vértices (anillo cerrado).
- `latitud`/`longitud` coinciden con las coordenadas de solo lectura que muestra el formulario (6 decimales) y con el centro de la forma.
- Tras una edición, el `id` de la fila no cambia y el número total de parcelas no aumenta.

### 2.4 Utilidades de DevTools

Inspeccionar el borrador (no lo consume):

```js
JSON.parse(sessionStorage.getItem('agrimind:borrador-parcela:v1') ?? 'null')
```

Caducar un borrador vigente (para el caso PR-12):

```js
const k = 'agrimind:borrador-parcela:v1';
const e = JSON.parse(sessionStorage.getItem(k));
e.ts = Date.now() - 61 * 60 * 1000; // 61 minutos
sessionStorage.setItem(k, JSON.stringify(e));
location.reload();
```

Simular `sessionStorage` bloqueado (para el caso PR-14; recargar la página lo restaura):

```js
Object.defineProperty(window, 'sessionStorage', {
  configurable: true,
  get() { throw new DOMException('Bloqueado', 'SecurityError'); },
});
```

### 2.5 Limpieza final

- [ ] Borrar las parcelas `PRUEBA-*` desde la propia app (menú de acciones → Borrar), lo que elimina en cascada lecturas y alertas.
- [ ] Alternativa SQL: `delete from public.parcelas where nombre like 'PRUEBA-%' and user_id = (select id from auth.users where email = 'tester@gmail.com');`
- [ ] Vaciar el borrador si quedara: `sessionStorage.removeItem('agrimind:borrador-parcela:v1')`.
- [ ] Verificar que el total de parcelas vuelve al valor inicial.

## 3. Trazabilidad con el delta de especificación

| Escenario del delta | Caso(s) |
| --- | --- |
| Reapertura · Volver del mapa con borrador vigente de alta | PR-02 |
| Reapertura · Volver del mapa con borrador vigente de edición | PR-05 |
| Reapertura · Cancelar captura y reabrir | PR-10, PR-11 |
| Vértices · Mover vértices y guardar | PR-06 |
| Vértices · Arrastrar vértice individual | PR-06 |
| Ubicación · Formulario de alta sin ubicación | PR-01 |
| Ubicación · Formulario de edición con ubicación previa | PR-03 |
| Ubicación · Guardar sin ubicación sigue siendo válido | PR-15 |
| Ubicación · Almacenamiento del navegador bloqueado | PR-14 |
| Ubicación · Crear parcela desde el panel con dibujo | PR-02 |
| Ubicación · Editar parcela desde el panel con nuevo dibujo | PR-04, PR-07 |
| Captura · Dibujo completado | PR-02, PR-04 |
| Captura · Botón de volver deshabilitado sin geometría | PR-09 |
| Captura · Cancelar la captura | PR-10, PR-11 |
| Captura · Refresco en la ruta de captura | PR-08 |
| Captura · Cambio de sesión durante la captura | PR-17 |
| Preservación · Recuperación tras dibujar | PR-02 |
| Preservación · Recuperación tras cancelar | PR-10, PR-11 |
| Preservación · Borrador caducado | PR-12 |
| Preservación · Borrador de otro propósito | PR-13 |
| Edición mapa · Editar y guardar | PR-06 |
| Edición mapa · Editar sin dibujo previo no entra en modo edición | PR-16 |

## 4. Casos felices

### PR-01 · Formulario de alta sin ubicación

**Cubre:** Ubicación · Formulario de alta sin ubicación.

**Pasos**

1. En el panel, pulsar el botón **Añadir parcela** (icono «+»).
2. Observar la sección «Ubicación (opcional)».

**Resultado esperado**

- [ ] No existen inputs editables de latitud/longitud.
- [ ] Se muestra «Sin ubicación» y el botón **Dibujar parcela**.
- [ ] El título del diálogo es «Añadir parcela».

### PR-02 · Crear parcela desde el panel con dibujo (y reapertura del formulario)

**Cubre:** Ubicación · Crear parcela desde el panel con dibujo; Captura · Dibujo completado; Reapertura · Volver del mapa con borrador vigente de alta; Preservación · Recuperación tras dibujar. **Fallo original 1 y 2.**

**Pasos**

1. Abrir **Añadir parcela** y rellenar: nombre `PRUEBA-Alta-Dibujo`, cultivo, tipo de suelo, superficie, humedad, color, los cuatro umbrales personalizados y notas.
2. Pulsar **Dibujar parcela**. Comprobar que la URL pasa a `#/mapa?dibujar=1` y aparece el aviso «Dibuja el perímetro de la parcela para obtener su ubicación.».
3. Dibujar un polígono o rectángulo válido.
4. Pulsar **Usar ubicación y volver**.
5. Comprobar que se vuelve a `#/panel` y que **el diálogo se reabre solo**, con el título «Añadir parcela».
6. Verificar los campos restaurados y la ubicación de solo lectura.
7. Pulsar **Añadir parcela**.

**Resultado esperado**

- [ ] Al volver del mapa, el diálogo de alta se reabre automáticamente (no hay que pulsar «+»).
- [ ] Se restauran nombre, cultivo, tipo de suelo, superficie, humedad, umbrales, notas y color exactamente como se escribieron.
- [ ] La ubicación muestra las coordenadas del centro de la forma (misma latitud/longitud en el formulario).
- [ ] El mensaje final es «Parcela añadida.» y la parcela aparece en el panel.
- [ ] En Supabase: `geometria` es el polígono dibujado (`type = 'Polygon'`, anillo cerrado), y `latitud`/`longitud` coinciden con el centroide mostrado (6 decimales).
- [ ] En el mapa, la parcela aparece con la misma forma y color.

### PR-03 · Editar una parcela con ubicación previa (formulario)

**Cubre:** Ubicación · Formulario de edición con ubicación previa.

**Pasos**

1. En el panel, abrir el menú de acciones de una parcela con geometría (por ejemplo la de PR-02) y pulsar **Editar**.
2. Observar la sección «Ubicación (opcional)».

**Resultado esperado**

- [ ] El diálogo se titula «Editar {nombre}» y el botón principal es **Guardar cambios**.
- [ ] La ubicación se muestra en solo lectura con las coordenadas actuales.
- [ ] Existe el botón **Dibujar parcela** para reemplazarla.
- [ ] No hay inputs editables de latitud/longitud.

### PR-04 · Editar desde el panel con un dibujo nuevo

**Cubre:** Ubicación · Editar parcela desde el panel con nuevo dibujo; Captura · Dibujo completado. **Fallo original 1.**

**Pasos**

1. Editar una parcela con geometría (por ejemplo `PRUEBA-Alta-Dibujo`).
2. Pulsar **Dibujar parcela**, dibujar una forma claramente distinta y pulsar **Usar ubicación y volver**.
3. Comprobar que el diálogo de edición se reabre para la **misma** parcela, con los datos previos.
4. Pulsar **Guardar cambios**.

**Resultado esperado**

- [ ] `geometria` en Supabase cambia a la nueva forma (comparar número de vértices o coordenadas).
- [ ] `latitud`/`longitud` se recalculan y coinciden con el centroide de la nueva forma.
- [ ] El número total de parcelas no aumenta y el `id` de la fila no cambia.
- [ ] El mapa y el panel muestran la forma actualizada tras recargar.

### PR-05 · Volver del mapa con borrador de edición: todos los campos pendientes

**Cubre:** Reapertura · Volver del mapa con borrador vigente de edición. **Fallo original 2.**

**Pasos**

1. Editar una parcela `PRUEBA-*` y modificar **todos** estos campos sin guardar: nombre (`PRUEBA-Editada-Borrador`), cultivo, tipo de suelo, superficie, humedad, los cuatro umbrales, notas y color.
2. Pulsar **Dibujar parcela** y, en el mapa, **Cancelar** (sin dibujar).
3. Al volver al panel, comprobar el diálogo reabierto.
4. Pulsar **Guardar cambios** y verificar el resultado.

**Resultado esperado**

- [ ] El diálogo se reabre automáticamente en modo **edición de la misma parcela** (no alta, no otra parcela).
- [ ] Se muestran los datos originales de la parcela **más** todos los cambios pendientes del borrador (nombre, cultivo, suelo, superficie, humedad, umbrales, notas y color), no solo latitud/longitud.
- [ ] El `id` interno del formulario corresponde a la parcela editada; al guardar se actualiza esa parcela y no se crea otra.
- [ ] Tras guardar, el panel refleja los cambios y el total de parcelas no aumenta.

### PR-06 · Editar vértices en el mapa y guardar

**Cubre:** Vértices · Mover vértices y guardar; Vértices · Arrastrar vértice individual; Edición mapa · Editar y guardar. **Fallo original 3.**

**Pasos**

1. Ir al mapa (`#/mapa`), seleccionar una parcela con geometría (clic en la forma o en la lista lateral).
2. En la ficha, pulsar **Editar parcela**.
3. En las herramientas, pulsar **Ajustar forma**.
4. Arrastrar **un vértice** de la forma y soltarlo.
5. Comprobar el texto «Centro de la forma: …» del formulario flotante.
6. Pulsar **Guardar cambios**.
7. Recargar la página y volver a seleccionar la parcela; repetir con **otro vértice** o desplazando la forma entera antes de guardar.

**Resultado esperado**

- [ ] Antes de guardar, el centroide del formulario se actualiza al mover el vértice (no se queda con el valor anterior).
- [ ] Al guardar no aparece ningún error y el diálogo se cierra.
- [ ] Tras recargar, la forma dibujada en el mapa es la resultante de mover el vértice (la geometría no revierte a la anterior).
- [ ] `latitud`/`longitud` en Supabase corresponden al nuevo centroide; `geometria` contiene los vértices actualizados.
- [ ] El número de parcelas no aumenta; la misma parcela (`id`) conserva lecturas y alertas.

### PR-07 · Editar datos desde el panel sin dibujo nuevo conserva la geometría

**Cubre:** Ubicación · Editar parcela desde el panel con nuevo dibujo (rama «si guarda sin nuevo dibujo, se conserva la geometría anterior»).

**Pasos**

1. Editar una parcela con geometría desde el panel.
2. Cambiar solo el nombre y/o las notas, sin pulsar «Dibujar parcela».
3. Guardar y comprobar en Supabase y en el mapa.

**Resultado esperado**

- [ ] `geometria` sigue siendo exactamente la misma que antes.
- [ ] `latitud`/`longitud` no cambian.
- [ ] El nombre/notas se actualizan en panel y mapa.

### PR-08 · Refresco en la ruta de captura

**Cubre:** Captura · Refresco en la ruta de captura.

**Pasos**

1. Desde el formulario de alta, pulsar **Dibujar parcela** (se guarda el borrador).
2. Estando en `#/mapa?dibujar=1`, recargar la página (F5).
3. Comprobar que el modo captura se reactiva y se puede dibujar.
4. Dibujar, pulsar **Usar ubicación y volver** y comprobar el panel.

**Resultado esperado**

- [ ] Tras el refresco, el mapa vuelve a mostrar las herramientas de captura y el botón **Usar ubicación y volver**.
- [ ] Al volver al panel, el diálogo de alta se reabre con los campos que se habían escrito antes del refresco.

## 5. Casos límite y negativos

### PR-09 · Botón «Usar ubicación y volver» deshabilitado sin geometría

**Cubre:** Captura · Botón de volver deshabilitado sin geometría.

**Pasos**

1. Entrar en modo captura (`Dibujar parcela`) sin dibujar nada.
2. Observar el botón **Usar ubicación y volver**.
3. Pulsar **Cancelar**.

**Resultado esperado**

- [ ] El botón está deshabilitado mientras no hay geometría válida.
- [ ] Al cancelar se vuelve al panel y no se registra ninguna ubicación nueva.

### PR-10 · Cancelar la captura desde alta (campos preservados)

**Cubre:** Reapertura · Cancelar captura y reabrir; Captura · Cancelar la captura; Preservación · Recuperación tras cancelar.

**Pasos**

1. Abrir **Añadir parcela**, rellenar nombre `PRUEBA-Cancelar-Alta` y otros campos.
2. Pulsar **Dibujar parcela** y, en el mapa, **Cancelar**.
3. Comprobar el diálogo reabierto y la ubicación.

**Resultado esperado**

- [ ] El diálogo de alta se reabre con los campos escritos restaurados.
- [ ] La ubicación sigue mostrando «Sin ubicación» (no se ha escrito geometría ni coordenadas).
- [ ] En DevTools, el borrador conserva `geometria: null` (o la anterior) y la misma latitud/longitud que antes del viaje.
- [ ] No queda ningún modo de dibujo activo al volver al mapa después.

### PR-11 · Cancelar la captura desde edición (geometría intacta)

**Cubre:** Reapertura · Cancelar captura y reabrir; Captura · Cancelar la captura; Preservación · Recuperación tras cancelar.

**Pasos**

1. Editar una parcela con geometría, cambiar un campo y pulsar **Dibujar parcela**.
2. En el mapa, dibujar una forma distinta y **Cancelar** (sin confirmar).
3. En el diálogo reabierto, guardar.

**Resultado esperado**

- [ ] El diálogo de edición se reabre con el campo modificado restaurado.
- [ ] La geometría y las coordenadas no cambian respecto al estado anterior al viaje.
- [ ] La forma dibujada y descartada no se persiste.

### PR-12 · Borrador caducado (> 60 minutos)

**Cubre:** Preservación · Borrador caducado.

**Pasos**

1. Abrir **Añadir parcela**, escribir un nombre y pulsar **Dibujar parcela** para generar el borrador.
2. Volver al panel y, en la consola, aplicar el snippet de caducidad de §2.4.
3. Recargar la página en `#/panel`.

**Resultado esperado**

- [ ] No se reabre ningún diálogo automáticamente.
- [ ] La clave `agrimind:borrador-parcela:v1` desaparece de `sessionStorage` (se purga).
- [ ] Al abrir «Añadir parcela» manualmente, el formulario está vacío.

### PR-13 · Borrador de otro propósito/parcela no contamina la edición

**Cubre:** Preservación · Borrador de otro propósito.

**Pasos**

1. Con el panel abierto y sin diálogo, crear en la consola un borrador de alta con un nombre reconocible:

```js
sessionStorage.setItem('agrimind:borrador-parcela:v1', JSON.stringify({
  proposito: 'crear',
  parcelaId: null,
  campos: { nombre: 'BORRADOR-CREAR' },
  geometria: null,
  ts: Date.now(),
}));
```

2. Abrir el menú de acciones de una parcela existente y pulsar **Editar**.
3. Comprobar los campos del diálogo y que el borrador sigue en `sessionStorage`.
4. Cerrar el diálogo de edición y comprobar qué ocurre en el panel.

**Resultado esperado**

- [ ] El diálogo de edición muestra los datos de la parcela, **no** el nombre `BORRADOR-CREAR`.
- [ ] El borrador de alta no se consume ni se sobrescribe (sigue en `sessionStorage`).
- [ ] Al cerrar la edición, el panel reabre el diálogo de alta con el borrador pendiente (comportamiento previsto: el borrador vive hasta el TTL). No se ha perdido ni mezclado con la edición.

### PR-14 · `sessionStorage` bloqueado

**Cubre:** Ubicación · Almacenamiento del navegador bloqueado.

**Pasos**

1. En la consola, aplicar el snippet de §2.4 para bloquear `sessionStorage`.
2. Abrir **Añadir parcela**, rellenar lo mínimo y pulsar **Dibujar parcela**.
3. En el mapa, dibujar y pulsar **Usar ubicación y volver**.
4. Observar la consola y el panel.

**Resultado esperado**

- [ ] No aparecen errores en la consola ni en la interfaz.
- [ ] La navegación al mapa y el dibujo funcionan con normalidad.
- [ ] Al volver al panel, no se reabre el diálogo (no hay borrador) y no se conservan los datos; el flujo no se rompe.
- [ ] Si se vuelve a abrir el formulario manualmente, la app sigue operativa.
- [ ] Recargar la página restaura el comportamiento normal.

### PR-15 · Alta sin dibujo (ubicación nula)

**Cubre:** Ubicación · Guardar sin ubicación sigue siendo válido.

**Pasos**

1. Abrir **Añadir parcela**, rellenar nombre `PRUEBA-Sin-Ubicacion`, cultivo, superficie y humedad; no dibujar.
2. Guardar.
3. Comprobar la fila en el panel y la columna Tiempo; abrir DevTools → Network y filtrar `open-meteo`.

**Resultado esperado**

- [ ] La parcela se crea con `latitud`, `longitud` y `geometria` a `null`.
- [ ] La columna Tiempo muestra «Sin ubicación».
- [ ] No se lanza ninguna petición meteorológica para esa parcela.
- [ ] El mapa no dibuja forma para ella, pero la lista del mapa la muestra y permite seleccionarla.

### PR-16 · Editar sin dibujo previo no entra en modo edición (mapa)

**Cubre:** Edición mapa · Editar sin dibujo previo no entra en modo edición.

**Pasos**

1. Ir al mapa y seleccionar `PRUEBA-Sin-Ubicacion` en la lista lateral.
2. En la ficha, pulsar **Editar parcela**.

**Resultado esperado**

- [ ] Aparece el aviso «Esta parcela todavía no tiene un dibujo que se pueda editar.».
- [ ] No se abre el modo de edición de forma ni se crea ninguna parcela nueva.
- [ ] El total de parcelas no cambia.

### PR-17 · Edición de una parcela sin geometría desde el panel

**Cubre:** Ubicación · Editar parcela desde el panel (caso sin dibujo) y no regresión de parcelas sin dibujo.

**Pasos**

1. Editar desde el panel `PRUEBA-Sin-Ubicacion`, cambiar solo las notas y guardar.
2. Comprobar en Supabase.

**Resultado esperado**

- [ ] `geometria` sigue a `null` y `latitud`/`longitud` siguen a `null`.
- [ ] Las notas se actualizan.
- [ ] La app no muestra errores y la columna Tiempo sigue mostrando «Sin ubicación».

### PR-18 · Cambio de sesión durante la captura

**Cubre:** Captura · Cambio de sesión durante la captura.

**Pasos**

1. Desde el formulario, pulsar **Dibujar parcela** y quedar en `#/mapa?dibujar=1`.
2. En la cabecera, pulsar **Cerrar sesión**.
3. Volver a iniciar sesión con la misma cuenta y abrir el panel.

**Resultado esperado**

- [ ] El modo de captura se cierra al cambiar la sesión.
- [ ] El borrador pendiente se elimina (`sessionStorage` sin la clave o sin entrada vigente).
- [ ] Al volver a entrar al panel no se reabre ningún diálogo con datos de la sesión anterior.

## 6. Regresiones

### PR-19 · Panel y mapa muestran los mismos datos

**Cubre:** coherencia panel ↔ mapa (objetivo general).

**Pasos**

1. Tras PR-02, PR-04 y PR-06, recargar la app y comparar el panel con el mapa para las parcelas `PRUEBA-*`.

**Resultado esperado**

- [ ] Nombre, color y estado coinciden en panel, ficha del mapa y dibujo del mapa.
- [ ] La ubicación de solo lectura del panel coincide con el centroide guardado.
- [ ] No hay formas «fantasma» ni parcelas dibujadas con datos de otra.

### PR-20 · Exportación CSV intacta

**Cubre:** no regresión de CSV.

**Pasos**

1. Pulsar **Exportar CSV** en el panel.
2. Abrir el archivo con Excel/LibreOffice o un editor de texto.

**Resultado esperado**

- [ ] El archivo se descarga y abre correctamente.
- [ ] Mantiene BOM, separador `;` y comillas dobles.
- [ ] Incluye las parcelas `PRUEBA-*` con sus datos actualizados.
- [ ] Las parcelas sin ubicación no rompen el archivo.

### PR-21 · Meteo intacta

**Cubre:** no regresión de meteo.

**Pasos**

1. Abrir la previsión de una parcela con ubicación (icono de tiempo de la fila).
2. Filtrar `open-meteo` en Network.

**Resultado esperado**

- [ ] Se muestra la previsión (o un estado de error controlado si el servicio no responde).
- [ ] La petición incluye solo coordenadas redondeadas; no envía nombre, `user_id` ni datos de la cuenta.
- [ ] La atribución «Datos meteorológicos de Open-Meteo» sigue visible.
- [ ] Las parcelas sin ubicación no generan petición.

### PR-22 · Conteo, no duplicados y limpieza

**Cubre:** criterio de aceptación global.

**Pasos**

1. Ejecutar la consulta de conteo de §2.2.
2. Comparar con el número inicial anotado y con el número de altas realizadas en las pruebas.
3. Borrar las parcelas `PRUEBA-*` desde la app (menú de acciones → Borrar).
4. Repetir el conteo y comprobar `sessionStorage`.

**Resultado esperado**

- [ ] Durante todas las ediciones (PR-04, PR-05, PR-06, PR-07) el número de parcelas no aumenta.
- [ ] No existen filas duplicadas con el mismo nombre de prueba y distinto `id` por ediciones que hayan creado una parcela nueva.
- [ ] Tras la limpieza, el total vuelve al valor inicial y no quedan `PRUEBA-*`.
- [ ] No queda borrador en `sessionStorage`.

## 7. Registro de resultados

| Caso | Resultado | Notas / evidencia |
| --- | --- | --- |
| PR-01 | ☐ OK ☐ Falla | |
| PR-02 | ☐ OK ☐ Falla | |
| PR-03 | ☐ OK ☐ Falla | |
| PR-04 | ☐ OK ☐ Falla | |
| PR-05 | ☐ OK ☐ Falla | |
| PR-06 | ☐ OK ☐ Falla | |
| PR-07 | ☐ OK ☐ Falla | |
| PR-08 | ☐ OK ☐ Falla | |
| PR-09 | ☐ OK ☐ Falla | |
| PR-10 | ☐ OK ☐ Falla | |
| PR-11 | ☐ OK ☐ Falla | |
| PR-12 | ☐ OK ☐ Falla | |
| PR-13 | ☐ OK ☐ Falla | |
| PR-14 | ☐ OK ☐ Falla | |
| PR-15 | ☐ OK ☐ Falla | |
| PR-16 | ☐ OK ☐ Falla | |
| PR-17 | ☐ OK ☐ Falla | |
| PR-18 | ☐ OK ☐ Falla | |
| PR-19 | ☐ OK ☐ Falla | |
| PR-20 | ☐ OK ☐ Falla | |
| PR-21 | ☐ OK ☐ Falla | |
| PR-22 | ☐ OK ☐ Falla | |

## 8. Criterio de aprobación

- **Aprobación sin comentarios en Plannotator:** implementación y plan de pruebas aceptados; se puede archivar el cambio cuando el usuario confirme la ejecución de los casos.
- **Rechazo con comentarios:** analizar los fallos indicados, actualizar este plan o la propuesta y reenviar a `frontend` el ajuste necesario antes de repetir las pruebas. No se archiva el cambio hasta que la verificación pase.

Verificación automática asociada: `openspec validate fix-dibujo-parcela-panel-mapa --strict` y `pnpm build`.
