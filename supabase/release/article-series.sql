-- Additive article metadata only; existing article RLS and permissions remain intact.
alter table public.articles
  add column if not exists series_title text,
  add column if not exists series_position integer;
alter table public.articles
  add constraint articles_series_pair_check check (
    (series_title is null and series_position is null)
    or (series_title is not null and length(btrim(series_title)) between 1 and 160
        and series_title = btrim(series_title)
        and series_position is not null and series_position between 1 and 9999)
  );
create unique index if not exists articles_series_position_unique
  on public.articles(series_title,series_position) where series_title is not null;
