-- Review only. Apply to a separately approved staging project before enabling push.
begin;
create table public.web_push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 endpoint_hash text not null unique,
 subscription jsonb not null,
 unsubscribe_hash text not null,
 language text not null check (language in ('ar','nl','tr','en')),
 consent_at timestamptz not null default now()
);
create table public.web_push_dispatches (
 id uuid primary key default gen_random_uuid(),
 fingerprint text not null unique,
 title text not null check (char_length(title) between 1 and 120),
 path text not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 status text not null check (status in ('sending','complete','partial')),
 delivered integer not null default 0,
 failed integer not null default 0
);
create table public.web_push_rate_windows (
 key text primary key,
 window_start timestamptz not null default now(),
 hits integer not null default 1
);
alter table public.web_push_subscriptions enable row level security;
alter table public.web_push_dispatches enable row level security;
alter table public.web_push_rate_windows enable row level security;
revoke all on public.web_push_subscriptions, public.web_push_dispatches, public.web_push_rate_windows from anon, authenticated;
grant select,insert,update,delete on public.web_push_subscriptions, public.web_push_dispatches, public.web_push_rate_windows to service_role;
-- Atomic fixed-window limiter, callable only by the server.
create function public.web_push_allow_request(p_key text, p_limit integer)
returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
declare n integer;
begin
 insert into public.web_push_rate_windows(key) values(p_key)
 on conflict (key) do update set
  hits=case when web_push_rate_windows.window_start < now()-interval '1 minute' then 1 else web_push_rate_windows.hits+1 end,
  window_start=case when web_push_rate_windows.window_start < now()-interval '1 minute' then now() else web_push_rate_windows.window_start end
 returning hits into n;
 return n<=p_limit;
end $$;
revoke all on function public.web_push_allow_request(text,integer) from public, anon, authenticated;
grant execute on function public.web_push_allow_request(text,integer) to service_role;
commit;
