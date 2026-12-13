# Smart Seva API

This Flask API reuses the existing Supabase Auth and seva data model for the
React Native client. It exposes:

- `GET /health` — Render health check
- `POST /api/auth/login` — email/password sign-in; returns an access token,
  refresh token, and public user profile
- `POST /api/auth/refresh` — refreshes a Supabase session
- `GET /api/me` — current profile (Bearer token required)
- `GET /api/seva` — seva opportunities (Bearer token required)

## Run locally

1. Copy `.env.example` to `.env` and set the Supabase project URL, anon or
   publishable key, and PostgreSQL connection string. Never put a service-role
   key in the mobile app or expose it to clients.
2. From this directory, install dependencies and run:

   ```powershell
   python -m pip install -r requirements.txt
   python -m gunicorn app:app
   ```

The local API listens on `http://127.0.0.1:8000` with Gunicorn. For a physical
phone, use the computer's LAN IP in the mobile app's `EXPO_PUBLIC_API_URL`.

## Deploy on Render

Create a Python web service with **Root Directory** `backend`, **Build Command**
`pip install -r requirements.txt`, and **Start Command** `gunicorn app:app`.
Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_DB_URL` as Render
environment variables. Set `/health` as the health check path.
