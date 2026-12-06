# BGI architecture and integration boundary

## Current independent application
- Frontend: React, TypeScript and Vite.
- Domain utilities: pure eligibility and budget calculations in `src/lib/grants.ts`.
- UI: overview, opportunity register, budget calculator and module foundations.
- Current data behaviour: browser-session React state only. No durable backend is connected.

## Proposed bounded contexts
1. Funding discovery: funders, calls, source documents, verification history.
2. Applicant organisations: profiles, memberships, evidence and readiness.
3. Eligibility: call requirements, assessment runs, transparent criterion outcomes.
4. Project development: concepts, theory of change, logical framework, indicators and partners.
5. Proposal management: drafts, versions, evidence references and review decisions.
6. Financial planning: budgets, cost lines, co-financing and funder-specific validation.
7. Application operations: submissions, deadlines, clarification and decision history.
8. Award delivery: agreements, milestones, disbursements, reporting and close-out.
9. Grant-maker operations: programmes, independent reviewers, conflicts, rubric scores, dual approval, award and transparency records. This context must be separately permissioned and feature-flagged.

## Production backend target
Use a managed PostgreSQL/Supabase backend with organisation-scoped rows, row-level security, server-side authorization, private object storage, signed URLs, audit events and scheduled jobs. Never expose service-role credentials in browser code. Keep applicant and grant-maker roles separate; enforce conflict-of-interest exclusions on the server. Financial approval and disbursement require authorised human action and auditable dual control.

## Later MTS integration
BGI remains independently deployable. Integrate through a versioned API and an identity federation/SSO adapter, not direct coupling to MTS UI internals. Map external MTS user identity to BGI memberships explicitly. Preserve BGI's own organisation and grant-maker permission boundaries. Add cross-module links only after authorization checks. Integration should be reversible and must not expose applicant data to MTS commerce roles by default.

## Integrity requirements
Every actionable funding opportunity needs an official source URL, last-verified timestamp, source owner and status. AI-generated claims require evidence links and human approval. Eligibility unknowns must never be scored as passed. Report win rates only for completed decisions.
