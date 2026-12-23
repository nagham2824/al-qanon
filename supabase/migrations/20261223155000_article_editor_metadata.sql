-- Additive, nullable/defaulted fields: no existing article is rewritten or deleted.
-- Apply in isolated preview first. Production only after explicit approval.
alter table public.articles
  add column if not exists subtitle text,
  add column if not exists source_urls jsonb not null default '[]'::jsonb;
alter table public.articles
  add constraint articles_subtitle_length_check check (subtitle is null or char_length(subtitle)<=180),
  add constraint articles_source_urls_array_check check (
    case when jsonb_typeof(source_urls)='array' then jsonb_array_length(source_urls)<=12 else false end
  );
-- No changes to RLS or auth privileges.
