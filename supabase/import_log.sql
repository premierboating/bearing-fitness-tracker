-- Bearing: one row per program import, so the import-program function can cap imports per account.
-- Run once in the Supabase SQL editor. Row level security is on with no policies, so only the function
-- (which uses the project's secret key) can read or write it; the app never touches this table directly.
create table if not exists public.import_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists import_log_user_at on public.import_log (user_id, at desc);
alter table public.import_log enable row level security;
