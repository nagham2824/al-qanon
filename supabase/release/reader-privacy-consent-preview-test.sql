-- PREVIEW ONLY. Synthetic test, always rolled back. Never run on production.
-- AQ privacy review: additive and restrictive permissions; no existing rows deleted.
-- Apply only after approval and backup, then deploy matching frontend. Run tests on preview first.
begin;
alter table public.article_reviews add column if not exists review_revision integer not null default 0;
create table if not exists public.reader_history_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  changed_at timestamptz not null default now()
);
alter table public.reader_history_settings enable row level security;
revoke all on public.reader_history_settings from public, anon, authenticated;
grant select(user_id,enabled,changed_at), insert(user_id,enabled), update(enabled,user_id) on public.reader_history_settings to authenticated;
create policy aq_history_settings_read on public.reader_history_settings for select to authenticated using ((select auth.uid())=user_id);
create policy aq_history_settings_insert on public.reader_history_settings for insert to authenticated with check ((select auth.uid())=user_id);
create policy aq_history_settings_update on public.reader_history_settings for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create or replace function public.aq_history_changed_at() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then new.changed_at:=statement_timestamp();
  elsif new.enabled is distinct from old.enabled then new.changed_at:=statement_timestamp();
  else new.changed_at:=old.changed_at; end if;
  return new;
end $$;
revoke all on function public.aq_history_changed_at() from public,anon,authenticated;
create trigger aq_history_changed_at before insert or update on public.reader_history_settings for each row execute function public.aq_history_changed_at();
-- Existing accounts have no preference and therefore no consent by default.
-- RESTRICTIVE means existing permissive policies cannot bypass the opt-in.
create policy aq_history_consent_insert on public.reader_reading_history as restrictive for insert to authenticated
with check (user_id=(select auth.uid()) and exists(select 1 from public.reader_history_settings s where s.user_id=(select auth.uid()) and s.enabled));
create policy aq_history_consent_update on public.reader_reading_history as restrictive for update to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.reader_history_settings s where s.user_id=(select auth.uid()) and s.enabled))
with check (user_id=(select auth.uid()) and exists(select 1 from public.reader_history_settings s where s.user_id=(select auth.uid()) and s.enabled));
grant delete on public.reader_reading_history to authenticated;
-- Existing ownership policy restricts DELETE to account owner; independent of consent.
create policy aq_history_delete_owner on public.reader_reading_history as restrictive for delete to authenticated using (user_id=(select auth.uid()));
create or replace function public.aq_history_withdrawal() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if old.enabled and not new.enabled then
    delete from public.reader_reading_history where user_id=new.user_id;
  end if;
  return new;
end $$;
revoke all on function public.aq_history_withdrawal() from public,anon,authenticated;
create trigger aq_history_withdrawal after update of enabled on public.reader_history_settings for each row execute function public.aq_history_withdrawal();
-- Public review views and existing own-review RPCs don't require display name.
revoke select(display_name_at_post) on public.article_reviews from anon, authenticated;
-- Defense for a preview/older schema with whole-table SELECT grants; restore the actual public fields only.
revoke select on public.article_reviews from public, anon, authenticated;
grant select(id,article_id,body,rating,status,created_at,moderated_at) on public.article_reviews to anon,authenticated;
grant select(review_revision) on public.article_reviews to authenticated;
insert into auth.users(id,email,aud,role,created_at,updated_at) values
('fefefefe-0000-4000-8000-000000000001','aq-privacy-1@example.invalid','authenticated','authenticated',now(),now()),
('fefefefe-0000-4000-8000-000000000002','aq-privacy-2@example.invalid','authenticated','authenticated',now(),now());
insert into public.articles(id,title,content,status,language) overriding system value values(-90028373,'Synthetic privacy test','Synthetic only','published','en');
set local role authenticated;
select set_config('request.jwt.claim.sub','fefefefe-0000-4000-8000-000000000001',true);
do $$ begin
  begin
    insert into public.reader_reading_history(user_id,article_id) values(auth.uid(),-90028373);
    raise exception 'FAIL: write without consent accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.reader_history_settings(user_id,enabled) values(auth.uid(),true);
insert into public.reader_reading_history(user_id,article_id) values(auth.uid(),-90028373);
do $$ begin
 if (select count(*) from public.reader_reading_history where user_id=auth.uid() and article_id=-90028373)<>1 then raise exception 'FAIL: opt-in'; end if;
 begin
   insert into public.reader_history_settings(user_id,enabled) values('fefefefe-0000-4000-8000-000000000002',true);
   raise exception 'FAIL: cross-user settings';
 exception when insufficient_privilege then null; end;
end $$;
update public.reader_history_settings set enabled=false where user_id=auth.uid();
do $$ begin
 begin
   insert into public.reader_reading_history(user_id,article_id) values(auth.uid(),-90028373)
   on conflict(user_id,article_id) do update set last_read_at=now();
   raise exception 'FAIL: write after withdrawal';
 exception when insufficient_privilege then null; end;
end $$;
do $$ begin if exists(select 1 from public.reader_reading_history where user_id=auth.uid() and article_id=-90028373) then raise exception 'FAIL: withdrawal did not erase'; end if; end $$;
update public.reader_history_settings set enabled=true where user_id=auth.uid();
insert into public.reader_reading_history(user_id,article_id) values(auth.uid(),-90028373);
select set_config('request.jwt.claim.sub','fefefefe-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.reader_reading_history where article_id=-90028373) then raise exception 'FAIL: cross-user history'; end if;
 delete from public.reader_reading_history where article_id=-90028373;
end $$;
select set_config('request.jwt.claim.sub','fefefefe-0000-4000-8000-000000000001',true);
do $$ begin
 if not exists(select 1 from public.reader_reading_history where article_id=-90028373) then raise exception 'FAIL: cross-user delete'; end if;
 delete from public.reader_reading_history where article_id=-90028373;
 if exists(select 1 from public.reader_reading_history where article_id=-90028373) then raise exception 'FAIL: own delete'; end if;
 if has_column_privilege('authenticated','public.article_reviews','display_name_at_post','SELECT') or has_column_privilege('anon','public.article_reviews','display_name_at_post','SELECT') then raise exception 'FAIL: review display name exposed'; end if;
 if not has_column_privilege('anon','public.article_reviews','rating','SELECT') then raise exception 'FAIL: rating access'; end if;
end $$;
reset role;
rollback;
select 'PASS: default off, consent, withdrawal with erase, separation, own deletion, review column permissions; transaction rolled back' as result;