# Phase 3 — AI Project Incubator and Proposal Intelligence

## Delivered foundation
- Persistent organisation-scoped project portfolio.
- Structured concept generator: creates an editable first-draft narrative from user-provided problem, beneficiary, geography and sector inputs. It is template-based; no external LLM is configured yet.
- Grant-to-project shortlist against verified, published opportunities. Sector, geography and deadline runway are weighted transparently. Mandatory eligibility remains a separate assessment.
- Theory of Change workspace: impact, outcomes, outputs, activities, assumptions, risks and indicators.
- Versioned proposal drafts with need, methodology, implementation, MEL, sustainability, capacity and risk sections.
- Itemised budgets with quantity, unit cost, currency, justification and an explicit unverified eligibility default.
- Consortium partner records with due-diligence and commitment states.
- Evidence register linking claims to source documents or URLs. Evidence defaults to unverified.
- Proposal completeness rubric with saved results. It checks section completeness, not factual accuracy or funder award likelihood.
- Submission-readiness checklist.

## Data model
Eight organisation-scoped tables:
`funding_projects`, `project_opportunity_matches`, `project_proposals`, `project_budget_lines`, `project_partners`, `project_evidence`, `proposal_evaluations`, and `project_readiness_checks`.

All eight tables enable RLS. Authenticated access is restricted to active members of the matching organisation using the existing `private.is_org_member(organisation_id)` policy helper. Service-role credentials are not exposed to the browser.

## Human controls and limitations
- Project ideas are drafts, not validated interventions.
- Match scores are prioritisation estimates, not eligibility decisions.
- Cost eligibility must be checked against the specific call guidelines.
- Partner records are leads, not endorsements or confirmed consortium commitments.
- Evidence remains unverified until an authorised human checks it.
- The proposal evaluator is a completeness rubric, not an AI funder reviewer.
- No proposal is submitted automatically.

## Next engineering increments
1. Connect a vetted LLM provider through a server-side Edge Function with organisation-level usage limits, prompt versioning and citations to source evidence.
2. Parse funder guidelines into editable evaluation rubrics and eligibility rules with human confirmation.
3. Add private file uploads with Storage RLS and virus/type/size validation.
4. Export proposal and budget packs to DOCX/PDF/XLSX.
5. Add partner discovery integrations and verified contact workflows.
6. Run tenant-isolation tests, browser QA and production deployment validation.
