-- PREVIEW ONLY. No production execution. All fixture writes roll back.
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
-- Serialize consent validation with withdrawal, and use the database clock.
create or replace function public.aq_history_validate_open() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if new.user_id is distinct from (select auth.uid()) then raise insufficient_privilege; end if;
    perform 1 from public.reader_history_settings
      where user_id=new.user_id and enabled for share;
    if not found then raise insufficient_privilege; end if;
    if tg_op='UPDATE' and new.article_id is distinct from old.article_id then raise insufficient_privilege; end if;
    new.last_read_at:=statement_timestamp();
  end if;
  return new;
end $$;
revoke all on function public.aq_history_validate_open() from public,anon,authenticated;
create trigger aq_history_validate_open before insert or update on public.reader_reading_history for each row execute function public.aq_history_validate_open();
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
-- Retention and deletion fixtures. The two IDs are synthetic and all writes roll back.
insert into public.articles(id,title,content,status,language) overriding system value values(-90028374,'Synthetic fresh article','Synthetic only','published','en');
insert into public.reader_profiles(user_id,display_name,preferred_language) values
('fefefefe-0000-4000-8000-000000000001','Synthetic A','en'),('fefefefe-0000-4000-8000-000000000002','Synthetic B','en') on conflict(user_id) do update set display_name=excluded.display_name;
insert into public.reader_bookmarks(user_id,article_id) values
('fefefefe-0000-4000-8000-000000000001',-90028373),('fefefefe-0000-4000-8000-000000000002',-90028373);
insert into public.article_reviews(user_id,article_id,body,rating,status) values
('fefefefe-0000-4000-8000-000000000001',-90028373,'Synthetic test only',4,'pending'),
('fefefefe-0000-4000-8000-000000000002',-90028373,'Synthetic test only',3,'pending');
insert into public.reader_history_settings(user_id,enabled) values('fefefefe-0000-4000-8000-000000000002',true);
insert into public.reader_reading_history(user_id,article_id,last_read_at) values
('fefefefe-0000-4000-8000-000000000001',-90028373,now()-interval '31 days'),
('fefefefe-0000-4000-8000-000000000001',-90028374,now()-interval '1 day'),
('fefefefe-0000-4000-8000-000000000002',-90028373,now()-interval '1 day');
-- Test expiry on synthetic rows only; no new policy treats an age threshold as permission to erase other categories.
delete from public.reader_reading_history where last_read_at < now()-interval '30 days'
and user_id in ('fefefefe-0000-4000-8000-000000000001','fefefefe-0000-4000-8000-000000000002');
do $$ begin
 if (select count(*) from public.reader_reading_history where user_id='fefefefe-0000-4000-8000-000000000001')<>1 then raise exception 'FAIL history expiry'; end if;
 if not exists(select 1 from public.reader_bookmarks where user_id='fefefefe-0000-4000-8000-000000000001') then raise exception 'FAIL bookmark expiry'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','fefefefe-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.reader_profiles where display_name='Synthetic A') then raise exception 'FAIL cross-reader profile'; end if;
 if (select count(*) from public.reader_bookmarks where article_id=-90028373)<>1 then raise exception 'FAIL cross-reader bookmarks'; end if;
 if (select count(*) from public.article_reviews where article_id=-90028373)<>1 then raise exception 'FAIL cross-reader pending reviews'; end if;
end $$;
reset role;
-- Simulate authorized privileged account deletion, not an actual Auth Admin API request.
delete from auth.users where id='fefefefe-0000-4000-8000-000000000001';
do $$ declare t text; found_rows bigint; begin
 foreach t in array array['reader_profiles','reader_bookmarks','reader_history_settings','reader_reading_history','article_reviews'] loop
  execute format('select count(*) from public.%I where user_id=$1',t) into found_rows using 'fefefefe-0000-4000-8000-000000000001'::uuid;
  if found_rows<>0 then raise exception 'FAIL deletion cascade: %',t; end if;
  execute format('select count(*) from public.%I where user_id=$1',t) into found_rows using 'fefefefe-0000-4000-8000-000000000002'::uuid;
  if found_rows<>1 then raise exception 'FAIL unrelated account changed: %',t; end if;
 end loop;
 if not exists(select 1 from public.articles where id=-90028373) then raise exception 'FAIL article removed'; end if;
end $$;
rollback;
select 'PASS: default off; consent; withdrawal; own-only access; cross-account profile/bookmarks/reviews; 30-day history expiry; Auth-row deletion cascades to 5 reader tables; other reader and article preserved; rollback' as result;