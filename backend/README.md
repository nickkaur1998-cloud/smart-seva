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
  Returns a session and public user profile.
- `POST /api/auth/signup` — JSON `{ "name", "email", "password",
  "goal_hours" }`. Returns the profile, nullable session, and
  `confirmation_required`.
- `POST /api/auth/refresh` — JSON `{ "refresh_token": "..." }`; returns the
  refreshed session object.
- `GET /api/me` — current profile; requires `Authorization: Bearer <token>`.
- `GET /api/mobile/seva` — seva opportunity array; requires a bearer token.
- `POST /api/mobile/seva/<id>/signup` — submit a signup.
- `GET /api/mobile/page?path=/...` — render an allowlisted legacy page as
  sanitized JSON content and form metadata for the React Native client.
- `POST /api/mobile/action` — dispatch only allowlisted legacy form handlers,
  retaining their original validation and role checks. Seva Bot requests use
  this endpoint as well.
- `GET /health` — Render health check.

`/api/seva` remains the original browser endpoint so existing web sessions keep
working. Mobile clients should use `/api/mobile/seva`.

## Run locally

From the repository root, install the root requirements and run the API entry
point:

```powershell
python -m pip install -r requirements.txt
$env:SMART_SEVA_SKIP_DB_INIT="1"
python -m backend.app
```

For production-like local testing, configure the same Supabase environment
variables used by the website. Remove `SMART_SEVA_SKIP_DB_INIT` only when you
intend to run the startup schema checks/migrations.

## Render: one service, two selectable modes

Keep the Render **Root Directory** blank (repository root) and use this Build
Command in either mode:

```bash
pip install -r requirements.txt
```

Choose the Start Command based on which mode you want:

- Existing website: `gunicorn app:app`
- Website plus mobile API: `gunicorn backend.app:app`

In API mode, the backend entry point imports the original application from
`legacy_python/app.py`, so the browser routes remain registered and the mobile
API routes are added. It also uses the repository's root `static/` directory.
The API mode requires `Flask-Cors`, which is included in the root
`requirements.txt`.

Keep the same Render environment variables in either mode: `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, and a strong `SECRET_KEY`. Preserve
the configured `SMART_SEVA_*_ADMIN_EMAIL` variables. Any Supabase service-role
key must remain server-side and is not needed by the mobile API.

Set the health-check path to `/health` for API mode. Switching Start Command
and redeploying is enough to switch back and forth; no second service or
database is needed. Render will briefly redeploy the service during a switch.

**Database note:** API startup runs the legacy app's `init_db()` schema checks
and safe migrations unless `SMART_SEVA_SKIP_DB_INIT=1` is set. This is the
same startup behavior used by the original app. Do not set the skip variable
in production unless you intentionally want to bypass those checks.
