-- =====================================================================
--  세움종합건설 현장일보 앱 - Supabase 설정 스크립트
--  사용법: Supabase 프로젝트 > SQL Editor > New query 에 이 파일 내용을
--          전부 붙여넣고 [Run] 한 번 누르면 됩니다. (여러 번 실행해도 안전)
--  최초 본사 코드는 0000 입니다. 앱에서 꼭 바꿔 주세요.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 표 (테이블) ----------
create table if not exists app_settings (
  key   text primary key,
  value text
);
insert into app_settings(key, value) values ('hq_code', '0000')
  on conflict (key) do nothing;

create table if not exists sites (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,
  name       text not null,
  info       jsonb not null default '{}'::jsonb,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists docs (
  id         uuid primary key default gen_random_uuid(),
  site_id    uuid not null references sites(id) on delete cascade,
  type       text not null,
  doc_date   date not null,
  title      text not null default '',
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists docs_site_type_date on docs(site_id, type, doc_date);
create index if not exists docs_date on docs(doc_date);

-- 표는 직접 열람 금지 (아래 함수로만 접근)
alter table app_settings enable row level security;
alter table sites        enable row level security;
alter table docs         enable row level security;
revoke all on app_settings, sites, docs from anon, authenticated;

-- ---------- 내부 도우미 ----------
-- 앞쪽 숫자만 읽기 (예: '210M2' → 210, '1,200' → 1200)
create or replace function _num(t text) returns numeric
language sql immutable as $$
  select coalesce(nullif(substring(replace(coalesce(t, ''), ',', '') from '^\s*(-?[0-9]+(?:\.[0-9]+)?)'), '')::numeric, 0)
$$;

-- 코드 확인: role = 'hq' | 'site' | null
create or replace function _auth(p_code text, out role text, out sid uuid)
language plpgsql security definer set search_path = public as $$
begin
  role := null; sid := null;
  if p_code is null or length(trim(p_code)) = 0 then return; end if;
  if exists(select 1 from app_settings where key = 'hq_code' and value = trim(p_code)) then
    role := 'hq'; return;
  end if;
  select s.id into sid from sites s where s.code = trim(p_code) and s.active;
  if sid is not null then role := 'site'; end if;
end $$;

create or replace function _site_json(s sites) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name, 'info', s.info,
                            'active', s.active, 'created_at', s.created_at)
$$;

-- ---------- 접속 ----------
create or replace function app_login(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; s sites;
begin
  select * into a from _auth(p_code);
  if a.role = 'hq' then return jsonb_build_object('role', 'hq'); end if;
  if a.role = 'site' then
    select * into s from sites where id = a.sid;
    return jsonb_build_object('role', 'site', 'site', _site_json(s));
  end if;
  perform pg_sleep(1);  -- 코드 무작위 대입 지연
  return null;
end $$;

-- ---------- 현장 ----------
create or replace function app_sites(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from _auth(p_code);
  if a.role = 'hq' then
    return coalesce((select jsonb_agg(_site_json(s) order by s.active desc, s.created_at) from sites s), '[]'::jsonb);
  elsif a.role = 'site' then
    return coalesce((select jsonb_agg(_site_json(s)) from sites s where s.id = a.sid), '[]'::jsonb);
  end if;
  raise exception '접속 코드가 올바르지 않습니다';
end $$;

create or replace function app_site_save(p_code text, p_site jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; s sites; v_id uuid; v_code text; tries int := 0;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  v_id := nullif(p_site->>'id', '')::uuid;

  if a.role = 'site' then
    if v_id is null or v_id <> a.sid then raise exception '권한이 없습니다'; end if;
    update sites set info = coalesce(p_site->'info', info) where id = v_id returning * into s;
    return _site_json(s);
  end if;

  -- 본사
  v_code := nullif(trim(coalesce(p_site->>'code', '')), '');
  if v_code is not null then
    if v_code !~ '^[0-9]{4,8}$' then raise exception '코드는 숫자 4~8자리로 정해 주세요'; end if;
    if exists(select 1 from app_settings where key = 'hq_code' and value = v_code) then
      raise exception '본사 코드와 같은 코드는 쓸 수 없습니다'; end if;
    if exists(select 1 from sites where code = v_code and (v_id is null or id <> v_id)) then
      raise exception '이미 다른 현장이 쓰는 코드입니다'; end if;
  end if;

  if v_id is null then
    if v_code is null then
      loop
        v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
        exit when not exists(select 1 from sites where code = v_code)
              and not exists(select 1 from app_settings where key = 'hq_code' and value = v_code);
        tries := tries + 1; if tries > 50 then raise exception '코드 생성 실패'; end if;
      end loop;
    end if;
    insert into sites(code, name, info, active)
    values (v_code, coalesce(nullif(p_site->>'name', ''), '새 현장'), coalesce(p_site->'info', '{}'::jsonb),
            coalesce((p_site->>'active')::boolean, true))
    returning * into s;
  else
    update sites set
      code   = coalesce(v_code, code),
      name   = coalesce(nullif(p_site->>'name', ''), name),
      info   = coalesce(p_site->'info', info),
      active = coalesce((p_site->>'active')::boolean, active)
    where id = v_id returning * into s;
  end if;
  return _site_json(s);
end $$;

create or replace function app_hq_code(p_code text, p_new text) returns boolean
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from _auth(p_code);
  if a.role is distinct from 'hq' then raise exception '권한이 없습니다'; end if;
  if p_new !~ '^[0-9]{4,8}$' then raise exception '코드는 숫자 4~8자리로 정해 주세요'; end if;
  if exists(select 1 from sites where code = p_new) then raise exception '현장 코드와 겹칩니다'; end if;
  update app_settings set value = p_new where key = 'hq_code';
  return true;
end $$;

-- ---------- 문서 ----------
create or replace function app_docs(p_code text, p_site uuid default null, p_type text default null,
                                    p_from date default null, p_to date default null,
                                    p_full boolean default false, p_limit int default 2000) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; v_site uuid;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  v_site := case when a.role = 'site' then a.sid else p_site end;
  return coalesce((
    select jsonb_agg(x order by x->>'doc_date' desc, x->>'created_at' desc) from (
      select jsonb_build_object('id', d.id, 'site_id', d.site_id, 'site_name', s.name, 'type', d.type,
               'doc_date', d.doc_date, 'title', d.title, 'created_at', d.created_at, 'updated_at', d.updated_at,
               'data', case when p_full then d.data else null end) as x
      from docs d join sites s on s.id = d.site_id
      where (v_site is null or d.site_id = v_site)
        and (p_type is null or d.type = p_type)
        and (p_from is null or d.doc_date >= p_from)
        and (p_to is null or d.doc_date <= p_to)
      order by d.doc_date desc, d.created_at desc
      limit p_limit
    ) t), '[]'::jsonb);
end $$;

create or replace function app_doc(p_code text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; r jsonb;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  select jsonb_build_object('id', d.id, 'site_id', d.site_id, 'site_name', s.name, 'type', d.type,
           'doc_date', d.doc_date, 'title', d.title, 'data', d.data,
           'created_at', d.created_at, 'updated_at', d.updated_at)
    into r from docs d join sites s on s.id = d.site_id
   where d.id = p_id and (a.role = 'hq' or d.site_id = a.sid);
  return r;
end $$;

create or replace function app_doc_save(p_code text, p_doc jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; v_id uuid; v_site uuid; d docs;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  v_id := nullif(p_doc->>'id', '')::uuid;
  v_site := (p_doc->>'site_id')::uuid;
  if a.role = 'site' and v_site is distinct from a.sid then raise exception '권한이 없습니다'; end if;

  if v_id is not null and exists(select 1 from docs where id = v_id) then
    if a.role = 'site' and not exists(select 1 from docs where id = v_id and site_id = a.sid) then
      raise exception '권한이 없습니다'; end if;
    update docs set doc_date = (p_doc->>'doc_date')::date, title = coalesce(p_doc->>'title', ''),
                    data = coalesce(p_doc->'data', '{}'::jsonb), updated_at = now()
     where id = v_id returning * into d;
  else
    insert into docs(id, site_id, type, doc_date, title, data)
    values (coalesce(v_id, gen_random_uuid()), v_site, p_doc->>'type', (p_doc->>'doc_date')::date,
            coalesce(p_doc->>'title', ''), coalesce(p_doc->'data', '{}'::jsonb))
    returning * into d;
  end if;
  return jsonb_build_object('id', d.id, 'site_id', d.site_id, 'type', d.type, 'doc_date', d.doc_date,
                            'title', d.title, 'data', d.data, 'created_at', d.created_at, 'updated_at', d.updated_at);
end $$;

create or replace function app_doc_delete(p_code text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  delete from docs where id = p_id and (a.role = 'hq' or site_id = a.sid);
  return found;
end $$;

-- 누계 계산 (기준일 '이전'까지 합계)
create or replace function app_totals(p_code text, p_site uuid, p_before date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; v_site uuid;
begin
  select * into a from _auth(p_code);
  if a.role is null then raise exception '접속 코드가 올바르지 않습니다'; end if;
  v_site := case when a.role = 'site' then a.sid else p_site end;
  return jsonb_build_object(
    'workers', coalesce((select jsonb_object_agg(k, v) from (
        select trim(w->>'trade') k, sum(_num(w->>'count')) v
          from docs d, jsonb_array_elements(coalesce(d.data->'workers', '[]'::jsonb)) w
         where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
           and coalesce(trim(w->>'trade'), '') <> '' group by 1) t), '{}'::jsonb),
    'equip', coalesce((select jsonb_object_agg(k, v) from (
        select trim(e->>'name') || '|' || trim(coalesce(e->>'spec', '')) k, sum(_num(e->>'today')) v
          from docs d, jsonb_array_elements(coalesce(d.data->'equip', '[]'::jsonb)) e
         where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
           and coalesce(trim(e->>'name'), '') <> '' group by 1) t), '{}'::jsonb),
    'mats', coalesce((select jsonb_object_agg(k, v) from (
        select trim(m->>'name') || '|' || trim(coalesce(m->>'spec', '')) k, sum(_num(m->>'qty')) v
          from docs d, jsonb_array_elements(coalesce(d.data->'mats', '[]'::jsonb)) m
         where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
           and coalesce(trim(m->>'name'), '') <> '' group by 1) t), '{}'::jsonb),
    'safetyHours', coalesce((select sum(_num(d.data->>'todayHours')) from docs d
         where d.site_id = v_site and d.type = 'safety' and d.doc_date < p_before), 0),
    -- 처음 나온 순서 (출력할 때 엑셀처럼 공정 순서 유지)
    'order', jsonb_build_object(
      'workers', coalesce((select jsonb_agg(k order by o) from (
          select trim(w.v->>'trade') k, min(d.doc_date::text || lpad(w.i::text, 4, '0')) o
            from docs d, jsonb_array_elements(coalesce(d.data->'workers', '[]'::jsonb)) with ordinality w(v, i)
           where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
             and coalesce(trim(w.v->>'trade'), '') <> '' group by 1) t), '[]'::jsonb),
      'equip', coalesce((select jsonb_agg(k order by o) from (
          select trim(e.v->>'name') || '|' || trim(coalesce(e.v->>'spec', '')) k, min(d.doc_date::text || lpad(e.i::text, 4, '0')) o
            from docs d, jsonb_array_elements(coalesce(d.data->'equip', '[]'::jsonb)) with ordinality e(v, i)
           where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
             and coalesce(trim(e.v->>'name'), '') <> '' group by 1) t), '[]'::jsonb),
      'mats', coalesce((select jsonb_agg(k order by o) from (
          select trim(m.v->>'name') || '|' || trim(coalesce(m.v->>'spec', '')) k, min(d.doc_date::text || lpad(m.i::text, 4, '0')) o
            from docs d, jsonb_array_elements(coalesce(d.data->'mats', '[]'::jsonb)) with ordinality m(v, i)
           where d.site_id = v_site and d.type = 'daily' and d.doc_date < p_before
             and coalesce(trim(m.v->>'name'), '') <> '' group by 1) t), '[]'::jsonb))
  );
end $$;

-- 함수 실행 권한: 앱 함수만 공개, 내부 도우미는 비공개
revoke execute on function _auth(text) from public, anon, authenticated;
grant execute on function app_login(text), app_sites(text), app_site_save(text, jsonb),
  app_hq_code(text, text), app_docs(text, uuid, text, date, date, boolean, int), app_doc(text, uuid),
  app_doc_save(text, jsonb), app_doc_delete(text, uuid), app_totals(text, uuid, date) to anon, authenticated;

-- ---------- 사진 저장소 ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "photos_upload_anon" on storage.objects;
create policy "photos_upload_anon" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'photos');

-- 완료! 앱의 js/config.js 에 Project URL 과 anon(또는 publishable) 키를 넣으면 연결됩니다.
