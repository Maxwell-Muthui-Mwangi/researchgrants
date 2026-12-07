# Ballershopke Grants Intelligence (BGI)

Independent funding intelligence and grant operations platform for Ballershopke. The application is deliberately separate from MTS today; later integration will use versioned APIs and an identity adapter.

## Current implementation
- React, TypeScript and Vite frontend.
- Supabase PostgreSQL project with organisation tenancy, Auth, RLS and a source-backed funding registry.
- 18 public tables; RLS enabled on every application table.
- 11 funder records and 11 official source directories seeded (directories are not live grant calls).
- Organisation onboarding and profile persistence.
- Verified opportunity register and private organisation-level opportunity suggestions.
- Grants.gov public search API plus RSS ingestion Edge Function, HTTPS host allowlists and a gated human verification/publication workflow.
- Initial Grants.gov full search ingested 1,348 records into the pending review queue; zero were auto-published.
- Explainable eligibility assessment and opportunity prioritisation.
- Phase 3 project incubator: project concepts, grant matching, Theory of Change, versioned proposals, budget lines, consortium partners, evidence register, proposal completeness evaluation and submission-readiness checks.
- Eight Phase 3 PostgreSQL tables with organisation-membership RLS.
- Funding calendar, alert preferences and in-app alert delivery records.
- Daily Grants.gov source ingestion at 07:30 Africa/Nairobi; daily deadline job at 08:00 Africa/Nairobi. The ingestion scheduler authenticates through a Vault-held secret, and discovered records remain pending human review.
- Budget calculator and architecture docs.

## Local development
```bash
npm install
npm run dev
npm test
npm run build
```

Copy `.env.example` to `.env.local` if deploying to a different environment. The published project URL and publishable key are public client configuration. Never put a service-role key, database password or other secret in a `VITE_*` variable.

## Supabase project
Project ref: `rdoclazepilepnobspgx` (eu-west-2). The project is provisioned and healthy. Database migrations are applied to the hosted project; matching migration files live under `supabase/migrations`.

## Ingestion and verification
The ingestion function accepts authenticated organisation owners/admins and platform reviewers. It only reads enabled RSS sources whose HTTPS host is explicitly allowlisted. New items enter `funding_ingestion_items` with `pending_review`; they are never automatically verified or published. The initial directory sources are manual and ingestion is disabled until an official RSS feed is checked and configured.

## Security and integrity
- Organisation-scoped data is protected with Postgres RLS.
- Platform publishing/review permissions are separate from applicant organisation roles.
- No user metadata claims are used for authorization.
- The browser uses only the publishable key; privileged service credentials stay in Edge Function environment variables.
- Unknown eligibility evidence is not treated as a pass.
- Only verified and published opportunities appear in the applicant directory.
- Daily deadline alerts are in-app only; email delivery requires provider configuration.
- Grant awards are never guaranteed; all applications and awards require human review.

## Remaining production setup
- Create/sign in to the first BGI account and create the Ballershopke organisation workspace.
- Assign the initial platform administrator to the intended account using a controlled owner-level SQL operation after sign-up.
- Configure at least one official RSS feed and allowlisted domain; until then the ingestion function correctly reports no active feeds.
- Configure email SMTP, auth redirect allowlists, and deployment environment variables for the production hostname.
- Run the full browser QA, RLS tenant-isolation tests and GitHub Actions CI before public launch.
