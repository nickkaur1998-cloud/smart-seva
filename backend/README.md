# Smart Seva Flask app and mobile API

`backend/app.py` loads the original Flask application from `legacy_python/app.py`
and serves its existing browser routes and root `static/` assets. The legacy
Python files are not copied, rewritten, or patched. Their Supabase Auth,
Postgres, input validation, and seva helpers are reused by the mobile JSON API.

## Routes

The original browser routes remain registered, including `/`, `/login`,
`/register`, `/seva`, `/signup/<id>`, and the existing cookie-authenticated
`/api/seva`.

The mobile app uses these bearer-token JSON routes:

- `POST /api/auth/login` — JSON `{ "email": "...", "password": "..." }`.
  Returns `{ "session": { "access_token", "refresh_token", "expires_in",
  "token_type" }, "user": { "id", "name", "email", "role" } }`.
- `POST /api/auth/signup` — JSON `{ "name", "email", "password",
  "goal_hours" }`. Returns the same profile plus `session` (nullable) and
  `confirmation_required`.
- `POST /api/auth/refresh` — JSON `{ "refresh_token": "..." }`; returns the
  refreshed session object.
- `GET /api/me` — current profile; requires `Authorization: Bearer <token>`.
- `GET /api/mobile/seva` — seva opportunity array; requires a bearer token.
- `POST /api/mobile/seva/<id>/signup` — submit a signup; returns
  `{ "signup": { "id", "seva_id", "status" } }`, where status is `pending` or
  `waiting`.
- `GET /api/mobile/page?path=/...` — render an allowlisted legacy page as
  sanitized JSON content and form metadata for the React Native client.
- `POST /api/mobile/action` — JSON `{ "action": "/legacy/action",
  "fields": { ... } }`; dispatches only allowlisted legacy form handlers, which
  retain their original validation and role checks. Seva Bot requests use this
  endpoint as well.
- `GET /health` — Render health check.

`/api/seva` remains the original browser endpoint so existing web sessions keep
working. Mobile clients should use `/api/mobile/seva`.

## Run locally

1. Copy `.env.example` to `.env` and set `SUPABASE_URL`,
   `SUPABASE_ANON_KEY`, and `SUPABASE_DB_URL`.
2. From this directory, install dependencies and run:

   ```powershell
   python -m pip install -r requirements.txt
   python -m gunicorn app:app
   ```

The API listens on `http://127.0.0.1:8000`. Configure
`MOBILE_CORS_ORIGINS` as a comma-separated origin allowlist when browser-based
clients need cross-origin access. Its default `*` is suitable for native
React Native requests, which do not enforce browser CORS.

## Deploy on Render

Create a Python web service with **Root Directory** `backend`, **Build Command**
`pip install -r requirements.txt`, **Start Command** `gunicorn app:app`, and
health check path `/health`. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_DB_URL` as Render environment variables. Keep any Supabase
service-role key server-side only; it is not needed by the mobile API.
