# Supabase + Vercel migration

## Implemented in this package
- React/Vite website uses Supabase Auth with username-based login and Supabase table reads; no Express API server is used.
- App data reads for products, sales, customers, suppliers, store config and dashboard metrics are routed to Supabase.
- Active authenticated profiles only can read the Access mirror. Browser writes to the Access-mirror tables are revoked by RLS.
- Admin-only `admin-users` Edge Function supports reader creation, list, username availability, profile name update, password reset, activation/deactivation and deletion.
- Bootstrap admin creation script creates `admin` with initial password `Admin@1234` and forces a password change on first login. Supabase Auth enforces a minimum password length, so the requested four-character `1234` cannot be used as an Auth password.
- Admin-only company purchase orders are stored separately in `company_orders`; order PDF includes recipient company. Orders do not modify Access stock or sales.
- Express server files and Express dependencies have been removed from the web project. Vercel serves the static Vite build.
- Windows PC sync agent remains read-only for Access and uploads Access-owned data to Supabase.

## Required external setup (cannot be performed from this project archive)
1. Create your Supabase project and run `supabase/schema.sql` followed by `supabase/migrations/20261201_readonly_users_admin_orders.sql`.
2. Configure Supabase Edge Function secrets and deploy `admin-users`.
3. Run `scripts/create-default-admin.mjs` once from a trusted machine using the Supabase service-role key.
4. Configure Vercel `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then deploy.
5. Configure `sync_agent/.env` on the shop PC and run the agent.

## Important validation
This environment did not have the npm dependencies available and package installation timed out, so `npm run build` could not be completed here. Run `npm ci` and `npm run build` in your development machine or Vercel before production. Also test reader/admin access using separate accounts after applying the SQL migration.


## Full Access table synchronization (updated 2026-12-02)

The Windows sync agent now discovers every user table in the Access file instead of reading only a fixed subset. It synchronizes the app-facing normalized collections (products, customers, suppliers, sales, purchases, ledgers, expenses, accounts and stock movements) and also stores a read-only full-fidelity mirror of every physical Access table in `public.access_table_rows`. The admin website includes **Administration → Access Database Tables** to browse this mirror.

Before syncing, run `supabase/migrations/20261202_full_access_table_mirror.sql` in the Supabase SQL Editor. Then update the Windows agent from this project ZIP and run `python main.py --diagnose`, `python main.py --dry-run`, and `python main.py --once`. Leave the agent running for continuous updates.

The Access `Fees` table includes legacy login credentials. The sync agent intentionally removes columns whose names indicate passwords, secrets, or hashes before uploading. It mirrors safe fields such as usernames and account flags, but does not create Supabase Auth accounts automatically. Create/reset website login credentials in the website's User Management screen. No passwords should be stored or exposed in the browser.

## Authentication update
The website uses email/password Supabase Auth. The first admin is bootstrapped only while the profile table is empty; subsequent user creation is restricted to active admins and uses real email addresses. Apply `supabase/migrations/20261203_email_admin_registration.sql` and deploy the updated `admin-users` Edge Function. Existing legacy placeholder admins must be upgraded using the trusted `scripts/create-default-admin.mjs` procedure in the deployment guide.
