<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Al Haseeb Electric Store

React/Vite electric-store management app with a Vercel API and Supabase persistence.

View your app in AI Studio: https://ai.studio/apps/626262c2-3422-434d-ae00-91648485af4e

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Deploying to Supabase + Vercel

See [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md). Run **both** [`supabase/schema.sql`](./supabase/schema.sql) (the Access mirror table, shared with the PC sync agent) and [`supabase/schema_app.sql`](./supabase/schema_app.sql) (this app's own tables — users, sales, customers, orders, settings) in the Supabase SQL Editor, then configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `ADMIN_FULL_NAME`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in Vercel Environment Variables before deploying. The first successful login with the environment-defined admin credentials automatically provisions the primary Admin account. The in-app database screen only displays connection status; it never asks for a Project URL or anon key. The service-role key is server-only and must never be added to a `VITE_` variable. Supabase is required — there is no local-JSON-file fallback.

If you already have real data from an earlier version of this app, run `npx tsx scripts/migrate-to-supabase-tables.ts` once, after applying `schema_app.sql`, to carry it over.

## Shared PC Access sync

The web app reads Access mirror records from `Pro` and `Stock` in `public.synced_records` — the same table the PC sync agent (`sync_agent2`) writes to. The web app's own data (users, sales, customers, orders, settings) lives in its own dedicated tables from `schema_app.sql`, not in `synced_records` — those tables aren't reachable with the public anon key the way `synced_records` is, so user passwords and sales data are no longer exposed to anyone who extracts the anon key from the app build. Existing mapped product edits are written back to `synced_records` using `device_id = ALHASEEB_WEB`; the PC agent will apply them to Access on its next pull cycle.

The Access-to-inventory mapping is documented in `DEPLOYMENT_GUIDE.md`. Verify that the Access database really uses the uploaded agent's `Pro` and `Stock` table schema before enabling two-way edits.

## Admin-only reorder PDF

Administrators can select products from Current Inventory and download a reorder-list PDF. If no products are selected, the PDF includes filtered low-stock products. Staff do not see the PDF action. The first Admin is provisioned from the Vercel `ADMIN_*` environment variables.
