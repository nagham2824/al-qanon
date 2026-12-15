begin;

alter table public.volunteers
  add column if not exists bio text not null default '',
  add column if not exists preferred_language text not null default 'ar',
  add column if not exists avatar_path text,
  add column if not exists profile_updated_at timestamptz not null default now();
alter table public.volunteers drop constraint if exists volunteers_preferred_language_check;
alter table public.volunteers add constraint volunteers_preferred_language_check check (preferred_language in ('ar','nl','tr','en'));
alter table public.volunteers add constraint volunteers_bio_length_check check (char_length(bio) <= 1000);

create or replace function public.is_active_volunteer(p_user_id uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.volunteers where auth_user_id=p_user_id and status='active') $$;
revoke all on function public.is_active_volunteer(uuid) from public;
grant execute on function public.is_active_volunteer(uuid) to authenticated;

create table if not exists public.reader_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  preferred_language text not null default 'ar' check (preferred_language in ('ar','nl','tr','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.reader_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id bigint not null references public.articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,article_id)
);
create table if not exists public.reader_reading_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id bigint not null references public.articles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key(user_id,article_id)
);
create table if not exists public.article_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id bigint not null references public.articles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 5 and 500),
  display_name_at_post text not null default 'Reader' check (char_length(display_name_at_post) <= 80),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  unique(user_id,article_id)
);
create index if not exists article_reviews_public_idx on public.article_reviews(article_id,created_at desc) where status='approved';
create index if not exists article_reviews_pending_idx on public.article_reviews(created_at) where status='pending';
create table if not exists public.newsletter_subscriptions (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email) and char_length(email) <= 320),
  consent_at timestamptz not null,
  status text not null default 'active' check (status in ('active','unsubscribed')),
  manage_token_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

create or replace function public.rate_limit_article_reviews()
returns trigger language plpgsql security definer set search_path=public as $$
declare recent_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  select count(*) into recent_count from public.article_reviews
   where user_id=new.user_id and created_at > now() - interval '1 hour';
  if recent_count >= 5 then raise exception 'Review rate limit reached'; end if;
  return new;
end $$;
revoke all on function public.rate_limit_article_reviews() from public;
create index if not exists article_reviews_user_recent_idx on public.article_reviews(user_id,created_at desc);
drop trigger if exists article_reviews_rate_limit on public.article_reviews;
create trigger article_reviews_rate_limit before insert on public.article_reviews
for each row execute function public.rate_limit_article_reviews();

create or replace function public.set_article_review_display_name()
returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  select coalesce(nullif(left(btrim(display_name),80),''),'Reader')
    into new.display_name_at_post
    from public.reader_profiles where user_id=new.user_id;
  if new.display_name_at_post is null then new.display_name_at_post := 'Reader'; end if;
  return new;
end $$;
drop trigger if exists article_review_display_name on public.article_reviews;
create trigger article_review_display_name before insert on public.article_reviews
for each row execute function public.set_article_review_display_name();

alter table public.reader_profiles enable row level security;
alter table public.reader_bookmarks enable row level security;
alter table public.reader_reading_history enable row level security;
alter table public.article_reviews enable row level security;
revoke all on public.reader_profiles, public.reader_bookmarks, public.reader_reading_history, public.article_reviews from anon;
grant select,insert,update on public.reader_profiles to authenticated;
grant select,insert,delete on public.reader_bookmarks to authenticated;
grant select,insert,update,delete on public.reader_reading_history to authenticated;
grant select,insert,update,delete on public.article_reviews to authenticated;
grant select on public.article_reviews to anon;

alter table public.newsletter_subscriptions enable row level security;

drop policy if exists reader_profiles_select_own on public.reader_profiles;
create policy reader_profiles_select_own on public.reader_profiles for select to authenticated using (user_id=auth.uid());
drop policy if exists reader_profiles_insert_own on public.reader_profiles;
create policy reader_profiles_insert_own on public.reader_profiles for insert to authenticated with check (user_id=auth.uid());
drop policy if exists reader_profiles_update_own on public.reader_profiles;
create policy reader_profiles_update_own on public.reader_profiles for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists reader_bookmarks_own on public.reader_bookmarks;
create policy reader_bookmarks_own on public.reader_bookmarks for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists reader_history_own on public.reader_reading_history;
create policy reader_history_own on public.reader_reading_history for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists reviews_read_public_approved on public.article_reviews;
create policy reviews_read_public_approved on public.article_reviews for select to anon,authenticated using (status='approved' or user_id=auth.uid() or auth.uid()='04a0788a-6043-4383-875e-8edd68c9adf3');
drop policy if exists reviews_insert_self_pending on public.article_reviews;
create policy reviews_insert_self_pending on public.article_reviews for insert to authenticated with check (user_id=auth.uid() and status='pending');
drop policy if exists reviews_moderate_admin on public.article_reviews;
create policy reviews_moderate_admin on public.article_reviews for update to authenticated using (auth.uid()='04a0788a-6043-4383-875e-8edd68c9adf3') with check (auth.uid()='04a0788a-6043-4383-875e-8edd68c9adf3');
drop policy if exists reviews_delete_own_pending on public.article_reviews;
create policy reviews_delete_own_pending on public.article_reviews for delete to authenticated using (user_id=auth.uid() and status='pending');

-- Newsletter rows are accessible only to the service role through the edge function.
revoke all on public.newsletter_subscriptions from anon, authenticated;
grant all on public.newsletter_subscriptions to service_role;
revoke all on public.article_reviews from anon;
grant select on public.article_reviews to anon;
grant select,insert,update,delete on public.article_reviews to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('aq-volunteer-avatars','aq-volunteer-avatars',false,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
drop policy if exists volunteer_avatar_select_self on storage.objects;
create policy volunteer_avatar_select_self on storage.objects for select to authenticated using (
  bucket_id='aq-volunteer-avatars' and (storage.foldername(name))[1]=auth.uid()::text
  and public.is_active_volunteer(auth.uid())
);
drop policy if exists volunteer_avatar_insert_self on storage.objects;
create policy volunteer_avatar_insert_self on storage.objects for insert to authenticated with check (
  bucket_id='aq-volunteer-avatars' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.volunteers v where v.auth_user_id=auth.uid() and v.status='active')
);
drop policy if exists volunteer_avatar_update_self on storage.objects;
create policy volunteer_avatar_update_self on storage.objects for update to authenticated using (
  bucket_id='aq-volunteer-avatars' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.volunteers v where v.auth_user_id=auth.uid() and v.status='active')
) with check (bucket_id='aq-volunteer-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists volunteer_avatar_delete_self on storage.objects;
create policy volunteer_avatar_delete_self on storage.objects for delete to authenticated using (
  bucket_id='aq-volunteer-avatars' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.volunteers v where v.auth_user_id=auth.uid() and v.status='active')
);

commit;
