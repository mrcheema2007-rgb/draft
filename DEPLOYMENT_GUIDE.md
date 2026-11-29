# Al Haseeb Electric Store — Supabase + Vercel Deployment

This package is a Vite/React frontend on Vercel with an Express API running as a Vercel serverless function (`api/[...all].ts` → `server.ts`).

**Two separate Supabase schemas are used, for two separate purposes:**

- `supabase/schema.sql` creates `public.synced_records`, the generic Access mirror table. This is owned by `sync_agent2` (the PC agent) — it's how the Access database on the shop PC and this web app stay in sync (see `../sync_agent2/README.md`). The web app only reads `Pro`/`Stock` rows from it to build the inventory list, and writes edits back to those same rows so the PC agent picks them up.
- `supabase/schema_app.sql` creates the app's **own** tables (`app_users`, `app_products`, `app_sales`, `app_customers`, `app_suppliers`, `app_purchases`, `app_orders`, `app_sync_logs`, `app_sessions`, `app_store_config`). This is everything that belongs to the web app itself — users, sales, customers, orders, settings.

These used to be the same table: the whole app's state (including every user's password hash) was stored as one JSON blob inside a row of `synced_records`. That table's Row Level Security intentionally gives the **anon key** full read/write access, because the anon key is meant to be shipped inside the public Flutter app build for `sync_agent2`-style direct access. That meant the store's password hashes, sales, and customer balances were sitting in a table readable by anyone who pulled the anon key out of the app. `schema_app.sql` fixes this: its tables have RLS enabled with **no policies at all**, so only the server's service-role key (used exclusively by `server.ts`, never sent to a browser) can touch them.

## 1. Prepare Supabase

1. Open your Supabase project dashboard.
2. Open **SQL Editor** and run `supabase/schema.sql` (if you haven't already, for the sync agent).
3. Run `supabase/schema_app.sql` in the same project — this is new and required.
4. Open **Project Settings → API** and copy the Project URL and the **service_role / secret** key for server-side use only. Never put this key in a `VITE_` variable or frontend code.

## 2. Migrate existing data (only if you were already running this app)

If you already had real data (users, sales, customers) in `data_store.json` or in the old `__al_haseeb_app_state__` row inside `synced_records`, move it into the new tables once:

```bash
npm install
cp .env.example .env   # fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
npx tsx scripts/migrate-to-supabase-tables.ts
```

It's safe to re-run — it only upserts by id, never deletes. Skip this step entirely for a brand-new store; the server seeds reasonable starter data on first run instead.

## 3. Deploy to Vercel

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

## 4. First run

On the first request, the API checks the new `app_store_config` table. If it's empty, it seeds starter data into all the `app_*` tables (or uses whatever you migrated in step 2) and writes it once. From then on, every change is read from and written to those dedicated tables directly — there is no JSON file involved in production.

After deployment, open the site and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD`. On first successful login, the environment-configured account is automatically created as the primary Admin. The primary environment-defined Admin is protected from deletion. Other Admins can create additional Admin accounts and delete another Admin account as long as at least one Admin remains; a user cannot delete their own active account.

## 5. Local development

```bash
npm install
cp .env.example .env
# Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY — required, there is no
# local-file fallback mode anymore.
npm run dev
```

`data_store.json` is no longer read at runtime by `server.ts`. It's kept around only as a migration source for `scripts/migrate-to-supabase-tables.ts`; once you've migrated and confirmed everything works, you can delete it.

## Important architecture notes

- The service-role key is read only by the server and must never be prefixed with `VITE_`.
- Each entity (users, products, sales, customers, suppliers, purchases, orders, sync logs, sessions) has its own Supabase table, with the record's fields stored as a JSONB `data` column rather than individually-typed columns. That keeps this migration focused and low-risk; splitting further into typed columns (and, for orders/sales, normalized line-item tables) is a reasonable follow-up, not something this pass needed to do.
- The three previous `/api/sync/access-db`, `/api/sync/export-access` and `/api/sync/connector-script` endpoints have been removed. They implemented a second, independent HTTP-push sync mechanism against a different, fictional Access schema (a single `Inventory` table) than the one `sync_agent2` actually uses (`Pro`, `Stock`, `Customer`, etc — see `../sync_agent2/schema_metadata.json`). They were dead weight left over from before `sync_agent2` existed. `GET /api/sync/status` remains as read-only reporting, now also showing the last timestamp `sync_agent2` itself wrote to `synced_records`.
- The web app reads `Pro` and `Stock` mirror rows produced by the PC agent and maps them into the electric-store inventory fields. When an existing mapped product is edited in the web app, compatible `Pro` and `Stock` fields are pushed back to `synced_records` with `device_id=ALHASEEB_WEB`; the PC agent will pull those rows on its next cycle. New Access AutoNumber stock rows are not created by the web app; the Access PC remains responsible for assigning those IDs.
- The source sync-agent metadata is for a pharmacy-style Access schema (`Pro`, `Stock`, etc.). The mapping to this electric-store UI is a best-effort field mapping: `Pro_Name`→product name, `Type`→category, `Company`→brand, `Purchase`→cost, `Sale`→sale price, `Re_Order`→minimum stock, and `Stock.Total_Qty`→quantity. Verify that your Access file uses these same table/column meanings before enabling two-way edits.
- Product reorder PDFs are available only to Admins from Current Inventory. Admins can select products; if none are selected, the PDF uses the filtered low-stock products and suggests order quantities.
- User administration is server-side Admin-only. Admins can edit a user's name, role and staff permissions, reset passwords, activate/deactivate accounts and delete users. The environment-managed first Admin cannot be demoted or deleted; at least one active Admin must remain.
- Existing MS Access operations that require a local Access database/desktop connector cannot run inside Vercel serverless functions; the PC sync agent remains responsible for Access connectivity.
