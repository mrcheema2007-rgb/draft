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

## Deploying to Supabase + Vercel

See [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md). Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor, then configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SESSION_SECRET` in Vercel Environment Variables before deploying. The service-role key is server-only and must never be added to a `VITE_` variable.
