-- RELEASE PREPARATION ONLY: run after approval/backup in target project.
-- This setup creates a restricted function and scheduler extension, but schedules NOTHING and deletes NO rows.
begin;
create extension if not exists pg_cron;
create schema if not exists private;
-- Do not change access to unrelated objects in the existing private schema.
do $ begin
 if has_schema_privilege('anon','private','USAGE') or has_schema_privilege('authenticated','private','USAGE') then
  raise exception 'private schema is not restricted; stop for permission review';
 end if;
end $;
create table if not exists private.aq_reader_retention_runs (
 id bigint generated always as identity primary key,
 ran_at timestamptz not null default statement_timestamp(),
 deleted_count bigint not null check(deleted_count>=0),
 scoped boolean not null
);
alter table private.aq_reader_retention_runs enable row level security;
revoke all on private.aq_reader_retention_runs from public,anon,authenticated,service_role;
create or replace function private.aq_expire_reader_history(p_only_user uuid default null)
returns bigint language plpgsql security invoker set search_path='' as $$
declare n bigint;
begin
 -- Operational precondition: preserve any necessary legal evidence separately in a restricted
 -- case record before expiring optional history; never keep full history as a blanket exception.
 delete from public.reader_reading_history
 where last_read_at < statement_timestamp()-interval '30 days'
 and (p_only_user is null or user_id=p_only_user);
 get diagnostics n = row_count;
 insert into private.aq_reader_retention_runs(deleted_count,scoped) values(n,p_only_user is not null);
 delete from private.aq_reader_retention_runs where ran_at<statement_timestamp()-interval '30 days';
 return n;
end $$;
revoke all on function private.aq_expire_reader_history(uuid) from public,anon,authenticated,service_role;
commit;
