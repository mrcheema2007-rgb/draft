# Al Haseeb Electric Store — Vercel + Supabase + Windows Access Agent

## Final architecture
- **Vercel:** static React/Vite website only. There is no Express server and no Node API server to deploy.
- **Supabase:** Auth, Postgres, RLS, and the `admin-users` Edge Function.
- **Windows shop PC:** the Python sync agent reads the `.accdb` file read-only and publishes Access-owned records to Supabase using the service-role key.
- **Website permissions:** every user must sign in. Reader accounts can only read synchronized store records. Only the administrator can create reader accounts, create company purchase orders, and manage order status. Company orders never alter stock or sales in Access.

## 1. Create and configure Supabase
1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/schema.sql`.
3. Run `supabase/migrations/20261201_readonly_users_admin_orders.sql`, then `supabase/migrations/20261202_full_access_table_mirror.sql`, then `supabase/migrations/20261203_email_admin_registration.sql`.
4. In **Authentication → Settings**, keep password minimum at 6 or higher. The supplied bootstrap password is `Admin@1234` because Supabase Auth rejects a four-character password such as `1234`.
5. In Edge Function secrets, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Set `WEB_ORIGIN` to your exact Vercel production origin, e.g. `https://your-project.vercel.app`.
6. Deploy the function:
   ```bash
   supabase functions deploy admin-users
   ```
7. From a trusted machine with Node.js, create the first admin once:
   ```bash
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co SUPABASE_SERVICE_ROLE_KEY=YOUR_SECRET $env:ADMIN_EMAIL='owner@example.com'; $env:ADMIN_PASSWORD='Use-A-Strong-Password'; $env:ADMIN_NAME='Store Administrator'; node scripts/create-default-admin.mjs
   ```
   On PowerShell:
   ```powershell
   $env:SUPABASE_URL='https://YOUR_PROJECT.supabase.co'
   $env:SUPABASE_SERVICE_ROLE_KEY='YOUR_SECRET'
   $env:ADMIN_EMAIL='owner@example.com'; $env:ADMIN_PASSWORD='Use-A-Strong-Password'; $env:ADMIN_NAME='Store Administrator'; node scripts/create-default-admin.mjs
   ```
   Initial username: `admin`. Initial password: `Admin@1234`. The first login forces a password change. Never commit the service-role key.

## 2. Configure Vercel
1. Import this project repository into Vercel.
2. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
3. Add these environment variables for Production, Preview, and Development:
   - `VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY`
4. Deploy. `vercel.json` provides SPA fallback and security headers.

The publishable/anon key is expected to be visible in the browser. RLS is the security boundary. Never expose `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_` variable or website code.

## 3. Configure the Windows PC sync agent
1. Install Python 3.11+ and the Microsoft Access Database Engine matching Python's 64-bit architecture.
2. In `sync_agent`, create a virtual environment and install dependencies:
   ```powershell
   cd sync_agent
   py -3 -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. Copy `.env.example` to `.env` and set:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret; only on this PC)
   - `ACCESS_DB_PATH` (full path to the shop `.accdb` file)
   - `ACCESS_DB_PASSWORD` if the file is password protected
   - `SYNC_INTERVAL_SECONDS=30`
4. Test connections and run one sync:
   ```powershell
   .\run_windows.bat --diagnose
   .\run_windows.bat --once
   ```
5. Install the startup task using `install_startup_task.ps1` and check `sync_agent.log`.

The agent opens Access read-only. Access remains the source of truth for inventory, customers, suppliers, sales, purchases, ledgers and other mapped store tables. Admin-created company orders live separately in Supabase and do not write back to Access stock or invoices.

## 4. Admin and reader workflow
- Admin logs in as `admin`, changes the bootstrap password, and creates reader accounts from User Management.
- Reader accounts can view store dashboards, inventory, bills, parties and khata data. They cannot create users or orders or modify store records.
- Admin selects products, specifies the recipient company and quantities, submits an order, then downloads/prints the generated PDF to send to the company.
- Admin can review order status in Order Management.

## 5. Local development and checks
```bash
npm install
npm run dev
npm run build
```
Set the same two `VITE_` Supabase variables in a local `.env.local` file. The Vite dev server serves the frontend only; it does not start Express.

## Security notes
- RLS denies anonymous access and restricts synchronized tables to active authenticated profiles.
- Reader write permissions are revoked for all Access-mirror tables.
- User creation, reset, activation/deactivation and deletion happen inside the admin-only Edge Function, which verifies the caller's active admin profile.
- The Edge Function service-role key and PC agent service-role key are secrets. Do not add them to Git or the browser bundle.


## Full Access table synchronization (updated 2026-12-02)

The Windows sync agent now discovers every user table in the Access file instead of reading only a fixed subset. It synchronizes the app-facing normalized collections (products, customers, suppliers, sales, purchases, ledgers, expenses, accounts and stock movements) and also stores a read-only full-fidelity mirror of every physical Access table in `public.access_table_rows`. The admin website includes **Administration → Access Database Tables** to browse this mirror.

Before syncing, run `supabase/migrations/20261202_full_access_table_mirror.sql` in the Supabase SQL Editor. Then update the Windows agent from this project ZIP and run `python main.py --diagnose`, `python main.py --dry-run`, and `python main.py --once`. Leave the agent running for continuous updates.

The Access `Fees` table includes legacy login credentials. The sync agent intentionally removes columns whose names indicate passwords, secrets, or hashes before uploading. It mirrors safe fields such as usernames and account flags, but does not create Supabase Auth accounts automatically. Create/reset website login credentials in the website's User Management screen. No passwords should be stored or exposed in the browser.

## Email login and administrator-managed users
The web login now uses a real email address and password through Supabase Auth. If `user_profiles` is empty, the first signed-in/confirmed account can bootstrap the first administrator. After that, public admin setup is closed; only an active administrator can create additional staff/reader accounts from User Management. Each added user receives a real email-based Supabase Auth account. Configure Supabase Auth email confirmation and SMTP according to your desired signup policy.

If you previously created the legacy placeholder admin (`admin@users.alhaseeb-store.invalid`), run `scripts/create-default-admin.mjs` once from a trusted computer with `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` set. It upgrades the existing admin to the real email login. Never put the service-role key in Vercel.
