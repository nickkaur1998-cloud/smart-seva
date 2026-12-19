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
   python -m pip install -r backend/requirements.txt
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

## Deploy the API

The website's existing Render service and the mobile API are separate deployment
concerns. The API must run the Flask app in `backend/` (not just the legacy
root website entry point) and expose these routes:

- `POST /api/auth/login`, `POST /api/auth/signup`, `POST /api/auth/refresh`
- `GET /api/me`
- `GET /api/mobile/page` and `POST /api/mobile/action`
- `GET /api/mobile/seva` and `POST /api/mobile/seva/<id>/signup`
- `GET /health`

For a Render API service, use repository root directory `backend`, build
command `pip install -r requirements.txt`, start command `gunicorn app:app`,
and health-check path `/health`. Configure the backend's Supabase environment
variables in Render's secret environment settings. Then set the resulting
service origin as `EXPO_PUBLIC_API_URL` in the mobile app's local `.env`.

Do not point the mobile app at the website URL unless that exact deployment
also serves the API routes above. Do not commit a real `.env` file.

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
