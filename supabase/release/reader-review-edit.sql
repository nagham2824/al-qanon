-- Approval required before production. Existing reviews retain their data.
begin;
alter table public.article_reviews add column if not exists review_revision integer not null default 0;
grant select (review_revision) on public.article_reviews to authenticated;
-- Private privileged implementations; no unrestricted table grants or new RLS policy.
create schema if not exists aq_reader_private;
revoke all on schema aq_reader_private from public, anon, authenticated;
grant usage on schema aq_reader_private to authenticated;

create or replace function aq_reader_private.my_reviews()
returns table(id bigint, article_id bigint, body text, rating smallint, status text, created_at timestamptz, review_revision integer)
language sql stable security definer set search_path = ''
as $$
 select r.id,r.article_id,r.body,r.rating,r.status,r.created_at,r.review_revision
 from public.article_reviews r
 where auth.uid() is not null and r.user_id=auth.uid()
 order by r.created_at desc,r.id desc
$$;
revoke all on function aq_reader_private.my_reviews() from public, anon, authenticated;
grant execute on function aq_reader_private.my_reviews() to authenticated;

create or replace function aq_reader_private.edit_my_review(p_id bigint,p_body text,p_rating integer,p_revision integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or p_rating is null or p_rating not between 1 and 5
    or p_body is null or char_length(btrim(p_body))>500 or p_revision is null then
   return false;
 end if;
 update public.article_reviews r
 set body=btrim(p_body), rating=p_rating, status='pending', moderated_at=null,
     review_revision=r.review_revision+1
 where r.id=p_id and r.user_id=auth.uid() and r.review_revision=p_revision
   and exists (select 1 from public.articles a where a.id=r.article_id and a.status='published');
 return found;
end
$$;
revoke all on function aq_reader_private.edit_my_review(bigint,text,integer,integer) from public, anon, authenticated;
grant execute on function aq_reader_private.edit_my_review(bigint,text,integer,integer) to authenticated;

create or replace function public.aq_my_reviews()
returns table(id bigint, article_id bigint, body text, rating smallint, status text, created_at timestamptz, review_revision integer)
language sql stable security invoker set search_path = ''
as $$ select * from aq_reader_private.my_reviews() $$;
revoke all on function public.aq_my_reviews() from public, anon, authenticated;
grant execute on function public.aq_my_reviews() to authenticated;

create or replace function public.aq_edit_my_review(p_id bigint,p_body text,p_rating integer,p_revision integer)
returns boolean language sql security invoker set search_path = ''
as $$ select aq_reader_private.edit_my_review(p_id,p_body,p_rating,p_revision) $$;
revoke all on function public.aq_edit_my_review(bigint,text,integer,integer) from public, anon, authenticated;
grant execute on function public.aq_edit_my_review(bigint,text,integer,integer) to authenticated;
commit;
