-- Apply only after approval. Legacy text-only reviews stay NULL.
begin;
alter table public.article_reviews add column rating smallint;
alter table public.article_reviews add constraint article_reviews_rating_range check (rating between 1 and 5);
alter table public.article_reviews drop constraint article_reviews_body_check;
alter table public.article_reviews add constraint article_reviews_body_check check (
 case when rating is null then char_length(btrim(body)) between 5 and 500
 else char_length(btrim(body)) between 0 and 500 end
);
grant select(rating) on public.article_reviews to anon,authenticated;
grant insert(rating) on public.article_reviews to authenticated;
commit;
