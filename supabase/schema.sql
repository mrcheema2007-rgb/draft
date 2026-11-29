-- ============================================================================
-- Pharmacy sync - Supabase schema
--
-- Run this once in your Supabase project's SQL Editor (Dashboard -> SQL
-- Editor -> New query -> paste -> Run). This is the ONLY setup step on the
-- cloud side - there is no separate service to deploy, no ngrok tunnel, no
-- Neon/Render/Railway account. Supabase already gives you a hosted Postgres
-- database AND a REST API in front of it (PostgREST) - this file just
-- creates the one table both the PC agent and the app talk to directly.
--
-- Design: instead of one Postgres table per Access table (38+ tables to
-- keep hand-written and in lockstep with Access), everything lives in a
-- single generic mirror table, keyed by (table_name, record_key). This is
-- exactly what the old self-hosted cloud_sync_service did internally - the
-- only thing that changes here is that Supabase's own REST API serves it,
-- so no custom server code is needed at all.
-- ============================================================================

create table if not exists public.synced_records (
    table_name   text        not null,
    record_key   text        not null,
    data         jsonb       not null default '{}'::jsonb,
    row_hash     text        not null,
    device_id    text        not null,
    updated_at   timestamptz not null default now(),
    deleted      boolean     not null default false,
    primary key (table_name, record_key)
);

create index if not exists idx_synced_records_table_updated
    on public.synced_records (table_name, updated_at);

-- updated_at is always set server-side, regardless of what a client sends
-- (or omits) in its push - this matches the old cloud service's
-- `now()`-on-every-write behavior exactly, and means devices' local clocks
-- never affect sync correctness.
create or replace function public.set_synced_records_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists trg_synced_records_updated_at on public.synced_records;
create trigger trg_synced_records_updated_at
    before insert or update on public.synced_records
    for each row execute function public.set_synced_records_updated_at();

-- ----------------------------------------------------------------------------
-- Row Level Security
--
-- The PC sync agent authenticates with the SERVICE ROLE key, which bypasses
-- RLS entirely (it's a trusted machine - same trust level the old shared
-- SYNC_API_KEY gave it). The app authenticates with the ANON key, which is
-- subject to the policies below.
--
-- These policies intentionally mirror the old design exactly: one shared
-- secret (previously SYNC_API_KEY, now the anon key, which is meant to be
-- shipped inside the app build) grants full read/write to the mirror table,
-- same as before. If you later want real per-user access control, layer
-- Supabase Auth on top and tighten these policies - that's a deliberate
-- future step, not something this migration does for you.
-- ----------------------------------------------------------------------------
alter table public.synced_records enable row level security;

drop policy if exists "anon can read" on public.synced_records;
create policy "anon can read"
    on public.synced_records for select
    using (true);

drop policy if exists "anon can insert" on public.synced_records;
create policy "anon can insert"
    on public.synced_records for insert
    with check (true);

drop policy if exists "anon can update" on public.synced_records;
create policy "anon can update"
    on public.synced_records for update
    using (true)
    with check (true);

-- No delete policy: rows are never hard-deleted, only marked deleted = true
-- (same "tombstone" approach the old service used) - so every device that
-- pulls after a delete still sees it happen, instead of the row just
-- silently vanishing.
