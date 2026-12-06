alter table public.funding_ingestion_items add column if not exists review_notes text;
alter table public.funding_ingestion_items add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table public.funding_ingestion_items add column if not exists reviewed_at timestamptz;
