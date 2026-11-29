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

See [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md). Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor, then configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `ADMIN_FULL_NAME`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in Vercel Environment Variables before deploying. The first successful login with the environment-defined admin credentials automatically provisions the primary Admin account. The in-app database screen only displays connection status; it never asks for a Project URL or anon key. The service-role key is server-only and must never be added to a `VITE_` variable.


## Shared PC Access sync

The web app uses the same `public.synced_records` table as the uploaded PC sync agent. The app stores its own application state in the reserved `table_name = __al_haseeb_app_state__` row and reads Access mirror records from `Pro` and `Stock`. Existing mapped product edits are written back using `device_id = ALHASEEB_WEB`; the PC agent will apply them to Access on its next pull cycle.

The Access-to-inventory mapping is documented in `DEPLOYMENT_GUIDE.md`. Verify that the Access database really uses the uploaded agent's `Pro` and `Stock` table schema before enabling two-way edits.

## Admin-only reorder PDF

Administrators can select products from Current Inventory and download a reorder-list PDF. If no products are selected, the PDF includes filtered low-stock products. Staff do not see the PDF action. The first Admin is provisioned from the Vercel `ADMIN_*` environment variables.

## Supabase API

See [`docs/API.md`](./docs/API.md) for the full API guide (generic Access-table API, `/api/access/*` business endpoints, Flutter aliases, sync diagnostics), plus `docs/openapi.json`, a Postman collection and `docs/api.http`.
