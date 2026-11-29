-- ============================================================================
-- OPTIONAL hardening - run in the Supabase SQL Editor AFTER schema.sql.
--
-- schema.sql grants the public "anon" key full read/insert/update on
-- synced_records. That table mirrors your whole Access database, including the
-- `Fees` table (Access user names and plaintext passwords). Anyone who has your
-- anon key (it ships inside any browser/mobile app) could read or change it.
--
-- The Al Haseeb web server and the PC sync agent BOTH use the service-role key,
-- which bypasses RLS, so neither needs these policies.
--
-- DO NOT run this if another app of yours (e.g. the old pharmacy mobile app)
-- still talks to synced_records with the anon key - it would stop working.
-- ============================================================================

drop policy if exists "anon can read"   on public.synced_records;
drop policy if exists "anon can insert" on public.synced_records;
drop policy if exists "anon can update" on public.synced_records;

revoke all on public.synced_records from anon, authenticated;

-- RLS stays enabled with no policies = deny-all for anon/authenticated.
alter table public.synced_records enable row level security;
