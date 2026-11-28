-- Al Haseeb Electric Store: persistent application state for the Vercel API.
-- Run this once in Supabase Dashboard -> SQL Editor.
create table if not exists public.app_state (
  id integer primary key check (id = 1),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

-- No anon/authenticated policies are intentionally created. Only the server-side
-- Supabase service-role key (stored as a Vercel environment variable) can access it.
revoke all on table public.app_state from anon, authenticated;
grant all on table public.app_state to service_role;
