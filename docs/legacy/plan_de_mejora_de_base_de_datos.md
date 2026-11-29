# Especificación de Mejoras de Base de Datos — AgriMind AI

## Contexto y Objetivo
El esquema actual (`schema.sql`) cuenta con una base sólida de seguridad (RLS con `EXISTS`, `GRANT` explícitos, `SECURITY DEFINER` protegido y sentencias idempotentes). Sin embargo, para que la aplicación sea **más precisa agronómicamente** y **escalable**, la lógica de umbrales de humedad, estado de parcelas y generación de alertas no debe depender exclusivamente del cliente.

**Restricción de alcance:** No incluir módulos de control de plagas en esta iteración; centrarse exclusivamente en gestión hídrica, precisión del suelo, consistencia de datos y automatización en PostgreSQL/Supabase.

---

## 1. Modelado Agronómico y Precisión de Datos

### A. Catálogo de Cultivos (`public.cultivos`)
Actualmente `parcelas.cultivo` es un campo `text` libre, lo que impide estandarizar umbrales de humedad y favorece inconsistencias (`"Olivo"`, `"olivos"`).
- **Acción:** Crear una tabla catálogo `public.cultivos` con rangos de humedad por defecto y pH de referencia:
  - `id` (`uuid`, PK)
  - `nombre` (`text`, `unique`, `not null`)
  - `slug` (`text`, `unique`, `not null`)
  - `humedad_critica_baja` (`numeric(5,2)`) — umbral para estado `'rojo'` por sequía
  - `humedad_min_optima` (`numeric(5,2)`) — inicio de banda óptima (`'verde'`); entre crítica baja y mínima óptima corresponde a `'amarillo'`
  - `humedad_max_optima` (`numeric(5,2)`) — fin de banda óptima (`'verde'`)
  - `humedad_critica_alta` (`numeric(5,2)`) — umbral para estado `'rojo'` por exceso/encharcamiento
  - `ph_min` y `ph_max` (`numeric(3,1)`)
  - Añadir restricción `CHECK` que garantice: `0 <= humedad_critica_baja <= humedad_min_optima <= humedad_max_optima <= humedad_critica_alta <= 100`.

### B. Evolución de `public.parcelas`
Cada parcela tiene características físicas propias (tipo de suelo, pendiente, sistema de riego) que modifican la retención hídrica respecto al estándar del cultivo.
- **Acción:** Añadir a `public.parcelas`:
  - `cultivo_id` (`uuid`, FK a `public.cultivos(id)`). Mantener `cultivo` temporalmente solo si es necesario para retrocompatibilidad durante la migración de F11, o migrar directamente a `cultivo_id`.
  - `tipo_suelo` (`text`, `CHECK (tipo_suelo in ('arenoso', 'franco', 'arcilloso', 'limoso'))`).
  - Columnas opcionales de sobrescritura por parcela (`humedad_critica_baja_custom`, `humedad_min_optima_custom`, `humedad_max_optima_custom`, `humedad_critica_alta_custom`) para ajustar los umbrales de la gráfica y alertas a la realidad de esa parcela concreta.
  - `ultima_lectura_en` (`timestamptz`) para saber cuándo se actualizó realmente el dato cacheado en `parcelas`.
  - `updated_at` (`timestamptz not null default now()`).
  - Restricciones `CHECK` en coordenadas: `latitud between -90 and 90` y `longitud between -180 and 180`.

### C. Enriquecimiento de `public.lecturas`
- **Acción:** Añadir contexto físico y origen del dato a `public.lecturas`:
  - `profundidad_cm` (`integer`, `CHECK (profundidad_cm > 0)`, default `30`) — vital para distinguir humedad superficial de zona radicular.
  - `temperatura_suelo` (`numeric(4,1)`, nullable) — útil para interpretar evapotranspiración futura.
  - `origen` (`text`, `not null default 'manual'`, `CHECK (origen in ('manual', 'sensor', 'importacion'))`).

---

## 2. Automatización y Consistencia en Base de Datos (Triggers)

Actualmente, insertar en `lecturas`, actualizar el estado/humedad actual en `parcelas` y crear `alertas` requiere múltiples operaciones coordinadas desde el cliente, con riesgo de desincronización.

### A. Vista o Función de Umbrales Efectivos
- **Acción:** Crear una vista `public.parcelas_con_umbrales` (con `security_invoker = true`) que resuelva mediante `COALESCE` los umbrales efectivos de cada parcela (priorizando los valores `*_custom` de `parcelas` sobre los valores base de `cultivos`). Esto simplifica las consultas del frontend para pintar las bandas de referencia en las gráficas.

### B. Trigger `on_lectura_inserted` en `public.lecturas`
- **Acción:** Implementar una función trigger `AFTER INSERT ON public.lecturas` que ejecute de forma atómica:
  1. **Cálculo de estado:** Comparar `NEW.humedad_suelo` contra los umbrales efectivos de la parcela para determinar el nuevo `estado` (`'verde'`, `'amarillo'` o `'rojo'`).
  2. **Actualización de caché en `parcelas`:** Actualizar `humedad_suelo`, `estado`, `ultima_lectura_en` y `updated_at` en `public.parcelas` (solo si `NEW.medido_en >= coalesce(ultima_lectura_en, '-infinity')` para evitar que lecturas históricas retroactivas sobrescriban el estado actual).
  3. **Gestión automática de `alertas`:**
     - Si el nuevo estado es `'amarillo'` o `'rojo'`: insertar alerta en `public.alertas` (aprovechando el índice único parcial `alertas_activas_por_tipo_idx` con `ON CONFLICT DO UPDATE` si sube de `'amarillo'` a `'rojo'`).
     - Si el nuevo estado vuelve a `'verde'`: marcar automáticamente como `'resuelta'` (y registrar `resuelta_en`) cualquier alerta `'activa'` de tipo `'riego'` en esa parcela.

---

## 3. Trazabilidad en `public.alertas`

- **Acción:** Añadir campos de auditoría en `public.alertas`:
  - `lectura_id` (`uuid`, FK nullable a `public.lecturas(id) on delete set null`) para vincular la alerta con la medición exacta que la disparó.
  - `resuelta_en` (`timestamptz`, nullable) para medir tiempos de respuesta ante estrés hídrico.

---

## 4. Seguridad, Permisos e Idempotencia (Estándar del Proyecto)

Al aplicar todos los cambios anteriores, el agente debe respetar estrictamente las convenciones de seguridad existentes en `schema.sql`:
1. **Idempotencia:** Usar `create table if not exists`, `add column if not exists`, `create or replace function`, `drop trigger if exists` y `drop policy if exists`.
2. **Data API (`GRANT`):**
   - Otorgar `SELECT` en `public.cultivos` a `authenticated` y `service_role` (solo lectura para usuarios normales; sin `INSERT/UPDATE/DELETE` para `authenticated`).
   - Configurar `security_invoker = true` si se crean vistas (`parcelas_con_umbrales`) y otorgar `SELECT` a `authenticated`.
3. **RLS:**
   - Habilitar RLS en `public.cultivos` con política `FOR SELECT TO authenticated USING (true)`.
   - Asegurar que todas las funciones trigger nuevas tengan `SET search_path = ''` y esquema explícito (`public.*`). Si alguna función requiere `SECURITY DEFINER`, revocar su ejecución pública con `REVOKE EXECUTE ON FUNCTION ... FROM anon, authenticated, public`.
4. **Índices:** Añadir índice en `parcelas(cultivo_id)` y revisar que las consultas de series temporales sigan cubiertas por `lecturas_parcela_medido_idx`.

---

## 5. Criterios de Aceptación para el Agente
- [ ] El archivo `schema.sql` actualizado puede ejecutarse múltiples veces seguidas sin errores.
- [ ] Existen umbrales mínimos, óptimos y máximos por cultivo y sobrescribibles por parcela.
- [ ] Al insertar una lectura en `public.lecturas`, `public.parcelas` actualiza su `humedad_suelo` y `estado` automáticamente.
- [ ] Las alertas de tipo `'riego'` se crean/escalan (`amarillo` -> `rojo`) y se auto-resuelven (`verde`) sin duplicados gracias al índice único parcial existente.
- [ ] No se expone ninguna tabla o vista sin sus políticas RLS y `GRANT` mínimos necesarios.