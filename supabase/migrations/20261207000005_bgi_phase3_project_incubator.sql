-- Phase 3: persistent project incubation and proposal intelligence
create table if not exists public.funding_projects (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 created_by uuid not null references auth.users(id), title text not null, slug text not null,
 problem_statement text not null default '', target_beneficiaries text not null default '', geography text not null default '',
 sectors text[] not null default '{}', concept_summary text not null default '', objectives jsonb not null default '[]',
 theory_of_change jsonb not null default '{}', outputs jsonb not null default '[]', outcomes jsonb not null default '[]',
 indicators jsonb not null default '[]', sustainability_plan text not null default '',
 status text not null default 'concept' check(status in ('concept','design','proposal','approved','submitted','funded','closed','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organisation_id,slug)
);
create table if not exists public.project_opportunity_matches (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, opportunity_id uuid not null references public.funding_opportunities(id) on delete cascade,
 score numeric(5,2) not null check(score between 0 and 100), component_scores jsonb not null default '{}', rationale text not null,
 reviewed_status text not null default 'suggested' check(reviewed_status in ('suggested','pursue','declined')),
 created_at timestamptz not null default now(), unique(project_id,opportunity_id)
);
create table if not exists public.project_proposals (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, opportunity_id uuid references public.funding_opportunities(id) on delete set null,
 title text not null, version integer not null default 1, executive_summary text not null default '', need_statement text not null default '',
 approach text not null default '', implementation_plan text not null default '', monitoring_evaluation text not null default '',
 sustainability text not null default '', organisational_capacity text not null default '', risk_management text not null default '',
 status text not null default 'draft' check(status in ('draft','internal_review','approved','submitted','awarded','unsuccessful','withdrawn')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(project_id,version)
);
create table if not exists public.project_budget_lines (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, proposal_id uuid references public.project_proposals(id) on delete cascade,
 category text not null, description text not null, quantity numeric(14,3) not null default 1 check(quantity>=0), unit text not null default 'unit',
 unit_cost numeric(14,2) not null default 0 check(unit_cost>=0), currency char(3) not null default 'USD', justification text not null default '',
 eligible_status text not null default 'unverified' check(eligible_status in ('eligible','ineligible','unverified')), created_at timestamptz not null default now()
);
create table if not exists public.project_partners (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, partner_name text not null, country_code char(2),
 website_url text, capability text not null default '', proposed_role text not null default '',
 due_diligence_status text not null default 'not_started' check(due_diligence_status in ('not_started','in_progress','complete','concern')),
 commitment_status text not null default 'not_confirmed' check(commitment_status in ('not_confirmed','requested','received')),
 notes text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.project_evidence (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, claim text not null, evidence_type text not null default 'document',
 evidence_title text not null, evidence_url text, storage_path text, source_date date,
 verification_status text not null default 'unverified' check(verification_status in ('unverified','verified','expired','rejected')),
 verified_by uuid references auth.users(id), verified_at timestamptz, notes text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.proposal_evaluations (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 proposal_id uuid not null references public.project_proposals(id) on delete cascade, rubric jsonb not null default '[]', score numeric(5,2),
 strengths text[] not null default '{}', gaps text[] not null default '{}', evaluator_notes text not null default '',
 evaluated_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.project_readiness_checks (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id) on delete cascade,
 project_id uuid not null references public.funding_projects(id) on delete cascade, check_key text not null, label text not null,
 status text not null default 'missing' check(status in ('missing','in_progress','complete','not_applicable')),
 evidence_note text not null default '', checked_by uuid references auth.users(id), checked_at timestamptz,
 unique(project_id,check_key)
);
do $$ declare t text; pol text; begin
 foreach t in array array['funding_projects','project_opportunity_matches','project_proposals','project_budget_lines','project_partners','project_evidence','proposal_evaluations','project_readiness_checks'] loop
  pol := 'org members manage '||t;
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('drop policy if exists %I on public.%I',pol,t);
  execute format('create policy %I on public.%I for all to authenticated using ((select private.is_org_member(organisation_id))) with check ((select private.is_org_member(organisation_id)))',pol,t);
 end loop;
end $$;
create index if not exists funding_projects_org_status_idx on public.funding_projects(organisation_id,status,updated_at desc);
create index if not exists project_matches_project_score_idx on public.project_opportunity_matches(project_id,score desc);
create index if not exists project_proposals_project_version_idx on public.project_proposals(project_id,version desc);
create index if not exists project_budget_project_idx on public.project_budget_lines(project_id);
create index if not exists project_partners_project_idx on public.project_partners(project_id);
create index if not exists project_evidence_project_idx on public.project_evidence(project_id,verification_status);
create index if not exists proposal_evaluations_proposal_idx on public.proposal_evaluations(proposal_id,created_at desc);
create index if not exists project_readiness_project_idx on public.project_readiness_checks(project_id,status);
