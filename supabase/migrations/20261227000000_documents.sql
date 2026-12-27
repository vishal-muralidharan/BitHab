-- BitHab keeps the documents it had in Firestore, unchanged, as JSON. One row is one document.
--
--   users/{uid}                    -> user_documents
--   users/{uid}/{collection}/{id}  -> user_subdocuments
--   system_config/{id}             -> system_config
--
-- Who may do what is decided here, not in the app: row level security, and the triggers below.
-- docs/data-inventory.md lists every field. The tests are in tests/db.

create schema if not exists private;

create table public.user_documents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  -- Goes up with every change by the app. An imported row that nobody has changed has version 1
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table public.user_subdocuments (
  user_id uuid not null references auth.users (id) on delete cascade,
  collection text not null,
  id text not null check (id <> ''),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

create table public.system_config (
  id text primary key,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- Access ---------------------------------------------------------------------------------------------------------

alter table public.user_documents enable row level security;
alter table public.user_subdocuments enable row level security;
alter table public.system_config enable row level security;

revoke all on public.user_documents, public.user_subdocuments, public.system_config from public, anon, authenticated;
grant select, insert, update on public.user_documents to authenticated;
grant select, insert, update, delete on public.user_subdocuments to authenticated;
grant select on public.system_config to anon, authenticated;
grant insert, update on public.system_config to authenticated;
grant all on public.user_documents, public.user_subdocuments, public.system_config to service_role;

-- The owner reads, creates and changes the user document. Only the delete-account function deletes it.
create policy "Owner reads" on public.user_documents for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owner creates" on public.user_documents for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Owner changes" on public.user_documents for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The owner reads every sub-document, and writes only in the collections the app uses.
-- The first three hold copies from older versions.
create policy "Owner reads" on public.user_subdocuments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owner creates" on public.user_subdocuments for insert to authenticated
  with check (user_id = (select auth.uid()) and collection in ('notes', 'generalNotes', 'logs', 'focusSessions'));
create policy "Owner changes" on public.user_subdocuments for update to authenticated
  using (user_id = (select auth.uid()) and collection in ('notes', 'generalNotes', 'logs', 'focusSessions'))
  with check (user_id = (select auth.uid()) and collection in ('notes', 'generalNotes', 'logs', 'focusSessions'));
create policy "Owner deletes" on public.user_subdocuments for delete to authenticated
  using (user_id = (select auth.uid()) and collection in ('notes', 'generalNotes', 'logs', 'focusSessions'));

-- Feature flags: everyone reads them, also before sign in. Only an admin changes them. `admin` is in app_metadata,
-- which a user cannot change; user_metadata must never be used for this.
create policy "Everyone reads the flags" on public.system_config for select to anon, authenticated
  using (id = 'feature_flags');
create policy "Admin creates the flags" on public.system_config for insert to authenticated
  with check (id = 'feature_flags' and (select auth.jwt()) #> '{app_metadata,admin}' = 'true'::jsonb);
create policy "Admin changes the flags" on public.system_config for update to authenticated
  using (id = 'feature_flags' and (select auth.jwt()) #> '{app_metadata,admin}' = 'true'::jsonb)
  with check (id = 'feature_flags' and (select auth.jwt()) #> '{app_metadata,admin}' = 'true'::jsonb);

-- Checks on what is written --------------------------------------------------------------------------------------

-- The import (service_role) sets its own version and may store older documents with fields of another shape
create function private.stamp_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.version := case when tg_op = 'INSERT' then 1 else old.version + 1 end;
    if octet_length(new.data::text) > 4000000 then
      raise exception 'The document is too large' using errcode = '54000';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger stamp before insert or update on public.user_documents
  for each row execute function private.stamp_document();
create trigger stamp before insert or update on public.user_subdocuments
  for each row execute function private.stamp_document();
create trigger stamp before insert or update on public.system_config
  for each row execute function private.stamp_document();

-- The type of each known field of the user document. A field that stays the same is not checked, so an older document
-- with a field of another shape can still be saved. A field that is not listed is let through.
create function private.check_user_document() returns trigger
language plpgsql set search_path = '' as $$
declare
  rule record;
  value jsonb;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  for rule in
    select * from (values
      ('activities', 'array'), ('goals', 'array'), ('reminders', 'array'), ('lists', 'array'), ('notes', 'array'),
      ('focusLogs', 'array'),
      ('schedules', 'object'), ('logs', 'object'), ('scheduleSkipped', 'object'), ('schedulePatterns', 'object'),
      ('focusData', 'object'), ('themePreferences', 'object'),
      ('notesMigratedAt', 'number'), ('logsMigratedAt', 'number'), ('lastUpdated', 'number'),
      ('lastUpdatedBy', 'string'), ('terms_version', 'string'), ('agreed_to_terms_at', 'string'),
      ('agreed_to_terms', 'boolean')
    ) as rules (field, kind)
  loop
    value := new.data -> rule.field;
    if value is null then continue; end if;
    if tg_op = 'UPDATE' and value is not distinct from old.data -> rule.field then continue; end if;
    if jsonb_typeof(value) <> rule.kind
      or (rule.field = 'agreed_to_terms_at' and value #>> '{}' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}') then
      raise exception 'The field % has the wrong type', rule.field using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

create trigger types before insert or update on public.user_documents
  for each row execute function private.check_user_document();

-- Flags are only true or false. The names are not listed, so a new flag needs no change here.
create function private.check_system_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id = 'feature_flags' and (
    (select count(*) from jsonb_object_keys(new.data)) > 100
    or exists (select 1 from jsonb_each(new.data) as flag where jsonb_typeof(flag.value) <> 'boolean')
  ) then
    raise exception 'A feature flag is true or false' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger types before insert or update on public.system_config
  for each row execute function private.check_system_config();

-- Writing --------------------------------------------------------------------------------------------------------

-- Adds `changes` to `stored` the way a Firestore merge does: maps are merged key by key, and everything else, also a
-- list and an empty map, replaces what was there.
create function private.merge_document(stored jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  merged jsonb := stored;
  entry record;
begin
  for entry in select key, value from jsonb_each(changes) loop
    if jsonb_typeof(entry.value) = 'object' and entry.value <> '{}'::jsonb
      and jsonb_typeof(stored -> entry.key) = 'object' then
      merged := merged || jsonb_build_object(entry.key, private.merge_document(stored -> entry.key, entry.value));
    else
      merged := merged || jsonb_build_object(entry.key, entry.value);
    end if;
  end loop;
  return merged;
end $$;

-- All writes of the app. They happen together or not at all.
--
--   p_reads:  [{ path, version }]  what the caller decided on; version 0 means that the document did not exist.
--             When one has changed since, nothing is written and the error is PT409, so that the caller tries again.
--             (Not 40001: PostgREST would repeat the same call by itself.)
--   p_writes: [{ op: 'delete', path }] or [{ op: 'set', path, data, mode, fields, times }]
--             mode   'replace' the whole document, 'merge' into it, or replace only the given 'fields'
--             times  the names of the fields that get the time of the server
--
-- Returns the new version of each written document, 0 for a deleted one.
-- It runs with the rights of the caller, so the policies above decide what is allowed.
create function public.commit_writes(p_reads jsonb, p_writes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me text := (select auth.uid())::text;
  step jsonb;
  path jsonb;
  home text;
  stored jsonb;
  found_version bigint;
  next_data jsonb;
  field text;
  versions jsonb := '[]'::jsonb;
begin
  if jsonb_array_length(p_writes) > 500 then
    raise exception 'Too many writes at once' using errcode = '54000';
  end if;

  -- A late write of an account that has signed out must not reach the next one
  for path in select item -> 'path' from jsonb_array_elements(p_reads || p_writes) as item loop
    if not (
      (path ->> 0 = 'users' and jsonb_array_length(path) in (2, 4) and me is not null and path ->> 1 = me)
      or (path ->> 0 = 'system_config' and jsonb_array_length(path) = 2)
    ) then
      raise exception 'No access to this document' using errcode = '42501';
    end if;
  end loop;

  -- One write at a time per account, so that nothing changes between the reads and the writes below
  for home in
    select distinct (item #>> '{path,0}') || '/' || (item #>> '{path,1}')
    from jsonb_array_elements(p_reads || p_writes) as item order by 1
  loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(home, 0));
  end loop;

  for step in select value from jsonb_array_elements(p_reads) loop
    path := step -> 'path';
    found_version := coalesce(private.document_version(path), 0);
    if found_version is distinct from (step ->> 'version')::bigint then
      raise exception 'The document has changed' using errcode = 'PT409';
    end if;
  end loop;

  for step in select value from jsonb_array_elements(p_writes) loop
    path := step -> 'path';

    if step ->> 'op' = 'delete' then
      if jsonb_array_length(path) <> 4 or path ->> 2 not in ('notes', 'generalNotes', 'logs', 'focusSessions') then
        raise exception 'This document cannot be deleted' using errcode = '42501';
      end if;
      delete from public.user_subdocuments
        where user_id = me::uuid and collection = path ->> 2 and id = path ->> 3;
      versions := versions || '0'::jsonb;
      continue;
    end if;

    stored := '{}'::jsonb;
    if path ->> 0 = 'system_config' then
      select data into stored from public.system_config where id = path ->> 1;
    elsif jsonb_array_length(path) = 2 then
      select data into stored from public.user_documents where user_id = me::uuid;
    else
      select data into stored from public.user_subdocuments
        where user_id = me::uuid and collection = path ->> 2 and id = path ->> 3;
    end if;
    stored := coalesce(stored, '{}'::jsonb);

    if step ->> 'mode' = 'replace' then
      next_data := step -> 'data';
    elsif step ->> 'mode' = 'merge' then
      next_data := private.merge_document(stored, step -> 'data');
    elsif step ->> 'mode' = 'fields' then
      next_data := stored;
      for field in select jsonb_array_elements_text(step -> 'fields') loop
        if not step -> 'data' ? field then
          raise exception 'The field % has no value', field using errcode = '22023';
        end if;
        next_data := next_data || jsonb_build_object(field, step -> 'data' -> field);
      end loop;
    else
      raise exception 'Unknown mode' using errcode = '22023';
    end if;
    for field in select jsonb_array_elements_text(coalesce(step -> 'times', '[]'::jsonb)) loop
      next_data := next_data || jsonb_build_object(field, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end loop;

    -- Not "insert ... on conflict": that runs the checks for a new document on an older one too, and refuses it.
    -- An update that the policies do not allow finds no row, and the insert after it then fails
    if path ->> 0 = 'system_config' then
      update public.system_config set data = next_data where id = path ->> 1 returning version into found_version;
      if not found then
        insert into public.system_config (id, data) values (path ->> 1, next_data) returning version into found_version;
      end if;
    elsif jsonb_array_length(path) = 2 then
      update public.user_documents set data = next_data where user_id = me::uuid returning version into found_version;
      if not found then
        insert into public.user_documents (user_id, data) values (me::uuid, next_data) returning version into found_version;
      end if;
    else
      update public.user_subdocuments set data = next_data
        where user_id = me::uuid and collection = path ->> 2 and id = path ->> 3 returning version into found_version;
      if not found then
        insert into public.user_subdocuments (user_id, collection, id, data)
          values (me::uuid, path ->> 2, path ->> 3, next_data) returning version into found_version;
      end if;
    end if;
    versions := versions || to_jsonb(found_version);
  end loop;

  return versions;
end $$;

-- The version of a document the caller may read, or null
create function private.document_version(path jsonb) returns bigint
language plpgsql stable set search_path = '' as $$
begin
  if path ->> 0 = 'system_config' then
    return (select version from public.system_config where id = path ->> 1);
  elsif jsonb_array_length(path) = 2 then
    return (select version from public.user_documents where user_id = (path ->> 1)::uuid);
  end if;
  return (select version from public.user_subdocuments
    where user_id = (path ->> 1)::uuid and collection = path ->> 2 and id = path ->> 3);
end $$;

-- `private` is not one of the schemas the API serves, so these two can only be reached through commit_writes
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.merge_document(jsonb, jsonb), private.document_version(jsonb) to authenticated;
revoke all on function public.commit_writes(jsonb, jsonb) from public, anon;
grant execute on function public.commit_writes(jsonb, jsonb) to authenticated;

-- Live updates ---------------------------------------------------------------------------------------------------

-- The app uses these events only as a sign to read the row again. The publication exists on every Supabase project.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.user_documents, public.system_config;
  end if;
end $$;
