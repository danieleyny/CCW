-- Shared, atomic rate limits for serverless instances. Keys are HMAC digests;
-- this table never contains email addresses, IP addresses, or capability links.
create table if not exists public.security_rate_limits (
  key_hash text primary key,
  hits integer not null check (hits > 0),
  expires_at timestamptz not null
);
create index if not exists security_rate_limits_expiry_idx on public.security_rate_limits (expires_at);
alter table public.security_rate_limits enable row level security;
revoke all on public.security_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.security_rate_limits to service_role;

create or replace function public.consume_security_rate_limit(p_key_hash text, p_limit integer, p_window_ms integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_hits integer; v_now timestamptz := clock_timestamp();
begin
  if p_key_hash !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_limit > 500
     or p_window_ms < 1000 or p_window_ms > 86400000 then
    raise exception 'Invalid rate limit parameters';
  end if;
  insert into public.security_rate_limits as bucket (key_hash, hits, expires_at)
  values (p_key_hash, 1, v_now + p_window_ms * interval '1 millisecond')
  on conflict (key_hash) do update set
    hits = case when bucket.expires_at <= v_now then 1 else bucket.hits + 1 end,
    expires_at = case when bucket.expires_at <= v_now then v_now + p_window_ms * interval '1 millisecond' else bucket.expires_at end
  returning hits into v_hits;
  -- Bounded opportunistic cleanup: expired entries are non-customer data.
  if random() < 0.005 then
    delete from public.security_rate_limits where key_hash in (
      select key_hash from public.security_rate_limits where expires_at < v_now order by expires_at limit 50
    );
  end if;
  return v_hits <= p_limit;
end;
$$;
revoke all on function public.consume_security_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_security_rate_limit(text, integer, integer) to service_role;
