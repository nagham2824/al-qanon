-- AQ privacy review: additive and restrictive permissions; no existing rows deleted.
-- Apply only after approval and backup, then deploy matching frontend. Run tests on preview first.
begin;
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
commit;
