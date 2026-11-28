# Al Haseeb Electric Store — Supabase + Vercel Deployment

This package is configured for a Vite/React frontend on Vercel and an Express API running as a Vercel serverless function. Application records are persisted in Supabase PostgreSQL as JSONB in `public.app_state`.

## 1. Prepare Supabase

1. Open your Supabase project dashboard.
2. Open **SQL Editor** and run the complete script in `supabase/schema.sql`.
3. Open **Project Settings → API** (or **API Keys**).
4. Copy the Project URL and the **service_role / secret** key for server-side use only. Never put this key in a `VITE_` variable or frontend code.

The database table has RLS enabled and no public policies. Only the Vercel server uses the service-role key. Do not share this key or commit it to Git.

## 2. Deploy to Vercel

1. Push this project folder to a GitHub repository (or import the folder into Vercel).
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. In **Project → Settings → Environment Variables**, add these for Production (and Preview if required):
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service-role/secret key
   - `SESSION_SECRET` = a random secret of at least 32 characters
   - Optional `ADMIN_USERNAME` and `ADMIN_PASSWORD` for first admin setup
5. Deploy / Redeploy.

Generate a strong session secret locally with `openssl rand -hex 32`.

## 3. First run and data migration

On the first request, the API checks `public.app_state`. If the row does not exist, it imports the included `data_store.json` file (if present) and inserts it. Otherwise it uses starter data. This is a one-time bootstrap; later changes are saved to Supabase.

After deployment, open the site and sign in. If no admin account exists and `ADMIN_PASSWORD` is blank, use the app's first-admin setup screen. If you set admin credentials, use those values.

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
- The existing optional Supabase connection screen checks a client publishable key; the production data store connection is configured through Vercel server environment variables as described above.
- Existing MS Access sync features that require a local Access database/desktop connector cannot run inside Vercel serverless functions; use the supported external connector/desktop workflow for those operations.
