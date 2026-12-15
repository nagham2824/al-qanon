begin;
-- Review before applying to an isolated database. No production migration is run by the build.
create table if not exists public.volunteer_conditions (
 id text primary key check (id = 'current'),
 translations jsonb not null default '{}'::jsonb,
 draft_translations jsonb not null default '{}'::jsonb,
 published boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.volunteer_conditions enable row level security;
revoke all on public.volunteer_conditions from anon, authenticated;
grant select on public.volunteer_conditions to anon, authenticated;
grant insert, update on public.volunteer_conditions to authenticated;
drop policy if exists volunteer_conditions_read on public.volunteer_conditions;
create policy volunteer_conditions_read on public.volunteer_conditions for select
 using (published or auth.uid() = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
drop policy if exists volunteer_conditions_admin_insert on public.volunteer_conditions;
create policy volunteer_conditions_admin_insert on public.volunteer_conditions for insert to authenticated
 with check (auth.uid() = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
drop policy if exists volunteer_conditions_admin_update on public.volunteer_conditions;
create policy volunteer_conditions_admin_update on public.volunteer_conditions for update to authenticated
 using (auth.uid() = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid)
 with check (auth.uid() = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
commit;
