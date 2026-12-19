# Smart Seva Mobile

Smart Seva's native iOS and Android client, built with Expo and React Native.
It reuses the existing Flask application and Supabase-backed business logic
through the authenticated JSON API in `../backend`.

## Architecture and security

- The React Native app talks only to the Flask API.
- Flask remains responsible for Supabase Auth, Postgres access, permissions,
  validation, waitlists, notifications, and existing legacy actions.
- Supabase database URLs, anon keys, and service-role keys belong on the
  server only. **Never place them in this mobile app or in an
  `EXPO_PUBLIC_*` variable.**
- Access and refresh tokens are stored with Expo SecureStore.
- The mobile client uses bearer-token API routes; the existing browser app
  continues to use its original cookie-authenticated routes.

## Run locally

1. Make sure the Flask API is running. From the repository root:

   ```powershell
   python -m pip install -r requirements.txt
   $env:SMART_SEVA_SKIP_DB_INIT="1"
   python -m backend.app
   ```

   For a fully working local environment, configure the backend's required
   Supabase environment variables as described in `../backend/README.md`.
2. Copy `.env.example` to `.env`.
3. Set `EXPO_PUBLIC_API_URL` to the Flask API origin. Use
   `http://127.0.0.1:5000` for a simulator or web preview on the same
   computer. For a physical phone, use the computer's LAN IP and ensure the
   phone and computer are on the same network.
4. Install dependencies and start Expo:

   ```powershell
   npm ci
   npx expo install --fix
   npx expo start
   ```

5. Open the project in Expo Go and scan the development QR code.

## Switch the existing Render service between website and mobile API

You do **not** need a second Render service, and you should leave **Root
Directory** blank (the repository root) in Render for both modes.

Keep the Build Command as:

```bash
pip install -r requirements.txt
```

Change only the **Start Command**:

- Website mode: `gunicorn app:app`
- Mobile API mode: `gunicorn backend.app:app`

The API mode serves the existing browser routes as well as the mobile JSON
routes. It imports the original application from `legacy_python/app.py` and
uses the same root `static/` assets and Supabase database. The existing
website should therefore continue to serve its browser pages while the API
routes become available. The mobile app should use the same Render service
origin in `EXPO_PUBLIC_API_URL`.

Keep the Render health-check path as `/health` in API mode. Set the same
server-side environment variables already used by the website, including
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, and a strong
`SECRET_KEY`. Preserve any configured Smart Seva admin email variables so
admin roles remain assigned. Never put server secrets in the mobile app.

To switch back, change the Start Command to `gunicorn app:app` and redeploy.
A change of Start Command triggers a new deployment, so the service may be
briefly unavailable while Render deploys. Do not change Root Directory to
`backend` for this single-service setup.

Before switching the live service, test API mode on the feature branch or a
temporary preview if available. The backend startup runs the existing database
schema checks/migrations unless `SMART_SEVA_SKIP_DB_INIT=1` is set; do not set
that variable in production unless you intentionally want to skip those checks.

Do not commit a real `.env` file.

## Current native app coverage

The app has role-aware navigation for students and the central, Seva, Paath,
Pantry, and Events administrators. It includes account creation and sign-in,
secure session persistence and refresh, dashboard and legacy-page rendering,
Seva Bot, QR code, calendar, community impact, profile, notifications,
accessibility text sizing, Punjabi phrase translation, and form submission
through the allowlisted Flask action bridge.

The native page renderer intentionally ignores executable HTML and scripts.
Some web-only interactions and pixel-level browser styling need native
equivalents; run through every role and workflow on iOS and Android before
treating feature parity as complete.

## Quality checks

From `mobile/` run:

```powershell
npm ci
npx tsc --noEmit
npx expo lint
```
