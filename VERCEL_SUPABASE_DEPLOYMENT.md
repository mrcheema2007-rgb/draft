# Al Haseeb Electric Store — Vercel + Supabase (no separate server)

This build deploys the React/Vite website to Vercel and exposes the existing Express API as a **Vercel Node.js Serverless Function** at `/api/*`. There is no separately hosted Express server and no Supabase Edge Function.

## 1. Supabase SQL setup

1. Open Supabase project `ysogffovxmhjluznfozy`.
2. Open **SQL Editor**.
3. Run `supabase/schema.sql` first. This creates the store tables, including `users`, `app_sessions`, inventory, sales, orders and sync tables.
4. Open `supabase/first_admin.sql` and replace `admin`, `Store Administrator`, and the placeholder password with your own values.
5. Run `supabase/first_admin.sql` once. It refuses to create a second bootstrap admin if an admin already exists.
6. Sign in to the website using the username and password you set in that SQL.

The password is stored as a bcrypt-compatible hash using PostgreSQL `pgcrypto`. Do not share the SQL query containing your password; remove the saved query after setup if desired.

## 2. Vercel environment variables

In Vercel → Project → Settings → Environment Variables, add these for **Production, Preview and Development** as appropriate:

- `SUPABASE_URL` = `https://ysogffovxmhjluznfozy.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` = the `service_role` secret from this same Supabase project
- `SESSION_SECRET` = a long random secret (at least 32 random bytes)
- `NODE_ENV` = `production`
- `ALLOWED_ORIGINS` = `https://draft-xi-ten.vercel.app`

Important: `SUPABASE_SERVICE_ROLE_KEY` is used only by the Vercel serverless function. Never create a `VITE_SUPABASE_SERVICE_ROLE_KEY` variable and never put the service-role key in frontend code, Git, or the Windows sync agent's distributable config.

No `VITE_API_BASE_URL` is needed because the frontend and `/api/*` functions share the same Vercel domain.

## 3. Deploy

1. Commit/push this project to the Git repository connected to Vercel, or import the project ZIP into a repository.
2. Set Vercel's Root Directory to the folder containing `package.json`.
3. Framework preset: **Vite** (or Other); Build Command: `npm run build`; Output Directory: `dist`.
4. Deploy, then redeploy after adding/changing environment variables.
5. Test `https://YOUR-VERCEL-DOMAIN/api/health`. It should return JSON with `ok: true`.
6. Sign in with the first admin account.
7. Use Admin → User Management → Add User to create staff accounts. The app uses its existing username/password login and bcrypt password hashes.

## 4. Windows Access sync agent

The Python sync agent remains separate from the web hosting process and runs on the Windows computer that has the `.accdb` file. Configure `sync_agent/.env` using `sync_agent/.env.example`, then run `sync_agent/run_windows.bat`. Use the same Supabase project URL and a server-side secret appropriate to the sync agent. Do not expose the service-role key in the browser.

## 5. Security and architecture

- Browser calls same-origin `/api/*` endpoints.
- Vercel runs the Node API function; no always-on server is required.
- Supabase stores the app's data and login/session records.
- Passwords are bcrypt hashed by the API; the SQL bootstrap uses PostgreSQL bcrypt (`pgcrypto`).
- Admin-only routes enforce role checks on the server.
- The browser receives only a signed session token and sanitized user profile.

## 6. Important limitations

Vercel Functions are stateless and can run concurrently. The app's in-process write lock protects requests within one warm function instance, but is not a global database transaction lock across all concurrent Vercel instances. For heavy simultaneous writes, inventory and sales mutation endpoints should eventually be moved to Postgres RPC transactions. For a small single-store deployment, test stock/sales operations carefully after deployment.
