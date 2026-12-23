-- Expand the existing classification constraint without changing any article or RLS rule.
alter table public.articles add constraint articles_legal_classification_v2_check
check ((legal_area is null or legal_area in ('public-law','private-law','undocumented'))
  and (legal_branch is null or legal_area is not null)
  and (legal_subject is null or legal_branch is not null));
alter table public.articles drop constraint if exists articles_legal_classification_check;
alter table public.articles rename constraint articles_legal_classification_v2_check to articles_legal_classification_check;
