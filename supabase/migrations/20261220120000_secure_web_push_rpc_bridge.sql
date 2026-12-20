create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists public.web_push_subscriptions (
 id uuid primary key default gen_random_uuid(), endpoint_hash text not null unique,
 subscription jsonb not null, unsubscribe_hash text not null,
 language text not null check(language in ('ar','nl','tr','en')),
 consent_at timestamptz not null default now()
);
create table if not exists public.web_push_dispatches (
 id uuid primary key default gen_random_uuid(), fingerprint text not null unique,
 title text not null check(char_length(title) between 1 and 120), path text not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 status text not null check(status in ('sending','complete','partial')),
 delivered integer not null default 0, failed integer not null default 0
);
create table if not exists public.web_push_rate_windows (
 key text primary key, window_start timestamptz not null default now(), hits integer not null default 1
);
alter table public.web_push_subscriptions enable row level security;
alter table public.web_push_dispatches enable row level security;
alter table public.web_push_rate_windows enable row level security;
revoke all on public.web_push_subscriptions, public.web_push_dispatches, public.web_push_rate_windows from public, anon, authenticated;
grant all on public.web_push_subscriptions, public.web_push_dispatches, public.web_push_rate_windows to service_role;
do $block$ begin if to_regprocedure('public.web_push_allow_request(text,integer)') is not null then execute 'revoke execute on function public.web_push_allow_request(text,integer) from public,anon,authenticated'; end if; end $block$;
create table if not exists private.web_push_settings (
 singleton boolean primary key default true check(singleton),
 token_hash text,
 admin_id uuid not null
);
alter table private.web_push_settings enable row level security;
revoke all on private.web_push_settings from public, anon, authenticated;
insert into private.web_push_settings(singleton,admin_id) values(true,'04a0788a-6043-4383-875e-8edd68c9adf3')
on conflict(singleton) do update set admin_id=excluded.admin_id;
create or replace function private.aq_web_push_authorized(p_token text) returns boolean
language sql stable security definer set search_path='private','extensions','pg_temp'
as $$ select exists(select 1 from private.web_push_settings s where s.singleton and s.token_hash is not null and s.token_hash=encode(extensions.digest(convert_to(coalesce(p_token,''),'UTF8'),'sha256'),'hex')) $$;
revoke all on function private.aq_web_push_authorized(text) from public, anon, authenticated;
create or replace function public.web_push_ready(p_token text) returns boolean
language sql stable security definer set search_path='private','pg_temp'
as $$ select private.aq_web_push_authorized(p_token) $$;
create or replace function public.web_push_allow_request(p_token text,p_key text,p_limit integer) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ declare n integer; begin
 if not private.aq_web_push_authorized(p_token) or p_key !~ '^[a-f0-9]{64}$' or p_limit<1 or p_limit>60 then return false; end if;
 insert into public.web_push_rate_windows(key) values(p_key) on conflict(key) do update set
 hits=case when web_push_rate_windows.window_start<now()-interval '1 minute' then 1 else web_push_rate_windows.hits+1 end,
 window_start=case when web_push_rate_windows.window_start<now()-interval '1 minute' then now() else web_push_rate_windows.window_start end
 returning hits into n; return n<=p_limit;
end $$;
create or replace function public.web_push_subscribe(p_token text,p_endpoint_hash text,p_unsubscribe_hash text,p_subscription jsonb,p_language text) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ declare endpoint text; begin
 if not private.aq_web_push_authorized(p_token) or p_endpoint_hash !~ '^[a-f0-9]{64}$' or p_unsubscribe_hash !~ '^[a-f0-9]{64}$' or p_language not in ('ar','nl','tr','en') or jsonb_typeof(p_subscription)<>'object' then return false; end if;
 endpoint:=p_subscription->>'endpoint';
 if endpoint is null or length(endpoint)>2048 or endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/' or coalesce(p_subscription#>>'{keys,p256dh}','') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_subscription#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{20,30}$' then return false; end if;
 insert into public.web_push_subscriptions(endpoint_hash,subscription,unsubscribe_hash,language,consent_at)
 values(p_endpoint_hash,p_subscription,p_unsubscribe_hash,p_language,now())
 on conflict(endpoint_hash) do update set subscription=excluded.subscription,unsubscribe_hash=excluded.unsubscribe_hash,language=excluded.language,consent_at=excluded.consent_at;
 return true;
end $$;
create or replace function public.web_push_unsubscribe(p_token text,p_endpoint_hash text,p_unsubscribe_hash text) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ begin
 if not private.aq_web_push_authorized(p_token) or p_endpoint_hash !~ '^[a-f0-9]{64}$' or p_unsubscribe_hash !~ '^[a-f0-9]{64}$' then return false; end if;
 delete from public.web_push_subscriptions where endpoint_hash=p_endpoint_hash and unsubscribe_hash=p_unsubscribe_hash;
 return true;
end $$;
create or replace function public.web_push_get_target(p_token text,p_endpoint_hash text,p_unsubscribe_hash text) returns table(id uuid,subscription jsonb)
language sql stable security definer set search_path='public','private','pg_temp'
as $$ select s.id,s.subscription from public.web_push_subscriptions s where private.aq_web_push_authorized(p_token) and s.endpoint_hash=p_endpoint_hash and s.unsubscribe_hash=p_unsubscribe_hash $$;
create or replace function public.web_push_list_subscriptions(p_token text,p_offset integer,p_limit integer) returns table(id uuid,subscription jsonb)
language sql stable security definer set search_path='public','private','pg_temp'
as $$ select s.id,s.subscription from public.web_push_subscriptions s where private.aq_web_push_authorized(p_token) and p_offset>=0 and p_limit between 1 and 100 order by s.id offset p_offset limit p_limit $$;
create or replace function public.web_push_delete_expired(p_token text,p_id uuid) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ begin if not private.aq_web_push_authorized(p_token) then return false; end if; delete from public.web_push_subscriptions where id=p_id; return found; end $$;
create or replace function public.web_push_is_published(p_token text,p_article_id bigint) returns boolean
language plpgsql stable security definer set search_path='public','private','pg_temp'
as $$ declare ok boolean:=false; begin
 if not private.aq_web_push_authorized(p_token) or to_regclass('public.articles') is null then return false; end if;
 execute 'select exists(select 1 from public.articles where id=$1 and status=''published'')' into ok using p_article_id;
 return coalesce(ok,false);
end $$;
create or replace function public.web_push_start_dispatch(p_token text,p_fingerprint text,p_title text,p_path text,p_admin_id uuid) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ declare n integer; begin
 if not private.aq_web_push_authorized(p_token) or p_admin_id is distinct from (select admin_id from private.web_push_settings where singleton) or p_fingerprint !~ '^[a-f0-9]{64}$' or length(p_title) not between 1 and 120 then return false; end if;
 insert into public.web_push_dispatches(fingerprint,title,path,created_by,status) values(p_fingerprint,p_title,p_path,p_admin_id,'sending') on conflict(fingerprint) do nothing;
 get diagnostics n=row_count; return n=1;
end $$;
create or replace function public.web_push_finish_dispatch(p_token text,p_fingerprint text,p_status text,p_delivered integer,p_failed integer) returns boolean
language plpgsql security definer set search_path='public','private','pg_temp'
as $$ begin
 if not private.aq_web_push_authorized(p_token) or p_status not in ('complete','partial') then return false; end if;
 update public.web_push_dispatches set status=p_status,delivered=greatest(p_delivered,0),failed=greatest(p_failed,0) where fingerprint=p_fingerprint;
 return found;
end $$;
revoke all on function public.web_push_ready(text),public.web_push_allow_request(text,text,integer),public.web_push_subscribe(text,text,text,jsonb,text),public.web_push_unsubscribe(text,text,text),public.web_push_get_target(text,text,text),public.web_push_list_subscriptions(text,integer,integer),public.web_push_delete_expired(text,uuid),public.web_push_is_published(text,bigint),public.web_push_start_dispatch(text,text,text,text,uuid),public.web_push_finish_dispatch(text,text,text,integer,integer) from public;
grant execute on function public.web_push_ready(text),public.web_push_allow_request(text,text,integer),public.web_push_subscribe(text,text,text,jsonb,text),public.web_push_unsubscribe(text,text,text),public.web_push_get_target(text,text,text),public.web_push_list_subscriptions(text,integer,integer),public.web_push_delete_expired(text,uuid),public.web_push_is_published(text,bigint),public.web_push_start_dispatch(text,text,text,text,uuid),public.web_push_finish_dispatch(text,text,text,integer,integer) to anon,authenticated;
