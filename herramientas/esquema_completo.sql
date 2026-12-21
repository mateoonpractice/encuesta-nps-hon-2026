-- Convive con la encuesta CX Bancos en el mismo proyecto Supabase: todo lleva prefijo nps_.
-- Encuesta NPS Competitivo Banco Cuscatlán HON 2026: esquema completo, seguridad y RPCs (plantilla CX Bancos 2026 + estado filtrada,
-- tipo numero, min_marcadas, validacion de texto y control de opciones_desde / ocultar_marcadas_en en servidor).
create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;

-- Cuestionario (fuente única, mismo JSON que usa el formulario)
create table public.nps_cuestionario (
  version     text primary key,
  definicion  jsonb not null,
  activo      boolean not null default false,
  creado_en   timestamptz not null default now()
);
create unique index nps_cuestionario_un_activo on public.nps_cuestionario (activo) where activo;

create table public.nps_entrevistas (
  id             uuid primary key,                -- generado en la tablet (idempotente)
  version        text not null references public.nps_cuestionario(version),
  estado         text not null check (estado in ('completa','incompleta','rechazo','filtrada')),
  es_prueba      boolean not null default false,
  inicio         timestamptz,
  fin            timestamptz,
  dispositivo    text,
  respuestas     jsonb not null default '{}'::jsonb,
  recibido_en    timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index nps_entrevistas_recibido_en on public.nps_entrevistas (recibido_en);

create table privado.nps_config (clave_hash text not null);

alter table public.nps_cuestionario enable row level security;
alter table public.nps_entrevistas  enable row level security;   -- sin políticas: nadie lee ni escribe directo
create policy "nps lectura publica cuestionario activo" on public.nps_cuestionario for select to anon, authenticated using (activo);

-- ============================================================
-- Evaluador de reglas (misma semántica que motor.js)
-- ============================================================
create or replace function privado.nps_cumple(c jsonb, r jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare x jsonb; v text[]; ref text;
begin
  if c is null or jsonb_typeof(c) = 'null' then return true; end if;
  if c ? 'todas' then
    for x in select * from jsonb_array_elements(c->'todas') loop
      if not privado.nps_cumple(x, r) then return false; end if;
    end loop;
    return true;
  end if;
  if c ? 'alguna' then
    for x in select * from jsonb_array_elements(c->'alguna') loop
      if privado.nps_cumple(x, r) then return true; end if;
    end loop;
    return false;
  end if;
  ref := c->>'p';
  if jsonb_typeof(r->ref) = 'array' then v := array(select jsonb_array_elements_text(r->ref));
  elsif r->ref is null or jsonb_typeof(r->ref) = 'null' or r->>ref = '' then v := '{}';
  else v := array[r->>ref];
  end if;
  case c->>'op'
    when 'en'          then return v && array(select jsonb_array_elements_text(c->'valores'));
    when 'no_en'       then return cardinality(v) > 0 and not (v && array(select jsonb_array_elements_text(c->'valores')));
    when 'respondida'  then return cardinality(v) > 0;
    when 'mayor_igual' then return cardinality(v) > 0 and v[1]::numeric >= (c->>'valor')::numeric;
    when 'menor_igual' then return cardinality(v) > 0 and v[1]::numeric <= (c->>'valor')::numeric;
    else raise exception 'condicion_invalida: %', c;
  end case;
end $$;

create or replace function privado.nps_validar(def jsonb, r jsonb, p_estado text)
returns text language plpgsql stable set search_path = '' as $$
declare
  q jsonb; cod text; val jsonb; vis boolean; fin text := null;
  ops text[]; arr text[]; n numeric; k text; txt jsonb; o jsonb; req int; i int;
  completa boolean := p_estado in ('completa','rechazo','filtrada');
  marc text[]; sie text[];
begin
  for k in select jsonb_object_keys(r) loop
    if not exists (select 1 from jsonb_array_elements(def->'preguntas') x
                   where x->>'codigo' = k or x->>'codigo' || '__txt' = k) then
      raise exception 'pregunta_desconocida: %', k;
    end if;
  end loop;

  for q in select x from jsonb_array_elements(def->'preguntas') x order by (x->>'orden')::int loop
    cod := q->>'codigo';
    val := r->cod;
    if val is not null and (jsonb_typeof(val) = 'null' or val = '""'::jsonb or val = '[]'::jsonb) then val := null; end if;
    vis := (fin is null or coalesce((q->>'mostrar_al_terminar')::boolean, false)) and privado.nps_cumple(q->'mostrar_si', r);
    if not vis then
      if val is not null or r ? (cod || '__txt') then raise exception 'respuesta_en_pregunta_oculta: %', cod; end if;
      continue;
    end if;
    if val is null then
      if completa and coalesce((q->>'obligatoria')::boolean, true) then raise exception 'falta_respuesta: %', cod; end if;
      continue;
    end if;

    -- códigos válidos (opciones propias o lista compartida)
    if q->>'tipo' in ('unica','multiple') then
      if q ? 'opciones' then ops := array(select jsonb_array_elements(q->'opciones')->>'codigo');
      elsif q ? 'opciones_de_lista' then ops := array(select jsonb_array_elements(def->'listas'->(q->>'opciones_de_lista'))->>'codigo');
      else -- P2: mismas opciones que su fuente
        ops := array(select jsonb_array_elements_text(r->(q->'opciones_desde'->>'pregunta')));
      end if;
    end if;

    case q->>'tipo'
      when 'unica' then
        if jsonb_typeof(val) <> 'string' or not (val#>>'{}' = any(ops)) then raise exception 'opcion_invalida: %', cod; end if;
        arr := array[val#>>'{}'];
      when 'multiple' then
        if jsonb_typeof(val) <> 'array' then raise exception 'formato_invalido: %', cod; end if;
        arr := array(select jsonb_array_elements_text(val));
        if completa and q ? 'min_marcadas' and cardinality(arr) < (q->>'min_marcadas')::int
           and not exists (select 1 from jsonb_array_elements(coalesce(q->'opciones','[]')) o2 where (o2->>'exclusiva')::boolean and o2->>'codigo' = any(arr)) then
          raise exception 'faltan_opciones: %', cod;
        end if;
        if cardinality(arr) <> (select count(distinct x) from unnest(arr) x)
           or not (arr <@ ops)
           or (cardinality(arr) > 1 and exists (select 1 from jsonb_array_elements(coalesce(q->'opciones','[]')) o2
                where (o2->>'exclusiva')::boolean and o2->>'codigo' = any(arr))) then
          raise exception 'opcion_invalida: %', cod;
        end if;
      when 'escala' then
        if jsonb_typeof(val) <> 'number' then raise exception 'numero_invalido: %', cod; end if;
        n := (val#>>'{}')::numeric;
        if n <> trunc(n) or n < (q->'escala'->>'min')::numeric or n > (q->'escala'->>'max')::numeric then
          raise exception 'numero_invalido: %', cod;
        end if;
      when 'abierta' then
        if jsonb_typeof(val) <> 'array' or jsonb_array_length(val) > (q->>'casillas')::int then raise exception 'formato_invalido: %', cod; end if;
        req := (q->>'casillas_obligatorias')::int;
        for i in 0 .. jsonb_array_length(val) - 1 loop
          if jsonb_typeof(val->i) <> 'string' or char_length(val->>i) > 2000 then raise exception 'texto_invalido: %', cod; end if;
          if completa and i < req and btrim(val->>i) = '' then raise exception 'falta_respuesta: %', cod; end if;
        end loop;
        if completa and jsonb_array_length(val) < req then raise exception 'falta_respuesta: %', cod; end if;
      when 'numero' then
        if jsonb_typeof(val) <> 'number' then raise exception 'numero_invalido: %', cod; end if;
        n := (val#>>'{}')::numeric;
        if n <> trunc(n) or n < (q->'rango'->>'min')::numeric or n > (q->'rango'->>'max')::numeric then
          raise exception 'numero_invalido: %', cod;
        end if;
      when 'telefono' then
        if jsonb_typeof(val) <> 'string' or (val#>>'{}') !~ '^\d{8}$' then raise exception 'telefono_invalido: %', cod; end if;
      when 'texto' then
        if jsonb_typeof(val) <> 'string' or char_length(btrim(val#>>'{}')) not between 1 and 300
           or (q ? 'validacion' and btrim(val#>>'{}') !~ (q->'validacion'->>'regex')) then raise exception 'texto_invalido: %', cod; end if;
      else raise exception 'tipo_desconocido: %', cod;
    end case;

    -- opciones filtradas por otra pregunta (mismo criterio que motor.js)
    if q->>'tipo' in ('unica','multiple') and q ? 'opciones' and q ? 'opciones_desde' then
      marc := case when jsonb_typeof(r->(q->'opciones_desde'->>'pregunta')) = 'array'
                   then array(select jsonb_array_elements_text(r->(q->'opciones_desde'->>'pregunta')))
                   else array_remove(array[r->>(q->'opciones_desde'->>'pregunta')], null) end;
      sie := array(select jsonb_array_elements_text(coalesce(q->'opciones_desde'->'siempre','[]')));
      if not (arr <@ (marc || sie)) then raise exception 'opcion_invalida: %', cod; end if;
    end if;
    if q->>'tipo' in ('unica','multiple') and q ? 'ocultar_marcadas_en' then
      marc := case when jsonb_typeof(r->(q->'ocultar_marcadas_en'->>'pregunta')) = 'array'
                   then array(select jsonb_array_elements_text(r->(q->'ocultar_marcadas_en'->>'pregunta')))
                   else array_remove(array[r->>(q->'ocultar_marcadas_en'->>'pregunta')], null) end;
      sie := array(select jsonb_array_elements_text(coalesce(q->'ocultar_marcadas_en'->'excepto','[]')));
      if exists (select 1 from unnest(arr) x where x = any(marc) and not (x = any(sie))) then raise exception 'opcion_invalida: %', cod; end if;
    end if;

    -- textos de "Otro" y abiertas condicionales: obligatorios al marcar, prohibidos si no
    txt := coalesce(r->(cod || '__txt'), '{}'::jsonb);
    if jsonb_typeof(txt) <> 'object' then raise exception 'formato_invalido: %__txt', cod; end if;
    for k in select jsonb_object_keys(txt) loop
      if not (k = any(arr)) or not exists (select 1 from jsonb_array_elements(coalesce(q->'opciones','[]')) o2
                                           where o2->>'codigo' = k and o2 ? 'abre_texto')
         or char_length(txt->>k) > 2000 then
        raise exception 'texto_invalido: %__txt', cod;
      end if;
    end loop;
    if completa and q->>'tipo' in ('unica','multiple') then
      for o in select x from jsonb_array_elements(coalesce(q->'opciones','[]')) x where x ? 'abre_texto' and x->>'codigo' = any(arr) loop
        if coalesce(btrim(txt->>(o->>'codigo')), '') = '' then raise exception 'falta_texto: %_%', cod, o->>'codigo'; end if;
      end loop;
    end if;

    if fin is null and q ? 'terminar_si' and privado.nps_cumple(q->'terminar_si', r) then fin := coalesce(q->>'estado_si_termina', 'completa'); end if;
  end loop;

  if p_estado = 'incompleta' then return 'incompleta'; end if;   -- pausada: no se cierra aunque ya haya un fin
  if fin in ('rechazo','filtrada') then return fin; end if;
  if p_estado in ('rechazo','filtrada') then raise exception 'estado_invalido'; end if;
  return p_estado;
end $$;


-- Guardar o actualizar una entrevista (parcial o final). Idempotente por id (UUID generado en la tablet).
create or replace function public.nps_guardar_entrevista(p_e jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_def jsonb; v_estado text; v_prev public.nps_entrevistas; v_id uuid;
begin
  if p_e is null or jsonb_typeof(p_e) <> 'object' or jsonb_typeof(p_e->'respuestas') <> 'object'
     or pg_column_size(p_e) > 200000 then raise exception 'formato_invalido'; end if;
  begin v_id := (p_e->>'id')::uuid; exception when others then raise exception 'formato_invalido'; end;
  select c.definicion into v_def from public.nps_cuestionario c where c.version = p_e->>'version';
  if v_def is null then raise exception 'version_desconocida'; end if;
  if coalesce(p_e->>'estado','') not in ('completa','incompleta','rechazo','filtrada') then raise exception 'estado_invalido'; end if;

  v_estado := privado.nps_validar(v_def, p_e->'respuestas', p_e->>'estado');

  select * into v_prev from public.nps_entrevistas where id = v_id;
  if found then
    if v_prev.estado in ('completa','rechazo','filtrada') then return v_prev.estado; end if;
    update public.nps_entrevistas set estado = v_estado, respuestas = p_e->'respuestas',
           fin = (p_e->>'fin')::timestamptz, actualizado_en = now()
     where id = v_id;
  else
    insert into public.nps_entrevistas(id, version, estado, es_prueba, inicio, fin, dispositivo, respuestas)
    values (v_id, p_e->>'version', v_estado, coalesce((p_e->>'es_prueba')::boolean, false),
            (p_e->>'inicio')::timestamptz, (p_e->>'fin')::timestamptz, left(p_e->>'dispositivo', 100), p_e->'respuestas');
  end if;
  return v_estado;
end $$;

create or replace function public.nps_exportar_entrevistas(p_clave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  select exists (select 1 from privado.nps_config c where c.clave_hash = extensions.crypt(coalesce(p_clave, ''), c.clave_hash)) into ok;
  if not ok then perform pg_sleep(1); raise exception 'clave_incorrecta'; end if;
  return jsonb_build_object(
    'entrevistas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'version', e.version, 'estado', e.estado, 'es_prueba', e.es_prueba,
        'inicio', e.inicio, 'fin', e.fin, 'recibido_en', e.recibido_en, 'dispositivo', e.dispositivo, 'respuestas', e.respuestas)
        order by e.inicio) from public.nps_entrevistas e), '[]'::jsonb));
end $$;

-- ============================================================
-- Permisos: Supabase da EXECUTE a anon en funciones nuevas de public. Cerrar y abrir solo lo necesario.
-- ============================================================
revoke all on schema privado from public, anon, authenticated;
revoke all on privado.nps_config from public, anon, authenticated;
revoke execute on function privado.nps_cumple(jsonb, jsonb), privado.nps_validar(jsonb, jsonb, text) from public, anon, authenticated;
revoke all on public.nps_entrevistas from anon, authenticated;
revoke insert, update, delete, truncate on public.nps_cuestionario from anon, authenticated;
grant select on public.nps_cuestionario to anon, authenticated;
revoke execute on function public.nps_guardar_entrevista(jsonb), public.nps_exportar_entrevistas(text) from public;
grant  execute on function public.nps_guardar_entrevista(jsonb), public.nps_exportar_entrevistas(text) to anon, authenticated;

-- Clave de descarga (la pone el dueño a mano en el SQL Editor; nunca en el repo):
-- insert into privado.nps_config(clave_hash) values (extensions.crypt('CLAVE-LARGA', extensions.gen_salt('bf')));

-- ============================================================
-- Seguimiento de campo (seguimiento.html): solo conteos y nombre del encuestador, nunca respuestas ni datos del entrevistado.
-- Acepta la clave de seguimiento (para supervisores) o la clave de descarga.
-- ============================================================
create table privado.nps_config_seguimiento (clave_hash text not null);
revoke all on privado.nps_config_seguimiento from public, anon, authenticated;

create or replace function public.nps_seguimiento(p_clave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  select exists (
    select 1 from (select c.clave_hash from privado.nps_config_seguimiento c union all select d.clave_hash from privado.nps_config d) k
     where k.clave_hash = extensions.crypt(coalesce(p_clave, ''), k.clave_hash)) into ok;
  if not ok then perform pg_sleep(1); raise exception 'clave_incorrecta'; end if;
  return jsonb_build_object(
    'ultima', (select jsonb_object_agg(case when u.es_prueba then 'prueba' else 'real' end, u.f)
                 from (select e.es_prueba, max(e.recibido_en) f from public.nps_entrevistas e group by 1) u),
    'filas', coalesce((select jsonb_agg(to_jsonb(t)) from (
        select e.es_prueba, e.estado,
               to_char(coalesce(e.inicio, e.recibido_en) at time zone 'America/Tegucigalpa', 'YYYY-MM-DD') as dia,
               e.respuestas->>'P47' as municipio, e.respuestas->>'P4' as banco,
               btrim(regexp_replace(coalesce(e.respuestas->>'P48', ''), '\s+', ' ', 'g')) as encuestador,
               count(*)::int as n
          from public.nps_entrevistas e group by 1, 2, 3, 4, 5, 6) t), '[]'::jsonb));
end $$;
revoke execute on function public.nps_seguimiento(text) from public;
grant  execute on function public.nps_seguimiento(text) to anon, authenticated;

-- Clave de seguimiento (la pone el dueño a mano en el SQL Editor; nunca en el repo):
-- insert into privado.nps_config_seguimiento(clave_hash) values (extensions.crypt('CLAVE-LARGA', extensions.gen_salt('bf')));
