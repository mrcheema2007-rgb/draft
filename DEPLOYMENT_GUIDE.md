# Al Haseeb Electric Store — Supabase + Vercel Deployment

This package is configured for a Vite/React frontend on Vercel and an Express API running as a Vercel serverless function. It uses the exact shared mirror-table schema uploaded with the PC sync agent. Application records are persisted in Supabase PostgreSQL as JSONB in `public.synced_records`. The web app stores its own state in the reserved `__al_haseeb_app_state__` table_name row, while Access records remain under their original Access table names.

## 1. Prepare Supabase

1. Open your Supabase project dashboard.
2. Open **SQL Editor** and run the complete script in `supabase/schema.sql`.
3. Open **Project Settings → API** (or **API Keys**).
4. Copy the Project URL and the **service_role / secret** key for server-side use only. Never put this key in a `VITE_` variable or frontend code.

The supplied schema enables RLS and adds the same permissive anon read/insert/update policies described by the PC sync-agent project. The web app itself uses the service-role key only on the server; never put that key in a `VITE_` variable or browser bundle. Because the SQL policies grant broad anon access to the mirror table, treat the Supabase anon key as public and review/tighten those policies before exposing the project to untrusted clients.

## 2. Deploy to Vercel

1. Push this project folder to a GitHub repository (or import the folder into Vercel).
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. In **Project → Settings → Environment Variables**, add these for Production (and Preview if required):
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service-role/secret key
   - `SESSION_SECRET` = a random secret of at least 32 characters
   - `ADMIN_FULL_NAME` = display name for the bootstrap administrator
   - `ADMIN_USERNAME` = username for the first administrator
   - `ADMIN_PASSWORD` = strong password for the first administrator
5. Deploy / Redeploy.

Generate a strong session secret locally with `openssl rand -hex 32`.

## 3. First run and data migration

On the first request, the API checks `public.synced_records`. If the row does not exist, it imports the included `data_store.json` file (if present) and inserts it. Otherwise it uses starter data. This is a one-time bootstrap; later changes are saved to Supabase.

After deployment, open the site and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD`. On first successful login, the environment-configured account is automatically created as the primary Admin. Set all three admin variables before deploying; do not leave the example password in production. The primary environment-defined Admin is protected from deletion. Other Admins can create additional Admin accounts and delete another Admin account as long as at least one Admin remains; a user cannot delete their own active account.

## 4. Local development

```bash
npm install
cp .env.example .env
# Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or omit them for local JSON-file mode)
npm run dev
```

The Vercel deployment uses Supabase; local development without Supabase credentials continues to use `data_store.json`.

## Important architecture notes

- The service-role key is read only by the server and must never be prefixed with `VITE_`.
- `data_store.json` is retained as a one-time migration source and local development fallback; Vercel production writes to Supabase.
- This release stores the app's existing domain data as one JSONB document to preserve the current API and UI without a risky rewrite of every screen. For high-concurrency/multi-location workloads, normalize the JSON document into relational tables and use database transactions.
- The Database Connection screen is read-only and automatically checks the server-side Supabase connection. It never asks for a Project URL or anon/publishable key; all credentials are configured once in Vercel environment variables.
- The web app reads `Pro` and `Stock` mirror rows produced by the PC agent and maps them into the electric-store inventory fields. When an existing mapped product is edited in the web app, compatible `Pro` and `Stock` fields are pushed back to `synced_records` with `device_id=ALHASEEB_WEB`; the PC agent will pull those rows on its next cycle. New Access AutoNumber stock rows are not created by the web app; the Access PC remains responsible for assigning those IDs.
- The source sync-agent metadata is for a pharmacy-style Access schema (`Pro`, `Stock`, etc.). The mapping to this electric-store UI is a best-effort field mapping: `Pro_Name`→product name, `Type`→category, `Company`→brand, `Purchase`→cost, `Sale`→sale price, `Re_Order`→minimum stock, and `Stock.Total_Qty`→quantity. Verify that your Access file uses these same table/column meanings before enabling two-way edits.
- Product reorder PDFs are available only to Admins from Current Inventory. Admins can select products; if none are selected, the PDF uses the filtered low-stock products and suggests order quantities.
- User administration is server-side Admin-only. Admins can edit a user's name, role and staff permissions, reset passwords, activate/deactivate accounts and delete users. The environment-managed first Admin cannot be demoted or deleted; at least one active Admin must remain.
- Existing MS Access operations that require a local Access database/desktop connector cannot run inside Vercel serverless functions; the PC sync agent remains responsible for Access connectivity.
