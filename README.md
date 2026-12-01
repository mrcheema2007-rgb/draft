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

## Production setup
Follow [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md) in order. Run `supabase/schema.sql`, then the migration in `supabase/migrations/`. Deploy the `admin-users` Edge Function, create the initial administrator from a trusted machine, configure Vercel environment variables, and configure `sync_agent/.env` on the shop PC.

The initial administrator is `admin` with password `Admin@1234`. Supabase Auth does not accept a four-character password under its minimum password policy, so the requested `1234` is not valid for Supabase Auth. The initial login forces a password change.

## Windows sync agent
See [`sync_agent/README.md`](./sync_agent/README.md). Keep the service-role key only in the PC agent's local `.env` and Supabase Edge Function secrets. Never put it in Vite/browser variables or commit it.

## Migration status and limitations
See [`SUPABASE_VERCEL_MIGRATION_STATUS.md`](./SUPABASE_VERCEL_MIGRATION_STATUS.md). The Flutter client folder is retained as legacy source and is not part of this Vercel web deployment.
