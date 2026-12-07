-- Temporary Data API guard for Supabase-owned PostGIS objects in public.
-- The table is owned and granted by supabase_admin, so REVOKE by postgres is
-- ineffective. Moving PostGIS requires Supabase Support because customer
-- tables already have geography columns. Do not replace an existing hook.
do $$
begin
  if exists (
    select 1 from pg_db_role_setting s,
      lateral unnest(s.setconfig) as setting
    where s.setrole = 'authenticator'::regrole
      and setting like 'pgrst.db_pre_request=%'
      and setting <> 'pgrst.db_pre_request='
  ) then
    raise exception 'A Data API pre-request hook already exists; do not overwrite it';
  end if;
end;
$$;

create function public.security_postgis_request_guard()
returns void
language plpgsql
set search_path = ''
as $$
declare request_path text := pg_catalog.lower(pg_catalog.btrim(
  coalesce(pg_catalog.current_setting('request.path', true), ''), '/'
));
begin
  if request_path in ('spatial_ref_sys', 'rpc/st_estimatedextent') then
    raise exception using errcode = '42501', message = 'This internal extension endpoint is not available.';
  end if;
end;
$$;

revoke all on function public.security_postgis_request_guard() from public;
grant execute on function public.security_postgis_request_guard() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.security_postgis_request_guard';
notify pgrst, 'reload config';
