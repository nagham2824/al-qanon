-- Optional public byline submitted explicitly and approved with the article.
-- Existing row-level security continues to expose only published articles.
alter table public.articles add column if not exists author_credentials text;
alter table public.articles add constraint articles_author_credentials_check
  check (author_credentials is null or (char_length(btrim(author_credentials)) between 1 and 180 and author_credentials=btrim(author_credentials)));
