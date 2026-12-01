# Al Haseeb Electric Store

A React/Vite store dashboard hosted on Vercel, backed by Supabase, with a Windows PC agent that reads the existing Microsoft Access `.accdb` database and synchronizes its data to Supabase.

## Architecture
- Vercel hosts only the static Vite frontend. No Express server is deployed.
- Supabase Auth authenticates usernames and passwords.
- Supabase Postgres stores the synchronized Access mirror and separate company purchase orders.
- Supabase RLS allows active signed-in users to read store data. Only admins can create users or create/manage company orders.
- The Windows PC sync agent uses the service-role key locally to publish Access-owned data. It opens Access read-only.

## Local web development
1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Run `npm install`.
3. Run `npm run dev`.
4. Run `npm run build` before deployment.

The Vite entry point is `src/main.tsx` (loaded by `index.html`). There is no Python web server in this architecture. A root-level `main.py` is included only as a convenience launcher for the Access sync agent; it forwards arguments to `sync_agent/agent.py`.

## Production setup
Follow [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md) in order. Run `supabase/schema.sql`, then the migration in `supabase/migrations/`. Deploy the `admin-users` Edge Function, create the initial administrator from a trusted machine, configure Vercel environment variables, and configure `sync_agent/.env` on the shop PC.

The initial administrator is `admin` with password `Admin@1234`. Supabase Auth does not accept a four-character password under its minimum password policy, so the requested `1234` is not valid for Supabase Auth. The initial login forces a password change.

## Windows sync agent
You can start it with `python main.py --diagnose`, `python main.py --once`, or `python main.py` (continuous mode). The detailed Windows setup is in [`sync_agent/README.md`](./sync_agent/README.md). Keep the service-role key only in the PC agent's local `.env` and Supabase Edge Function secrets. Never put it in Vite/browser variables or commit it.

## Migration status and limitations
See [`SUPABASE_VERCEL_MIGRATION_STATUS.md`](./SUPABASE_VERCEL_MIGRATION_STATUS.md). The Flutter client folder is retained as legacy source and is not part of this Vercel web deployment.


## Full Access table synchronization (updated 2026-12-02)

The Windows sync agent now discovers every user table in the Access file instead of reading only a fixed subset. It synchronizes the app-facing normalized collections (products, customers, suppliers, sales, purchases, ledgers, expenses, accounts and stock movements) and also stores a read-only full-fidelity mirror of every physical Access table in `public.access_table_rows`. The admin website includes **Administration → Access Database Tables** to browse this mirror.

Before syncing, run `supabase/migrations/20261202_full_access_table_mirror.sql` in the Supabase SQL Editor. Then update the Windows agent from this project ZIP and run `python main.py --diagnose`, `python main.py --dry-run`, and `python main.py --once`. Leave the agent running for continuous updates.

The Access `Fees` table includes legacy login credentials. The sync agent intentionally removes columns whose names indicate passwords, secrets, or hashes before uploading. It mirrors safe fields such as usernames and account flags, but does not create Supabase Auth accounts automatically. Create/reset website login credentials in the website's User Management screen. No passwords should be stored or exposed in the browser.

## Authentication update
The website uses email/password Supabase Auth. The first admin is bootstrapped only while the profile table is empty; subsequent user creation is restricted to active admins and uses real email addresses. Apply `supabase/migrations/20261203_email_admin_registration.sql` and deploy the updated `admin-users` Edge Function. Existing legacy placeholder admins must be upgraded using the trusted `scripts/create-default-admin.mjs` procedure in the deployment guide.
