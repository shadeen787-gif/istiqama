# Istiqamah — Web App

React + TypeScript + Vite posture-awareness app. Authentication and user roles use **Supabase** (Auth + a `profiles` table with Row Level Security); settings and session history are still stored in `localStorage`, and live posture detection runs entirely in the browser via MediaPipe.

## Supabase setup (required for login)

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run `supabase/01_schema_and_rls.sql` (creates `profiles`, the signup trigger and RLS policies).
3. **Authentication → Users → Add user** (tick *Auto Confirm User*), then run `supabase/02_first_admin.sql` with that email to make the first admin. Admins are never created from the app.
4. **Authentication → URL Configuration**: set *Site URL* to your app URL and add `<your-app-url>/reset-password` and `<your-app-url>/login` to *Redirect URLs* (also `http://localhost:5173/**` for local dev).
5. Copy `.env.example` to `.env` and fill in the project URL and anon key (Project Settings → API). On Railway add the same two variables — they are read at **build** time.

## Run locally

```bash
npm install
npm run dev
```

## Build & run a production server locally

```bash
npm install
npm run build     # produces dist/
npm start         # serves dist/ on http://localhost:3000 ($PORT if set)
```

`server.js` is a small, dependency-free static file server that also falls back to `index.html` for client-side routes (e.g. `/login`, `/admin/users`) so deep links and page refreshes work correctly.

## Deploy

### GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin <your-empty-github-repo-url>
git push -u origin main
```

### Railway
1. On [railway.app](https://railway.app), create a new project → **Deploy from GitHub repo** → pick this repo.
2. Railway (Nixpacks) detects Node from `package.json`, runs `npm install`, then automatically runs `npm run build` (a build script is present) and `npm start`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as service variables (they must exist at build time). The server reads the `PORT` Railway provides automatically.
4. Once deployed, open the generated `*.up.railway.app` domain (or attach a custom domain from the service's **Settings → Domains**).

## Notes on this build
- Auth and roles are real (Supabase). Admin-dashboard data comes from the `sessions` / `events` / `exercise_completions` tables (`supabase/03_admin_data.sql`).
- Intervention rules (`app_rules`) and exercises (`exercises`, incl. optional custom images in the `exercise-images` storage bucket) live in Supabase (`supabase/04_rules_exercises.sql`). Run the SQL files in order: 01 → 02 → 03 → 04. The Admin "Settings" page and the user's own sound/sensitivity settings are still browser-local.
- The posture-detection engine (`src/hooks/usePostureDetection.ts`) needs camera permission and loads the MediaPipe model from a CDN at runtime — both require the site to be served over HTTPS in production (Railway's `*.up.railway.app` domains are HTTPS by default).
- **المراقبة الذكية (الخطوة ٥):** تحليل الوضعية وحالات أخضر/أصفر/أحمر في `src/lib/postureAnalysis.ts` (منطق نقي مختبَر)، والتوصيات في `src/lib/recommendations.ts`، وإشعارات سطح المكتب في `src/lib/notifications.ts` مع `public/sw.js`. التفاصيل والحدود في `docs/POSTURE_MONITORING.md`. لا يحتاج SQL جديد.
- صور التمارين الأساسية الثمانية صارت رسومًا متحركة GIF (`src/assets/exercises/*.gif`) توضح طريقة كل حركة. الأدمن يقدر يرفع GIF للتمرين المخصص بعد تشغيل `supabase/05_allow_gif.sql` (اختياري).
- **اللغة والشعار:** الإعدادات ← اللغة (عربي/English) تغيّر الواجهة والإشعارات (التفاصيل في `docs/LANGUAGES.md`). الشعار الجديد في `src/assets/logo.png` (خلفية شفافة)، وأيقونة التبويب `public/favicon.png`، وأيقونة الإشعارات `public/notification-icon.png`.
