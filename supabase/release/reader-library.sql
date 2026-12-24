-- Apply only after approval. No existing tables, accounts, articles or reviews are changed.
begin;
create table public.reader_bookmarks(
 user_id uuid not null references auth.users(id) on delete cascade,
 article_id bigint not null references public.articles(id) on delete cascade,
 created_at timestamptz not null default now(),primary key(user_id,article_id)
);
create table public.reader_reading_history(
 user_id uuid not null references auth.users(id) on delete cascade,
 article_id bigint not null references public.articles(id) on delete cascade,
 last_read_at timestamptz not null default now(),primary key(user_id,article_id)
);
alter table public.reader_bookmarks enable row level security;
alter table public.reader_reading_history enable row level security;
revoke all on public.reader_bookmarks,public.reader_reading_history from public,anon,authenticated;
grant select,insert,delete on public.reader_bookmarks to authenticated;
grant select,insert,update on public.reader_reading_history to authenticated;
create policy reader_bookmarks_own on public.reader_bookmarks for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and exists(select 1 from public.articles a where a.id=reader_bookmarks.article_id and a.status='published'));
create policy reader_history_own on public.reader_reading_history for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and exists(select 1 from public.articles a where a.id=reader_reading_history.article_id and a.status='published'));
create index reader_bookmarks_recent_idx on public.reader_bookmarks(user_id,created_at desc);
create index reader_history_recent_idx on public.reader_reading_history(user_id,last_read_at desc);
commit;
