-- Test in an isolated database. Production requires approval and a verified backup.
begin;
alter table public.articles drop constraint articles_status_check;
alter table public.articles add constraint articles_status_check check (status in ('pending_review','published','rejected','withdrawn'));
create table public.article_removal_requests (
 article_id bigint primary key references public.articles(id) on delete cascade,
 requested_at timestamptz not null default now(),
 status text not null default 'pending' check (status in ('pending','declined'))
);
alter table public.article_removal_requests enable row level security;
revoke all on public.article_removal_requests from public, anon, authenticated;
grant select on public.article_removal_requests to authenticated;
grant all on public.article_removal_requests to service_role;
create policy "Administrator reads removal requests" on public.article_removal_requests for select to authenticated
 using ((select auth.uid()) = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);

-- Only the authenticated, membership-checked Edge Function can call these invoker functions.
-- Lock the article and use the owner's current status at the moment of mutation.
create function public.aq_request_article_removal(p_id bigint,p_owner uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
 perform 1 from public.articles where id=p_id and volunteer_id=p_owner and status='published' for update;
 if not found then return false; end if;
 insert into public.article_removal_requests(article_id) values(p_id)
 on conflict(article_id) do nothing;
 return true;
end $$;
revoke all on function public.aq_request_article_removal(bigint,uuid) from public,anon,authenticated;
grant execute on function public.aq_request_article_removal(bigint,uuid) to service_role;

create function public.aq_resolve_article_removal(p_id bigint,p_approve boolean) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
 perform 1 from public.articles where id=p_id for update;
 if not found then return false; end if;
 perform 1 from public.article_removal_requests where article_id=p_id and status='pending' for update;
 if not found then return false; end if;
 if p_approve then
   delete from public.articles where id=p_id;
 else
   update public.article_removal_requests set status='declined' where article_id=p_id;
 end if;
 return found;
end $$;
revoke all on function public.aq_resolve_article_removal(bigint,boolean) from public,anon,authenticated;
grant execute on function public.aq_resolve_article_removal(bigint,boolean) to service_role;
commit;
