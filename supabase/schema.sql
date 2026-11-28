-- AgriMind AI · Fase 1 + mejora de base de datos — Esquema, RLS, umbrales y alertas atómicas
-- Based on docs/PLAN_MIGRACION_VERCEL_SUPABASE.md y docs/plan_de_mejora_de_base_de_datos.md.
-- Ajustes de seguridad incluidos:
--   · GRANT explícitos (Data API: las tablas nuevas ya no se exponen solas).
--   · REVOKE EXECUTE de funciones trigger (advisors 0028/0029).
--   · WITH CHECK con EXISTS para que lecturas/alertas no referencien parcelas ajenas.
--   · Sentencias idempotentes para poder reaplicar el archivo sin errores.
-- No incluir datos de ejemplo: F11 los carga desde el cliente. El catálogo de
-- cultivos sí es dato de referencia y se siembra con ON CONFLICT DO NOTHING.

-- 1. Tablas -----------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text,
  created_at timestamptz not null default now()
);

create table if not exists public.cultivos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  slug text not null unique,
  humedad_critica_baja numeric(5,2) not null,
  humedad_min_optima numeric(5,2) not null,
  humedad_max_optima numeric(5,2) not null,
  humedad_critica_alta numeric(5,2) not null,
  ph_min numeric(3,1) not null,
  ph_max numeric(3,1) not null,
  created_at timestamptz not null default now(),
  constraint cultivos_umbrales_check check (
    0 <= humedad_critica_baja
    and humedad_critica_baja <= humedad_min_optima
    and humedad_min_optima <= humedad_max_optima
    and humedad_max_optima <= humedad_critica_alta
    and humedad_critica_alta <= 100
  ),
  constraint cultivos_ph_check check (
    0 <= ph_min and ph_min <= ph_max and ph_max <= 14
  )
);

create table if not exists public.parcelas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null,
  cultivo text not null,
  cultivo_id uuid,
  tipo_suelo text,
  superficie_ha numeric(8,2) not null check (superficie_ha > 0),
  latitud numeric(9,6),
  longitud numeric(9,6),
  geometria jsonb,
  color text,
  humedad_suelo numeric(5,2) check (humedad_suelo between 0 and 100),
  humedad_critica_baja_custom numeric(5,2),
  humedad_min_optima_custom numeric(5,2),
  humedad_max_optima_custom numeric(5,2),
  humedad_critica_alta_custom numeric(5,2),
  estado text not null default 'verde' check (estado in ('verde','amarillo','rojo')),
  notas text,
  ultima_lectura_en timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint parcelas_cultivo_id_fkey
    foreign key (cultivo_id) references public.cultivos(id) on delete set null,
  constraint parcelas_tipo_suelo_check
    check (tipo_suelo in ('arenoso','franco','arcilloso','limoso')),
  constraint parcelas_latitud_check
    check (latitud is null or latitud between -90 and 90),
  constraint parcelas_longitud_check
    check (longitud is null or longitud between -180 and 180),
  -- GeoJSON Polygon en EPSG:4326 ([longitud, latitud]); anillo exterior cerrado.
  constraint parcelas_geometria_check check (
    geometria is null or case
      when jsonb_typeof(geometria) <> 'object' then false
      when geometria->>'type' <> 'Polygon' then false
      when jsonb_typeof(geometria->'coordinates') <> 'array' then false
      when jsonb_array_length(geometria->'coordinates') = 0 then false
      when jsonb_typeof(geometria->'coordinates'->0) <> 'array' then false
      when jsonb_array_length(geometria->'coordinates'->0) < 4 then false
      else geometria->'coordinates'->0->0
        = geometria->'coordinates'->0->(jsonb_array_length(geometria->'coordinates'->0) - 1)
    end
  ),
  constraint parcelas_color_check check (
    color is null or color ~ '^#[0-9A-Fa-f]{6}$'
  ),
  constraint parcelas_umbrales_custom_check check (
    (
      humedad_critica_baja_custom is null
      and humedad_min_optima_custom is null
      and humedad_max_optima_custom is null
      and humedad_critica_alta_custom is null
    )
    or
    (
      humedad_critica_baja_custom is not null
      and humedad_min_optima_custom is not null
      and humedad_max_optima_custom is not null
      and humedad_critica_alta_custom is not null
      and humedad_critica_baja_custom between 0 and 100
      and humedad_min_optima_custom between 0 and 100
      and humedad_max_optima_custom between 0 and 100
      and humedad_critica_alta_custom between 0 and 100
      and humedad_critica_baja_custom <= humedad_min_optima_custom
      and humedad_min_optima_custom <= humedad_max_optima_custom
      and humedad_max_optima_custom <= humedad_critica_alta_custom
    )
  )
);

create table if not exists public.lecturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcela_id uuid not null references public.parcelas(id) on delete cascade,
  humedad_suelo numeric(5,2) not null check (humedad_suelo between 0 and 100),
  ph numeric(3,1) check (ph between 0 and 14),
  profundidad_cm integer not null default 30,
  temperatura_suelo numeric(4,1),
  origen text not null default 'manual',
  medido_en timestamptz not null default now(),
  constraint lecturas_profundidad_cm_check check (profundidad_cm > 0),
  constraint lecturas_origen_check check (origen in ('manual','sensor','importacion'))
);

create table if not exists public.alertas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parcela_id uuid not null references public.parcelas(id) on delete cascade,
  lectura_id uuid,
  nivel text not null check (nivel in ('amarillo','rojo')),
  tipo text not null default 'riego',
  mensaje text not null,
  causa text,
  estado text not null default 'activa' check (estado in ('activa','resuelta','descartada')),
  resuelta_en timestamptz,
  created_at timestamptz not null default now(),
  constraint alertas_lectura_id_fkey
    foreign key (lectura_id) references public.lecturas(id) on delete set null
);

-- 2. Migración idempotente de columnas y constraints -------------------------
-- `create table if not exists` no añade columnas a tablas ya existentes.

alter table public.parcelas
  add column if not exists cultivo_id uuid,
  add column if not exists tipo_suelo text,
  add column if not exists humedad_critica_baja_custom numeric(5,2),
  add column if not exists humedad_min_optima_custom numeric(5,2),
  add column if not exists humedad_max_optima_custom numeric(5,2),
  add column if not exists humedad_critica_alta_custom numeric(5,2),
  add column if not exists ultima_lectura_en timestamptz,
  add column if not exists geometria jsonb,
  add column if not exists color text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.lecturas
  add column if not exists profundidad_cm integer not null default 30,
  add column if not exists temperatura_suelo numeric(4,1),
  add column if not exists origen text not null default 'manual';

alter table public.alertas
  add column if not exists lectura_id uuid,
  add column if not exists resuelta_en timestamptz;

alter table public.parcelas drop constraint if exists parcelas_cultivo_id_fkey;
alter table public.parcelas add constraint parcelas_cultivo_id_fkey
  foreign key (cultivo_id) references public.cultivos(id) on delete set null;

alter table public.alertas drop constraint if exists alertas_lectura_id_fkey;
alter table public.alertas add constraint alertas_lectura_id_fkey
  foreign key (lectura_id) references public.lecturas(id) on delete set null;

alter table public.parcelas drop constraint if exists parcelas_tipo_suelo_check;
alter table public.parcelas add constraint parcelas_tipo_suelo_check
  check (tipo_suelo in ('arenoso','franco','arcilloso','limoso'));

alter table public.parcelas drop constraint if exists parcelas_latitud_check;
alter table public.parcelas add constraint parcelas_latitud_check
  check (latitud is null or latitud between -90 and 90);

alter table public.parcelas drop constraint if exists parcelas_longitud_check;
alter table public.parcelas add constraint parcelas_longitud_check
  check (longitud is null or longitud between -180 and 180);

alter table public.parcelas drop constraint if exists parcelas_geometria_check;
alter table public.parcelas add constraint parcelas_geometria_check check (
  geometria is null or case
    when jsonb_typeof(geometria) <> 'object' then false
    when geometria->>'type' <> 'Polygon' then false
    when jsonb_typeof(geometria->'coordinates') <> 'array' then false
    when jsonb_array_length(geometria->'coordinates') = 0 then false
    when jsonb_typeof(geometria->'coordinates'->0) <> 'array' then false
    when jsonb_array_length(geometria->'coordinates'->0) < 4 then false
    else geometria->'coordinates'->0->0
      = geometria->'coordinates'->0->(jsonb_array_length(geometria->'coordinates'->0) - 1)
  end
);

alter table public.parcelas drop constraint if exists parcelas_color_check;
alter table public.parcelas add constraint parcelas_color_check
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.parcelas drop constraint if exists parcelas_umbrales_custom_check;
alter table public.parcelas add constraint parcelas_umbrales_custom_check check (
  (
    humedad_critica_baja_custom is null
    and humedad_min_optima_custom is null
    and humedad_max_optima_custom is null
    and humedad_critica_alta_custom is null
  )
  or
  (
    humedad_critica_baja_custom is not null
    and humedad_min_optima_custom is not null
    and humedad_max_optima_custom is not null
    and humedad_critica_alta_custom is not null
    and humedad_critica_baja_custom between 0 and 100
    and humedad_min_optima_custom between 0 and 100
    and humedad_max_optima_custom between 0 and 100
    and humedad_critica_alta_custom between 0 and 100
    and humedad_critica_baja_custom <= humedad_min_optima_custom
    and humedad_min_optima_custom <= humedad_max_optima_custom
    and humedad_max_optima_custom <= humedad_critica_alta_custom
  )
);

alter table public.lecturas drop constraint if exists lecturas_profundidad_cm_check;
alter table public.lecturas add constraint lecturas_profundidad_cm_check
  check (profundidad_cm > 0);

alter table public.lecturas drop constraint if exists lecturas_origen_check;
alter table public.lecturas add constraint lecturas_origen_check
  check (origen in ('manual','sensor','importacion'));

-- 3. Catálogo de referencia y backfills --------------------------------------
-- ON CONFLICT DO NOTHING: reaplicar no sobrescribe ajustes manuales del catálogo.

insert into public.cultivos
  (nombre, slug, humedad_critica_baja, humedad_min_optima,
   humedad_max_optima, humedad_critica_alta, ph_min, ph_max)
values
  ('Olivar',  'olivar',  20.00, 30.00, 70.00, 80.00, 6.0, 8.5),
  ('Girasol', 'girasol', 20.00, 30.00, 70.00, 80.00, 6.0, 7.5),
  ('Trigo',   'trigo',   20.00, 30.00, 70.00, 80.00, 6.0, 7.5)
on conflict (slug) do nothing;

-- El formulario sigue enviando `cultivo` en texto; la BD resuelve el FK.
update public.parcelas p
set cultivo_id = c.id
from public.cultivos c
where p.cultivo_id is null
  and c.slug = lower(trim(p.cultivo));

update public.parcelas p
set ultima_lectura_en = l.medido_en
from (
  select parcela_id, max(medido_en) as medido_en
  from public.lecturas
  group by parcela_id
) l
where p.id = l.parcela_id
  and p.ultima_lectura_en is null;

update public.alertas
set resuelta_en = created_at
where estado = 'resuelta'
  and resuelta_en is null;

-- Recalcular estados guardados con los umbrales efectivos (custom > cultivo > 20/30/70/80).
update public.parcelas p
set estado = case
  when p.humedad_suelo < coalesce(p.humedad_critica_baja_custom, c.humedad_critica_baja, 20.00) then 'rojo'
  when p.humedad_suelo < coalesce(p.humedad_min_optima_custom, c.humedad_min_optima, 30.00) then 'amarillo'
  when p.humedad_suelo <= coalesce(p.humedad_max_optima_custom, c.humedad_max_optima, 70.00) then 'verde'
  when p.humedad_suelo <= coalesce(p.humedad_critica_alta_custom, c.humedad_critica_alta, 80.00) then 'amarillo'
  else 'rojo'
end
from public.cultivos c
where p.humedad_suelo is not null
  and p.cultivo_id = c.id;

-- Parcelas sin cultivo resuelto usan sus custom (si los hay) o los umbrales históricos.
update public.parcelas
set estado = case
  when humedad_suelo < coalesce(humedad_critica_baja_custom, 20.00) then 'rojo'
  when humedad_suelo < coalesce(humedad_min_optima_custom, 30.00) then 'amarillo'
  when humedad_suelo <= coalesce(humedad_max_optima_custom, 70.00) then 'verde'
  when humedad_suelo <= coalesce(humedad_critica_alta_custom, 80.00) then 'amarillo'
  else 'rojo'
end
where humedad_suelo is not null
  and cultivo_id is null;

-- 4. Índices ----------------------------------------------------------------

create index if not exists parcelas_user_id_idx
  on public.parcelas (user_id);
create index if not exists parcelas_cultivo_id_idx
  on public.parcelas (cultivo_id);
create index if not exists lecturas_parcela_medido_idx
  on public.lecturas (parcela_id, medido_en desc);
create index if not exists lecturas_user_id_idx
  on public.lecturas (user_id);
create index if not exists alertas_user_estado_idx
  on public.alertas (user_id, estado);
create index if not exists alertas_parcela_id_idx
  on public.alertas (parcela_id);
-- Cubre el FK alertas.lectura_id (advisor 0001) y el lookup por medición.
create index if not exists alertas_lectura_id_idx
  on public.alertas (lectura_id);

-- Fase 5: una sola alerta activa por parcela y tipo. Es la red de seguridad
-- frente al check-then-insert del cliente (doble clic o dos pestañas).
create unique index if not exists alertas_activas_por_tipo_idx
  on public.alertas (parcela_id, tipo) where estado = 'activa';

-- 5. Funciones y triggers ----------------------------------------------------

-- Resuelve el FK del cultivo (la UI puede enviar solo texto), recalcula el
-- semáforo con los umbrales efectivos y marca la fecha de actualización.
-- Así el estado es competencia de la BD también al dar de alta o editar.
create or replace function public.on_parcela_before_save() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_resolver boolean;
  v_critico_bajo numeric(5,2);
  v_min_optimo numeric(5,2);
  v_max_optimo numeric(5,2);
  v_critico_alta numeric(5,2);
begin
  if tg_op = 'UPDATE' then
    v_resolver := new.cultivo_id is null
      or new.cultivo is distinct from old.cultivo;
  else
    v_resolver := new.cultivo_id is null;
  end if;

  if v_resolver then
    select c.id into new.cultivo_id
    from public.cultivos c
    where c.slug = lower(trim(new.cultivo));
  end if;

  -- Agregado sin GROUP BY: siempre devuelve una fila, con los valores
  -- históricos por defecto si el cultivo no está en el catálogo.
  select
    coalesce(max(c.humedad_critica_baja), 20.00),
    coalesce(max(c.humedad_min_optima), 30.00),
    coalesce(max(c.humedad_max_optima), 70.00),
    coalesce(max(c.humedad_critica_alta), 80.00)
  into
    v_critico_bajo, v_min_optimo, v_max_optimo, v_critico_alta
  from public.cultivos c
  where c.id = new.cultivo_id;

  new.estado := case
    when new.humedad_suelo is null then 'verde'
    when new.humedad_suelo < coalesce(new.humedad_critica_baja_custom, v_critico_bajo) then 'rojo'
    when new.humedad_suelo < coalesce(new.humedad_min_optima_custom, v_min_optimo) then 'amarillo'
    when new.humedad_suelo <= coalesce(new.humedad_max_optima_custom, v_max_optimo) then 'verde'
    when new.humedad_suelo <= coalesce(new.humedad_critica_alta_custom, v_critico_alta) then 'amarillo'
    else 'rojo'
  end;

  new.updated_at := now();
  return new;
end; $$;

drop trigger if exists on_parcela_before_save on public.parcelas;
create trigger on_parcela_before_save
  before insert or update on public.parcelas
  for each row execute function public.on_parcela_before_save();

revoke execute on function public.on_parcela_before_save() from anon, authenticated, public;

-- Una sola escritura atómica al insertar una lectura:
--   1. estado según umbrales efectivos (custom > cultivo > 20/30/70/80);
--   2. caché en parcelas solo si la lectura no es más antigua que la última;
--   3. alertas riego/drenaje con ON CONFLICT sobre el índice parcial.
create or replace function public.on_lectura_inserted() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_critico_bajo numeric(5,2);
  v_min_optimo numeric(5,2);
  v_max_optimo numeric(5,2);
  v_critico_alta numeric(5,2);
  v_ultima_lectura_en timestamptz;
  v_actual boolean;
  v_humedad numeric(5,2) := new.humedad_suelo;
  v_estado text;
  v_nivel text;
  v_tipo text;
  v_mensaje text;
  v_causa text;
begin
  select
    coalesce(p.humedad_critica_baja_custom, c.humedad_critica_baja, 20.00),
    coalesce(p.humedad_min_optima_custom, c.humedad_min_optima, 30.00),
    coalesce(p.humedad_max_optima_custom, c.humedad_max_optima, 70.00),
    coalesce(p.humedad_critica_alta_custom, c.humedad_critica_alta, 80.00),
    p.ultima_lectura_en
  into
    v_critico_bajo, v_min_optimo, v_max_optimo, v_critico_alta, v_ultima_lectura_en
  from public.parcelas p
  left join public.cultivos c on c.id = p.cultivo_id
  where p.id = new.parcela_id
    and p.user_id = new.user_id;

  if not found then
    return new;
  end if;

  -- Lecturas históricas: se conservan, pero no pueden sobrescribir el estado
  -- actual ni generar una alerta que contradiga la última medición.
  v_actual := new.medido_en >= coalesce(v_ultima_lectura_en, '-infinity'::timestamptz);
  if not v_actual then
    return new;
  end if;

  if v_humedad < v_critico_bajo then
    v_estado := 'rojo';
    v_nivel := 'rojo';
    v_tipo := 'riego';
    v_mensaje := 'Humedad crítica: riega hoy';
    v_causa := format(
      'Humedad %s %% < umbral %s %% (crítico)', round(v_humedad, 2), v_critico_bajo
    );
  elsif v_humedad < v_min_optimo then
    v_estado := 'amarillo';
    v_nivel := 'amarillo';
    v_tipo := 'riego';
    v_mensaje := 'Humedad baja: planifica el riego';
    v_causa := format(
      'Humedad %s %% entre %s %% y %s %% (baja)',
      round(v_humedad, 2), v_critico_bajo, v_min_optimo
    );
  elsif v_humedad <= v_max_optimo then
    v_estado := 'verde';
    v_nivel := null;
    v_tipo := null;
    v_mensaje := 'Sin incidencias';
    v_causa := null;
  elsif v_humedad <= v_critico_alta then
    v_estado := 'amarillo';
    v_nivel := 'amarillo';
    v_tipo := 'drenaje';
    v_mensaje := 'Exceso de agua: evita regar';
    v_causa := format(
      'Humedad %s %% > umbral %s %% (alta)', round(v_humedad, 2), v_max_optimo
    );
  else
    v_estado := 'rojo';
    v_nivel := 'rojo';
    v_tipo := 'drenaje';
    v_mensaje := 'Encharcamiento: revisa el drenaje';
    v_causa := format(
      'Humedad %s %% > umbral %s %% (encharcamiento)',
      round(v_humedad, 2), v_critico_alta
    );
  end if;

  update public.parcelas
  set humedad_suelo = v_humedad,
      estado = v_estado,
      ultima_lectura_en = new.medido_en,
      updated_at = now()
  where id = new.parcela_id
    and user_id = new.user_id;

  if v_estado = 'verde' then
    update public.alertas
    set estado = 'resuelta',
        resuelta_en = now()
    where parcela_id = new.parcela_id
      and user_id = new.user_id
      and estado = 'activa';
  else
    -- Al cambiar de riego a drenaje (o al revés) se cierra la activa anterior:
    -- nunca dos avisos activos contradictorios para la misma parcela.
    update public.alertas
    set estado = 'resuelta',
        resuelta_en = now()
    where parcela_id = new.parcela_id
      and user_id = new.user_id
      and estado = 'activa'
      and tipo <> v_tipo;

    insert into public.alertas
      (user_id, parcela_id, nivel, tipo, mensaje, causa, lectura_id)
    values
      (new.user_id, new.parcela_id, v_nivel, v_tipo, v_mensaje, v_causa, new.id)
    on conflict (parcela_id, tipo) where estado = 'activa'
    do update set
      nivel = excluded.nivel,
      mensaje = excluded.mensaje,
      causa = excluded.causa,
      lectura_id = excluded.lectura_id;
  end if;

  return new;
end; $$;

drop trigger if exists on_lectura_inserted on public.lecturas;
create trigger on_lectura_inserted
  after insert on public.lecturas
  for each row execute function public.on_lectura_inserted();

revoke execute on function public.on_lectura_inserted() from anon, authenticated, public;

-- 6. Vista de umbrales efectivos ---------------------------------------------
-- security_invoker = true: la RLS de parcelas se aplica al usuario llamante.
-- El trigger NO depende de esta vista (para poder reaplicar el archivo).

drop view if exists public.parcelas_con_umbrales;
create view public.parcelas_con_umbrales with (security_invoker = true) as
select
  p.*,
  c.nombre as cultivo_nombre,
  coalesce(p.humedad_critica_baja_custom, c.humedad_critica_baja, 20.00)
    as humedad_critica_baja_efectiva,
  coalesce(p.humedad_min_optima_custom, c.humedad_min_optima, 30.00)
    as humedad_min_optima_efectiva,
  coalesce(p.humedad_max_optima_custom, c.humedad_max_optima, 70.00)
    as humedad_max_optima_efectiva,
  coalesce(p.humedad_critica_alta_custom, c.humedad_critica_alta, 80.00)
    as humedad_critica_alta_efectiva
from public.parcelas p
left join public.cultivos c on c.id = p.cultivo_id;

-- 7. Permisos de la Data API -------------------------------------------------
-- RLS decide QUÉ filas ve cada usuario; los GRANT deciden SI puede llamar a la API.
-- anon no recibe ningún permiso: hasta la Fase 3 solo entra authenticated.

grant select, insert, update, delete on
  public.profiles, public.parcelas, public.lecturas, public.alertas
  to authenticated;
grant select, insert, update, delete on
  public.profiles, public.parcelas, public.lecturas, public.alertas
  to service_role;

grant select on public.cultivos to authenticated, service_role;
grant select on public.parcelas_con_umbrales to authenticated, service_role;

revoke all on public.cultivos from anon;
revoke all on public.parcelas_con_umbrales from anon;
-- Supabase otorga por defecto REFERENCES/TRIGGER/TRUNCATE a anon en el schema
-- public; la app solo usa authenticated, así que se retiran también aquí.
revoke all on public.profiles, public.parcelas, public.lecturas, public.alertas from anon;

-- 8. Row Level Security ------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.parcelas enable row level security;
alter table public.lecturas enable row level security;
alter table public.alertas  enable row level security;
alter table public.cultivos enable row level security;

drop policy if exists "perfil propio" on public.profiles;
create policy "perfil propio" on public.profiles for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "parcelas propias" on public.parcelas;
create policy "parcelas propias" on public.parcelas for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "lecturas propias" on public.lecturas;
create policy "lecturas propias" on public.lecturas for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.parcelas p
      where p.id = parcela_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "alertas propias" on public.alertas;
create policy "alertas propias" on public.alertas for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.parcelas p
      where p.id = parcela_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "cultivos legibles" on public.cultivos;
create policy "cultivos legibles" on public.cultivos for select to authenticated
  using (true);

-- 9. Perfil automático al registrarse ---------------------------------------

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nombre)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- La función es SECURITY DEFINER (necesario para escribir en public.profiles
-- desde un trigger de auth.users), pero no debe ser llamable desde la API.
revoke execute on function public.handle_new_user() from anon, authenticated, public;
