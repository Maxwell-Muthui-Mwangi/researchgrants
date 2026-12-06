# Phase 2 implementation notes

## Live infrastructure
- Supabase project `rdoclazepilepnobspgx`, region `eu-west-2`, PostgreSQL 17.
- 18 public tables; RLS enabled on all 18.
- 11 seeded funder entities and 11 official source directory entries.
- Daily pg_cron task `bgi-daily-source-ingestion` at 04:30 UTC / 07:30 Africa/Nairobi.
- Daily pg_cron task `bgi-daily-deadline-alerts` at 05:00 UTC / 08:00 Africa/Nairobi.

## Security model
- Applicant data is partitioned by `organisation_id` and membership roles.
- `private.is_org_member` and `private.has_org_role` are SECURITY DEFINER helpers in a non-exposed schema with fixed empty search_path.
- User-editable auth metadata is not used for authorization.
- Global call publishing and platform review are separate from applicant memberships.
- Only `verified` + `published` opportunities are visible in the applicant register.
- Ingestion items are staged for human review, never automatically published.

## Ingestion
The deployed `funding-source-ingestion` Edge Function checks the caller's Supabase Auth identity and requires an organisation owner/admin or platform reviewer for manual calls. A separate Vault-held random secret authenticates the daily pg_cron invocation; the secret is never committed or exposed to the browser. The function queries the official Grants.gov `search2` API for posted and forecasted opportunities and supports allowlisted RSS feeds. Feed fetches use HTTPS allowlists, reject redirects, cap response size and item count, and write discoveries into the pending review queue. The first full Grants.gov ingestion returned 1,348 records (848 new, 500 refreshed); all remain pending review.

The separate `funding-review` Edge Function requires a platform role. Reviewers must confirm the official source and record evidence before creating a private verified opportunity. Publishers (or platform administrators) must explicitly publish verified records. Rejections retain review notes and reviewer identity; raw feed payloads are preserved.

## Deadline monitoring
The database job runs daily at 08:00 EAT. It marks calls stale and unpublishes them after 30 days without verification, updates near-deadline status, and creates idempotent in-app reminder rows according to each member's lead-day preferences. Email delivery is not configured.

## Remaining activation steps
1. Register and sign in through the BGI web app.
2. Create the Ballershopke organisation workspace.
3. Assign the first platform administrator to the intended account through a controlled database-owner operation after the user exists in Auth.
4. Configure official RSS feeds and allowed domains.
5. Configure the production hostname in Supabase Auth redirect allowlists and set deployment environment variables.
6. Run tenant-isolation tests and browser QA before production launch.
