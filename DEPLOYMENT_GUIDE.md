# Al Haseeb Electric Store — Cross-Platform Deployment & Build Guide

This project consists of **one shared Node.js/Express backend + database** (`server.ts` + **Supabase Postgres**) powering both:
1. **Responsive Web & PWA Frontend** (`src/` — Desktop, Laptop, Tablet, Mobile Browsers: Chrome, Edge, Firefox, Safari)
2. **Flutter Multi-Platform App** (`flutter_app/` — Flutter Web, Android APK, and iOS)

All platforms authenticate against the exact same `/api/auth/*` endpoints and read/write the exact same orders, users, inventory, sales, and khata records.

---

## 0. Supabase (one time)
1. Create a project at supabase.com.
2. SQL Editor -> paste all of `supabase/schema.sql` -> Run.
3. Project Settings -> API: copy the Project URL and the **service_role** key into `.env` (server + sync agent only).
4. Start the server, open the site, create the Administrator, then use **Users** to add staff.
5. Run the sync agent (`sync_agent/README.md`) to load your Access data.

## 1. Backend Deployment (`server.ts`)

1. Set environment variables on your host (Cloud Run, Render, Railway, or VPS behind HTTPS reverse proxy):
   - `NODE_ENV=production`
   - `PORT=3000` (or platform-assigned port)
   - `SESSION_SECRET=<generate a strong random 64-char hex string>`
   - `ALLOWED_ORIGINS=https://your-web-domain.com,https://your-app.web.app` (required if hosting Flutter Web or static React frontend on a separate domain)
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (see `.env.example`) - **required**
   - No default admin: the first visitor creates the Administrator on the setup screen
2. Build & start:
   ```bash
   npm install
   npm run build
   NODE_ENV=production npx tsx server.ts
   ```
3. Health check endpoint: `GET https://your-backend-domain.com/api/health`

---

## 2. Web Production Build (React + Vite PWA)

### Same-Origin Hosting (Served directly by Express `server.ts`)
```bash
npm run build
NODE_ENV=production npx tsx server.ts
```

### Separate Static Hosting (Firebase Hosting, Vercel, Netlify, Cloudflare Pages)
1. Build with your HTTPS backend URL:
   ```bash
   VITE_API_BASE_URL=https://your-backend-domain.com npm run build
   ```
2. Deploy the `dist/` folder to your hosting provider.
3. Add the hosted domain to `ALLOWED_ORIGINS` on your backend server.

---

## 3. Flutter Web, Android APK & iOS Builds (`flutter_app/`)

Inside `flutter_app/`:

```bash
cd flutter_app
flutter pub get
```

### Enable & Run Flutter Web Locally
```bash
flutter create --platforms=web,android,ios .
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000
```

### Flutter Web Production Build
```bash
flutter build web --release --dart-define=API_BASE_URL=https://your-backend-domain.com
```
Deploy `flutter_app/build/web/` to Firebase Hosting (`firebase deploy`), Netlify, Vercel, or Cloudflare Pages, and add that HTTPS URL to `ALLOWED_ORIGINS` on your backend.

### Flutter Android APK Build
```bash
flutter build apk --release --dart-define=API_BASE_URL=https://your-backend-domain.com
```
Output APK: `flutter_app/build/outputs/flutter-apk/app-release.apk`

### Flutter iOS Build (macOS + Xcode required)
```bash
flutter build ios --release --dart-define=API_BASE_URL=https://your-backend-domain.com
```
Open `flutter_app/ios/Runner.xcworkspace` in Xcode to archive and distribute via TestFlight / App Store.
