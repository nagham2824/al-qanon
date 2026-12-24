-- Add only the existing reader-review feature's two missing tables.
create table if not exists public.reader_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text check (display_name is null or char_length(display_name)<=80),
 preferred_language text not null default 'ar' check (preferred_language in ('ar','nl','tr','en')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.article_reviews (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 article_id bigint not null references public.articles(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 5 and 500),
 display_name_at_post text not null default 'Reader' check (char_length(display_name_at_post)<=80),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(), moderated_at timestamptz,
 unique(user_id,article_id)
);
create index if not exists article_reviews_public_idx on public.article_reviews(article_id,created_at desc) where status='approved';
create index if not exists article_reviews_pending_idx on public.article_reviews(created_at) where status='pending';
create index if not exists article_reviews_user_recent_idx on public.article_reviews(user_id,created_at desc);
create or replace function public.rate_limit_article_reviews() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.user_id is distinct from auth.uid() then raise exception 'Invalid review owner'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.user_id::text));
 if (select count(*) from public.article_reviews where user_id=new.user_id and created_at > now()-interval '1 hour')>=5 then raise exception 'Review rate limit reached'; end if;
 return new;
end $$;
create or replace function public.set_article_review_display_name() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.user_id is distinct from auth.uid() then raise exception 'Invalid review owner'; end if;
 select coalesce(nullif(left(btrim(display_name),80),''),'Reader') into new.display_name_at_post from public.reader_profiles where user_id=new.user_id;
 new.display_name_at_post:=coalesce(new.display_name_at_post,'Reader');
 return new;
end $$;
revoke all on function public.rate_limit_article_reviews(),public.set_article_review_display_name() from public,anon,authenticated;
drop trigger if exists article_reviews_rate_limit on public.article_reviews;
create trigger article_reviews_rate_limit before insert on public.article_reviews for each row execute function public.rate_limit_article_reviews();
drop trigger if exists article_review_display_name on public.article_reviews;
create trigger article_review_display_name before insert on public.article_reviews for each row execute function public.set_article_review_display_name();
alter table public.reader_profiles enable row level security;
alter table public.article_reviews enable row level security;
revoke all on public.reader_profiles,public.article_reviews from public,anon,authenticated;
grant select,insert,update on public.reader_profiles to authenticated;
grant select(id,article_id,body,display_name_at_post,status,created_at,moderated_at) on public.article_reviews to anon,authenticated;
grant insert(user_id,article_id,body) on public.article_reviews to authenticated;
grant update(status,moderated_at) on public.article_reviews to authenticated;
grant delete on public.article_reviews to authenticated;
drop policy if exists reader_profiles_select_own on public.reader_profiles;
create policy reader_profiles_select_own on public.reader_profiles for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists reader_profiles_insert_own on public.reader_profiles;
create policy reader_profiles_insert_own on public.reader_profiles for insert to authenticated with check(user_id=(select auth.uid()));
drop policy if exists reader_profiles_update_own on public.reader_profiles;
create policy reader_profiles_update_own on public.reader_profiles for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists reviews_read_public_approved on public.article_reviews;
create policy reviews_read_public_approved on public.article_reviews for select to anon,authenticated using(
 (status='approved' and exists(select 1 from public.articles a where a.id=article_id and a.status='published'))
 or user_id=(select auth.uid()) or (select auth.uid())='04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
drop policy if exists reviews_insert_self_pending on public.article_reviews;
create policy reviews_insert_self_pending on public.article_reviews for insert to authenticated with check(
 user_id=(select auth.uid()) and status='pending' and exists(select 1 from public.articles a where a.id=article_id and a.status='published'));
drop policy if exists reviews_moderate_admin on public.article_reviews;
create policy reviews_moderate_admin on public.article_reviews for update to authenticated using((select auth.uid())='04a0788a-6043-4383-875e-8edd68c9adf3'::uuid) with check((select auth.uid())='04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
drop policy if exists reviews_delete_own_pending on public.article_reviews;
create policy reviews_delete_own_pending on public.article_reviews for delete to authenticated using(user_id=(select auth.uid()) and status='pending');
