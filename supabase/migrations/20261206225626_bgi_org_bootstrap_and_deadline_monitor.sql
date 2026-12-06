-- Initial owner bootstrap and daily deadline alert queue.
create or replace function private.is_org_creator(p_org_id uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.organisations o where o.id=p_org_id and o.created_by=(select auth.uid())); $$;
grant execute on function private.is_org_creator(uuid) to authenticated;
create policy "creator or admins add members" on public.org_memberships for insert to authenticated with check((user_id=(select auth.uid()) and role='owner' and status='active' and (select private.is_org_creator(organisation_id))) or (select private.has_org_role(organisation_id,array['owner','admin'])));
create extension if not exists pg_cron;
create or replace function public.enqueue_deadline_alerts() returns integer language plpgsql security definer set search_path='' as $$
declare inserted_count integer:=0;
begin
 update public.funding_opportunities set verification_status='stale',publication_status='private' where verification_status='verified' and last_verified_at<now()-interval '30 days';
 update public.funding_opportunities set status=case when deadline_at<=now() then 'closed' when deadline_at<=now()+interval '7 days' then 'closing_soon' else status end where publication_status='published' and verification_status='verified' and deadline_at is not null and deadline_at<=now()+interval '7 days';
 insert into public.funding_alert_deliveries(organisation_id,user_id,opportunity_id,alert_key,scheduled_for,channel,status)
 select p.organisation_id,p.user_id,o.id,'opp:'||o.id::text||':deadline:'||d::text||':org:'||p.organisation_id::text||':user:'||p.user_id::text,o.deadline_at-make_interval(days=>d),'in_app','pending'
 from public.funding_alert_preferences p join public.org_memberships m on m.organisation_id=p.organisation_id and m.user_id=p.user_id and m.status='active'
 join public.funding_opportunities o on o.publication_status='published' and o.verification_status='verified'
 cross join lateral unnest(p.lead_days) d where p.enabled and o.deadline_at is not null and now()>=o.deadline_at-make_interval(days=>d) and now()<o.deadline_at
 on conflict(user_id,alert_key) do nothing;
 get diagnostics inserted_count=row_count; return inserted_count;
end; $$;
revoke all on function public.enqueue_deadline_alerts() from public,anon,authenticated;
select cron.schedule('bgi-daily-deadline-alerts','0 5 * * *','select public.enqueue_deadline_alerts();');
