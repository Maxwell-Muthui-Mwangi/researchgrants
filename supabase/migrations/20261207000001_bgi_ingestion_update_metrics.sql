alter table public.ingestion_runs add column if not exists items_updated integer not null default 0;
