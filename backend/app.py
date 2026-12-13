import json
import logging
import os
import re
import threading
import time
from collections import defaultdict, deque
from datetime import date, time as datetime_time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from flask import Flask, jsonify, request
from psycopg import Error as PsycopgError, connect
from psycopg.rows import dict_row
from werkzeug.middleware.proxy_fix import ProxyFix

if __package__:
    from .smart_seva_validation import finite_number
else:
    from smart_seva_validation import finite_number


def load_local_env():
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if not os.path.exists(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as env_file:
        for raw_line in env_file:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            os.environ.setdefault(key.strip(), value)


load_local_env()

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_KEY = os.environ.get(
    "SUPABASE_ANON_KEY", os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")
).strip()
SUPABASE_DB_URL = os.environ.get("SUPABASE_DB_URL", "").strip()
for suffix in ("/rest/v1", "/auth/v1"):
    if SUPABASE_URL.endswith(suffix):
        SUPABASE_URL = SUPABASE_URL[: -len(suffix)]
        break

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024
app.config["JSON_SORT_KEYS"] = False
if os.environ.get("RENDER"):
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

_rate_limit_hits = defaultdict(deque)
_rate_limit_lock = threading.Lock()
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class InvalidCredentials(Exception):
    pass


class InvalidToken(Exception):
    pass


class ServiceUnavailable(Exception):
    pass


def _supabase_json_request(endpoint, *, method, payload=None, access_token=None):
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise ServiceUnavailable("Supabase Auth is not configured.")

    headers = {
        "apikey": SUPABASE_KEY,
        "Accept": "application/json",
    }
    if payload is not None:
        headers["Content-Type"] = "application/json"
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    auth_request = Request(
        f"{SUPABASE_URL}/auth/v1/{endpoint}",
        data=body,
        method=method,
        headers=headers,
    )

    try:
        with urlopen(auth_request, timeout=15) as response:
            content = response.read().decode("utf-8")
    except HTTPError as error:
        try:
            details = json.loads(error.read().decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            details = {}
        if error.code in (400, 401, 403):
            raise InvalidCredentials from error
        message = details.get("msg") or details.get("message") or "Supabase Auth is unavailable."
        raise ServiceUnavailable(message) from error
    except (URLError, TimeoutError) as error:
        raise ServiceUnavailable("Could not reach Supabase Auth.") from error

    try:
        return json.loads(content) if content else {}
    except json.JSONDecodeError as error:
        raise ServiceUnavailable("Supabase Auth returned an invalid response.") from error


def supabase_password_login(email, password):
    return _supabase_json_request(
        "token?grant_type=password",
        method="POST",
        payload={"email": email, "password": password},
    )


def supabase_refresh_session(refresh_token):
    return _supabase_json_request(
        "token?grant_type=refresh_token",
        method="POST",
        payload={"refresh_token": refresh_token},
    )


def supabase_user(access_token):
    try:
        user = _supabase_json_request(
            "user",
            method="GET",
            access_token=access_token,
        )
    except InvalidCredentials as error:
        raise InvalidToken from error
    if not isinstance(user, dict) or not user.get("id"):
        raise InvalidToken
    return user


def get_db():
    if not SUPABASE_DB_URL:
        raise ServiceUnavailable("Supabase database is not configured.")
    try:
        return connect(
            SUPABASE_DB_URL,
            row_factory=dict_row,
            connect_timeout=15,
            prepare_threshold=None,
        )
    except PsycopgError as error:
        raise ServiceUnavailable("Could not connect to the Smart Seva database.") from error


def rate_limited(bucket, key, limit, window_seconds):
    now = time.monotonic()
    cutoff = now - window_seconds
    bucket_key = (bucket, key)
    with _rate_limit_lock:
        hits = _rate_limit_hits[bucket_key]
        while hits and hits[0] <= cutoff:
            hits.popleft()
        if len(hits) >= limit:
            return True
        hits.append(now)
        if len(_rate_limit_hits) > 10000:
            for stale_key, stale_hits in list(_rate_limit_hits.items()):
                if not stale_hits or stale_hits[-1] <= cutoff:
                    _rate_limit_hits.pop(stale_key, None)
        return False


def require_json_object():
    if not request.is_json:
        return None, (jsonify(error="Content-Type must be application/json."), 415)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify(error="A JSON object is required."), 400)
    return data, None


def public_user(user):
    return {
        "id": str(user["id"]),
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
    }


def public_session(session_data):
    if not isinstance(session_data, dict):
        raise ServiceUnavailable("Supabase Auth returned an invalid session.")
    access_token = session_data.get("access_token")
    refresh_token = session_data.get("refresh_token")
    if not isinstance(access_token, str) or not access_token:
        raise ServiceUnavailable("Supabase Auth returned an invalid access token.")
    if not isinstance(refresh_token, str) or not refresh_token:
        raise ServiceUnavailable("Supabase Auth returned an invalid refresh token.")
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_in": session_data.get("expires_in"),
        "token_type": session_data.get("token_type"),
    }


def _get_or_create_profile(auth_user, email):
    user_id = auth_user.get("id")
    if not user_id:
        raise InvalidCredentials

    db = get_db()
    try:
        user = db.execute(
            "SELECT id, name, email, role FROM public.users WHERE id = %s",
            (user_id,),
        ).fetchone()
        if not user:
            metadata = auth_user.get("user_metadata") or {}
            name = str(metadata.get("name") or email.split("@", 1)[0]).strip()[:100]
            try:
                goal_hours = finite_number(
                    metadata.get("goal_hours") or 40,
                    minimum=1,
                    maximum=10000,
                    field="Seva goal",
                )
            except ValueError:
                goal_hours = 40
            db.execute(
                """
                INSERT INTO public.users (id, name, email, role, goal_hours)
                VALUES (%s, %s, %s, 'student', %s)
                ON CONFLICT (id) DO NOTHING
                """,
                (user_id, name, email, goal_hours),
            )
            db.commit()
            user = db.execute(
                "SELECT id, name, email, role FROM public.users WHERE id = %s",
                (user_id,),
            ).fetchone()
        if not user:
            raise ServiceUnavailable("The Supabase account has no Smart Seva profile.")
        return user
    except PsycopgError as error:
        db.rollback()
        raise ServiceUnavailable("Could not load the Smart Seva profile.") from error
    finally:
        db.close()


def bearer_user():
    authorization = request.headers.get("Authorization", "")
    scheme, separator, token = authorization.partition(" ")
    if not separator or scheme.lower() != "bearer" or not token.strip():
        raise InvalidToken
    auth_user = supabase_user(token.strip())
    email = str(auth_user.get("email") or "").strip().lower()
    if not email:
        raise InvalidToken
    return _get_or_create_profile(auth_user, email)


def json_seva_row(item):
    seva_date = item["date"]
    start_time = item["start_time"]
    end_time = item["end_time"]
    return {
        "id": item["id"],
        "title": item["title"],
        "description": item["description"],
        "location": item["location"],
        "date": seva_date.isoformat() if isinstance(seva_date, date) else str(seva_date),
        "start_time": start_time.strftime("%H:%M") if isinstance(start_time, datetime_time) else str(start_time)[:5],
        "end_time": end_time.strftime("%H:%M") if isinstance(end_time, datetime_time) else str(end_time)[:5],
        "signed_up": bool(item["signed_up"]),
        "signup_count": int(item["signup_count"] or 0),
        "max_volunteers": int(item["max_volunteers"] or 0),
    }


@app.after_request
def add_security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify(error="Request body is too large."), 413


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.post("/api/auth/login")
def login():
    data, error_response = require_json_object()
    if error_response:
        return error_response

    email = data.get("email")
    password = data.get("password")
    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify(error="Email and password are required."), 400
    email = email.strip().lower()
    if len(email) > 255 or not EMAIL_PATTERN.fullmatch(email):
        return jsonify(error="Enter a valid email address."), 400
    if not password or len(password) > 128:
        return jsonify(error="Password must be between 1 and 128 characters."), 400

    client_ip = request.remote_addr or "unknown"
    if (
        rate_limited("login-ip", client_ip, 20, 900)
        or rate_limited("login-email", email, 8, 900)
    ):
        return jsonify(error="Too many sign-in attempts. Try again in 15 minutes."), 429

    try:
        session_data = supabase_password_login(email, password)
        auth_user = session_data.get("user") or {}
        user = _get_or_create_profile(auth_user, email)
    except InvalidCredentials:
        return jsonify(error="Incorrect email or password."), 401
    except ServiceUnavailable as error:
        app.logger.error("Mobile login unavailable: %s", error)
        return jsonify(error="Sign-in is temporarily unavailable."), 503

    try:
        session_response = public_session(session_data)
    except ServiceUnavailable as error:
        app.logger.error("Mobile login unavailable: %s", error)
        return jsonify(error="Sign-in is temporarily unavailable."), 503
    return jsonify(session=session_response, user=public_user(user))


@app.post("/api/auth/refresh")
def refresh():
    data, error_response = require_json_object()
    if error_response:
        return error_response
    refresh_token = data.get("refresh_token")
    if not isinstance(refresh_token, str) or not refresh_token.strip():
        return jsonify(error="A refresh token is required."), 400
    if len(refresh_token) > 4096:
        return jsonify(error="Invalid refresh token."), 400

    try:
        session_data = supabase_refresh_session(refresh_token.strip())
    except InvalidCredentials:
        return jsonify(error="Your session expired. Please sign in again."), 401
    except ServiceUnavailable as error:
        app.logger.error("Mobile token refresh unavailable: %s", error)
        return jsonify(error="Session refresh is temporarily unavailable."), 503

    try:
        session_response = public_session(session_data)
    except ServiceUnavailable as error:
        app.logger.error("Mobile token refresh unavailable: %s", error)
        return jsonify(error="Session refresh is temporarily unavailable."), 503
    return jsonify(session=session_response)


@app.get("/api/me")
def me():
    try:
        user = bearer_user()
    except InvalidToken:
        return jsonify(error="A valid sign-in is required."), 401
    except ServiceUnavailable as error:
        app.logger.error("Mobile profile unavailable: %s", error)
        return jsonify(error="Profile is temporarily unavailable."), 503
    return jsonify(user=public_user(user))


@app.get("/api/seva")
def seva_list():
    try:
        user = bearer_user()
    except InvalidToken:
        return jsonify(error="A valid sign-in is required."), 401
    except ServiceUnavailable as error:
        app.logger.error("Mobile authentication unavailable: %s", error)
        return jsonify(error="Authentication is temporarily unavailable."), 503

    try:
        db = get_db()
    except ServiceUnavailable as error:
        app.logger.error("Mobile seva database unavailable: %s", error)
        return jsonify(error="Seva opportunities are temporarily unavailable."), 503

    try:
        opportunities = db.execute(
            """
            SELECT seva.id, seva.title, seva.description, seva.location, seva.date,
                   seva.start_time, seva.end_time, seva.max_volunteers,
                   (SELECT COUNT(*) FROM signups s2
                    WHERE s2.seva_id = seva.id AND s2.status != 'rejected') AS signup_count,
                   EXISTS(
                       SELECT 1 FROM signups
                       WHERE signups.seva_id = seva.id AND signups.user_id = %s
                   ) AS signed_up
            FROM seva
            ORDER BY seva.date ASC, seva.start_time ASC
            """,
            (user["id"],),
        ).fetchall()
    except PsycopgError as error:
        app.logger.error("Mobile seva list unavailable: %s", error)
        return jsonify(error="Seva opportunities are temporarily unavailable."), 503
    finally:
        db.close()
    return jsonify([json_seva_row(item) for item in opportunities])


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")))
