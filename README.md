<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/626262c2-3422-434d-ae00-91648485af4e

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

---
## Supabase edition
Data now lives in Supabase (see `supabase/schema.sql`), logins are stored in the database, and `sync_agent/` mirrors the
Access `StoreDB` into it. Quick start: `cp .env.example .env` → fill Supabase keys → run `supabase/schema.sql` →
`npm install && npm run dev` → open http://localhost:3000 and create the administrator.
Admin API: `POST /api/users` (add), `PUT /api/users/:id`, `PATCH /api/users/:id/password`, `PATCH /api/users/:id/status`, `DELETE /api/users/:id`.


## Vercel + Supabase deployment (no separate server)

See [VERCEL_SUPABASE_DEPLOYMENT.md](./VERCEL_SUPABASE_DEPLOYMENT.md). Run `supabase/schema.sql`, then configure and run `supabase/first_admin.sql` once to create the first admin. Deploy the website and `/api/*` serverless API together on Vercel.
