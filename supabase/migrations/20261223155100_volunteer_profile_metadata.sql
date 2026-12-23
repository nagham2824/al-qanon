-- Additive profile fields already present in the isolated preview.
-- Preserve all existing membership records and access controls.
alter table public.volunteers
  add column if not exists bio text not null default '' check (char_length(bio)<=1000),
  add column if not exists preferred_language text not null default 'ar' check (preferred_language in ('ar','nl','tr','en')),
  add column if not exists avatar_path text,
  add column if not exists profile_updated_at timestamptz not null default now();
