# Ballershopke Grants Intelligence (BGI)

Independent grants intelligence and grant operations workspace for Ballershopke. This repository is intentionally developed independently from MTS; later integration should use documented APIs and shared identity rather than coupling deployment.

## Initial foundation
React + TypeScript + Vite frontend; responsive dashboard; user-entered grant opportunity register; source URL capture; explicit unverified state; eligibility and budget utilities; empty states instead of fabricated funding records.

## Run locally
```bash
npm install
npm run dev
```

## Current limitations
No production authentication, durable backend, live grant ingestion, secure document vault, proposal AI, reminders, or award workflow is connected yet. Opportunity records in the starter UI are in-memory only. Do not enter confidential data. No demo opportunities are represented as real funding calls.

## Roadmap
Authentication and organisation tenancy; PostgreSQL/Supabase RLS; source-verified grants discovery; organisation readiness; eligibility; project incubator; proposal studio; budgets; compliance vault; application pipeline; funder CRM; partnerships; awards and reporting; separate feature-flagged grant-maker operations; later MTS integration through versioned APIs.

## Integrity
Never fabricate opportunities, funders, deadlines, award sizes or eligibility. Store official source URLs and verification timestamps. Missing evidence is unknown, not eligible. AI proposals require human review. Grant awards and disbursements require authorised human approval.