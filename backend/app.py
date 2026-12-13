import ast
import importlib.util
import json
import os
import re
import sys
from datetime import date, time as datetime_time
from pathlib import Path
from types import ModuleType
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from flask import jsonify, request
from flask_cors import CORS
from psycopg import Error as PsycopgError


ROOT_DIR = Path(__file__).resolve().parent.parent
LEGACY_DIR = ROOT_DIR / "legacy_python"
LEGACY_APP_PATH = LEGACY_DIR / "app.py"
STATIC_DIR = ROOT_DIR / "static"
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def load_local_env():
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.exists():
        return
    with env_path.open(encoding="utf-8") as env_file:
        for raw_line in env_file:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            os.environ.setdefault(key.strip(), value)


def import_legacy_app():
    if not LEGACY_APP_PATH.is_file():
        raise RuntimeError(f"Original Flask app was not found at {LEGACY_APP_PATH}.")
    legacy_path = str(LEGACY_DIR)
    if not sys.path or sys.path[0] != legacy_path:
        if legacy_path in sys.path:
            sys.path.remove(legacy_path)
        sys.path.insert(0, legacy_path)

    spec = importlib.util.spec_from_file_location("smart_seva_legacy_app", LEGACY_APP_PATH)
    if spec is None:
        raise RuntimeError("Could not load the original Flask application.")

    module = ModuleType(spec.name)
    module.__file__ = str(LEGACY_APP_PATH)
    module.__package__ = ""
    module.__spec__ = spec
    sys.modules[spec.name] = module

    source = LEGACY_APP_PATH.read_text(encoding="utf-8")
    syntax_tree = ast.parse(source, filename=str(LEGACY_APP_PATH))
    startup_call_removed = False
    for statement in syntax_tree.body:
        if (
            isinstance(statement, ast.Expr)
            and isinstance(statement.value, ast.Call)
            and isinstance(statement.value.func, ast.Name)
            and statement.value.func.id == "init_db"
            and not statement.value.args
            and not statement.value.keywords
        ):
            syntax_tree.body.remove(statement)
            startup_call_removed = True
            break
    if not startup_call_removed:
        raise RuntimeError("Could not locate the legacy startup database check.")

    write_bytecode = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        exec(
            compile(ast.fix_missing_locations(syntax_tree), str(LEGACY_APP_PATH), "exec"),
            module.__dict__,
        )
    finally:
        sys.dont_write_bytecode = write_bytecode
    if not os.environ.get("SMART_SEVA_SKIP_DB_INIT"):
        module.init_db()

    module.app.static_folder = str(STATIC_DIR)
    module.app.static_url_path = "/static"
    return module


load_local_env()
legacy = import_legacy_app()
app = legacy.app
for _legacy_name, _legacy_value in vars(legacy).items():
    if not _legacy_name.startswith("__") and _legacy_name not in globals():
        globals()[_legacy_name] = _legacy_value

cors_origins = [
    origin.strip()
    for origin in os.environ.get("MOBILE_CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
CORS(
    app,
    resources={r"/api/*": {"origins": cors_origins}},
    allow_headers=["Authorization", "Content-Type"],
    methods=["GET", "POST", "OPTIONS"],
    supports_credentials=False,
)


def json_object():
    if not request.is_json:
        return None, (jsonify(error="Content-Type must be application/json."), 415)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify(error="A JSON object is required."), 400)
    return data, None


def public_user(user):
    email = str(user.get("email") or "")
    return {
        "id": str(user["id"]),
        "name": str(user.get("name") or email.split("@", 1)[0]),
        "email": email,
        "role": str(user.get("role") or "student"),
    }


def public_session(auth_response):
    if not isinstance(auth_response, dict):
        return None
    access_token = auth_response.get("access_token")
    refresh_token = auth_response.get("refresh_token")
    if not isinstance(access_token, str) or not access_token:
        return None
    if not isinstance(refresh_token, str) or not refresh_token:
        return None
    expires_in = auth_response.get("expires_in")
    if not isinstance(expires_in, (int, float)) or isinstance(expires_in, bool):
        expires_in = None
    token_type = auth_response.get("token_type")
    if not isinstance(token_type, str):
        token_type = None
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_in": expires_in,
        "token_type": token_type,
    }


def user_profile(auth_user, email, *, create_if_missing=True, goal_hours=40):
    user_id = auth_user.get("id")
    if not user_id:
        raise ValueError("Supabase did not return a user.")

    db = legacy.get_db()
    try:
        user = db.execute(
            "SELECT id, name, email, role FROM public.users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if user or not create_if_missing:
            return user

        metadata = auth_user.get("user_metadata") or {}
        name = legacy.clean(metadata.get("name") or email.split("@", 1)[0], 100)
        try:
            goal = legacy.finite_number(
                metadata.get("goal_hours", goal_hours) or goal_hours,
                minimum=1,
                maximum=10000,
                field="Seva goal",
            )
        except ValueError:
            goal = goal_hours
        db.execute(
            """
            INSERT INTO public.users (id, name, email, role, goal_hours)
            VALUES (?, ?, ?, 'student', ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (user_id, name, email, goal),
        )
        db.commit()
        return db.execute(
            "SELECT id, name, email, role FROM public.users WHERE id = ?",
            (user_id,),
        ).fetchone()
    except PsycopgError:
        db.rollback()
        raise
    finally:
        db.close()


def get_bearer_profile():
    authorization = request.headers.get("Authorization", "")
    scheme, separator, token = authorization.partition(" ")
    if (
        not separator
        or scheme.lower() != "bearer"
        or not token.strip()
        or len(token) > 8192
    ):
        return None, (jsonify(error="A valid sign-in is required."), 401)

    if not legacy.SUPABASE_URL or not legacy.SUPABASE_KEY:
        return None, (jsonify(error="Authentication is temporarily unavailable."), 503)

    auth_request = Request(
        f"{legacy.SUPABASE_URL}/auth/v1/user",
        method="GET",
        headers={
            "apikey": legacy.SUPABASE_KEY,
            "Authorization": f"Bearer {token.strip()}",
            "Accept": "application/json",
        },
    )
    try:
        with urlopen(auth_request, timeout=15) as response:
            auth_user = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        if error.code in (400, 401, 403):
            return None, (jsonify(error="Your session is invalid or expired."), 401)
        app.logger.error("Mobile token validation failed with status %s.", error.code)
        return None, (jsonify(error="Authentication is temporarily unavailable."), 503)
    except (URLError, TimeoutError, UnicodeDecodeError, json.JSONDecodeError) as error:
        app.logger.error("Mobile token validation failed: %s", type(error).__name__)
        return None, (jsonify(error="Authentication is temporarily unavailable."), 503)

    if not isinstance(auth_user, dict) or not auth_user.get("id"):
        return None, (jsonify(error="Your session is invalid or expired."), 401)
    email = str(auth_user.get("email") or "").strip().lower()
    if not email:
        return None, (jsonify(error="Your session is invalid or expired."), 401)
    try:
        profile = user_profile(auth_user, email, create_if_missing=False)
    except (RuntimeError, PsycopgError) as error:
        app.logger.error("Mobile profile lookup failed: %s", type(error).__name__)
        return None, (jsonify(error="Profile is temporarily unavailable."), 503)
    if not profile:
        return None, (jsonify(error="A Smart Seva profile is required."), 403)
    return profile, None


def mobile_login():
    data, error_response = json_object()
    if error_response:
        return error_response

    email = data.get("email")
    password = data.get("password")
    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify(error="Email and password are required."), 400
    if len(email) > 255:
        return jsonify(error="Enter a valid email address."), 400
    email = legacy.clean(email, 255).lower()
    if not EMAIL_PATTERN.fullmatch(email):
        return jsonify(error="Enter a valid email address."), 400
    if not password or len(password) > 128:
        return jsonify(error="Password must be between 1 and 128 characters."), 400
    client_ip = request.remote_addr or "unknown"
    if (
        legacy.rate_limited("login-ip", client_ip, 20, 900)
        or legacy.rate_limited("login-email", email, 8, 900)
    ):
        return jsonify(error="Too many sign-in attempts. Try again in 15 minutes."), 429

    try:
        auth_response = legacy.supabase_auth_request(
            "token?grant_type=password",
            {"email": email, "password": password},
        )
        if not isinstance(auth_response, dict):
            raise RuntimeError("Supabase returned an invalid login response.")
        auth_user = auth_response.get("user") or {}
        if not isinstance(auth_user, dict):
            raise RuntimeError("Supabase returned an invalid user profile.")
        user = user_profile(auth_user, email)
    except ValueError:
        return jsonify(error="Incorrect email or password."), 401
    except (RuntimeError, PsycopgError) as error:
        app.logger.error("Mobile login unavailable: %s", type(error).__name__)
        return jsonify(error="Sign-in is temporarily unavailable."), 503

    session_data = public_session(auth_response)
    if not session_data or not user:
        app.logger.error("Supabase returned an incomplete mobile login response.")
        return jsonify(error="Sign-in is temporarily unavailable."), 503
    return jsonify(session=session_data, user=public_user(user))


def mobile_signup():
    data, error_response = json_object()
    if error_response:
        return error_response

    name_value = data.get("name")
    email_value = data.get("email")
    password = data.get("password")
    if (
        not isinstance(name_value, str)
        or not isinstance(email_value, str)
        or not isinstance(password, str)
    ):
        return jsonify(error="Name, email, and password are required."), 400
    if len(name_value) > 100 or len(email_value) > 255:
        return jsonify(error="Name or email is too long."), 400
    name = legacy.clean(name_value, 100)
    email = legacy.clean(email_value, 255).lower()
    if not name or not email:
        return jsonify(error="Name, email, and password are required."), 400
    if not EMAIL_PATTERN.fullmatch(email):
        return jsonify(error="Enter a valid email address."), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify(error="Password must be between 8 and 128 characters."), 400
    try:
        goal_hours = legacy.finite_number(
            data.get("goal_hours", 40),
            minimum=1,
            maximum=10000,
            field="Seva goal",
        )
    except ValueError as error:
        return jsonify(error=str(error)), 400
    if legacy.rate_limited("register-ip", request.remote_addr or "unknown", 10, 3600):
        return jsonify(error="Too many sign-up attempts. Try again later."), 429

    try:
        auth_response = legacy.supabase_auth_request(
            "signup",
            {
                "email": email,
                "password": password,
                "data": {"name": name, "goal_hours": goal_hours},
            },
        )
        if not isinstance(auth_response, dict):
            raise RuntimeError("Supabase returned an invalid signup response.")
        auth_user = auth_response.get("user") or {}
        if not isinstance(auth_user, dict):
            raise RuntimeError("Supabase returned an invalid user profile.")
        user = user_profile(auth_user, email, goal_hours=goal_hours)
    except ValueError as error:
        message = str(error)
        status = 409 if "already" in message.lower() or "registered" in message.lower() else 400
        return jsonify(error=message), status
    except (RuntimeError, PsycopgError) as error:
        app.logger.error("Mobile registration unavailable: %s", type(error).__name__)
        return jsonify(error="Sign-up is temporarily unavailable."), 503

    if not user:
        app.logger.error("Supabase created a mobile user without a Smart Seva profile.")
        return jsonify(error="Account created, but the profile is not ready yet."), 503
    session_data = public_session(auth_response)
    return jsonify(
        session=session_data,
        user=public_user(user),
        confirmation_required=session_data is None,
    ), 201


def mobile_refresh():
    data, error_response = json_object()
    if error_response:
        return error_response
    refresh_token = data.get("refresh_token")
    if not isinstance(refresh_token, str) or not refresh_token.strip() or len(refresh_token) > 4096:
        return jsonify(error="A valid refresh token is required."), 400
    try:
        auth_response = legacy.supabase_auth_request(
            "token?grant_type=refresh_token",
            {"refresh_token": refresh_token.strip()},
        )
    except ValueError:
        return jsonify(error="Your session expired. Please sign in again."), 401
    except RuntimeError as error:
        app.logger.error("Mobile token refresh unavailable: %s", type(error).__name__)
        return jsonify(error="Session refresh is temporarily unavailable."), 503

    session_data = public_session(auth_response)
    if not session_data:
        app.logger.error("Supabase returned an incomplete refreshed session.")
        return jsonify(error="Session refresh is temporarily unavailable."), 503
    return jsonify(session=session_data)


def mobile_me():
    user, error_response = get_bearer_profile()
    if error_response:
        return error_response
    return jsonify(user=public_user(user))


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


def notify_after_mobile_signup(user, title, message):
    try:
        legacy.notify_user(user["id"], title, message, "/seva")
    except (RuntimeError, PsycopgError) as error:
        app.logger.error("Mobile seva notification failed: %s", type(error).__name__)


def mobile_seva_list():
    user, error_response = get_bearer_profile()
    if error_response:
        return error_response
    db = None
    try:
        db = legacy.get_db()
        opportunities = db.execute(
            """
            SELECT seva.id, seva.title, seva.description, seva.location, seva.date,
                   seva.start_time, seva.end_time, seva.max_volunteers,
                   (SELECT COUNT(*) FROM signups s2
                    WHERE s2.seva_id = seva.id AND s2.status != 'rejected') AS signup_count,
                   EXISTS(
                       SELECT 1 FROM signups
                       WHERE signups.seva_id = seva.id AND signups.user_id = ?
                   ) AS signed_up
            FROM seva
            ORDER BY seva.date ASC, seva.start_time ASC
            """,
            (user["id"],),
        ).fetchall()
    except (RuntimeError, PsycopgError) as error:
        app.logger.error("Mobile seva lookup failed: %s", type(error).__name__)
        return jsonify(error="Seva opportunities are temporarily unavailable."), 503
    finally:
        if db is not None:
            db.close()
    return jsonify([json_seva_row(item) for item in opportunities])


def mobile_seva_signup(seva_id):
    user, error_response = get_bearer_profile()
    if error_response:
        return error_response
    if user["role"] != "student":
        return jsonify(error="Only student accounts can sign up for seva."), 403

    db = None
    try:
        db = legacy.get_db()
        seva_item = db.execute(
            """
            SELECT id, title, date, start_time, end_time, max_volunteers
            FROM seva WHERE id = ? FOR UPDATE
            """,
            (seva_id,),
        ).fetchone()
        if not seva_item:
            db.rollback()
            return jsonify(error="Seva opportunity not found."), 404
        if legacy.seva_end_passed(seva_item["date"], seva_item["end_time"]):
            db.rollback()
            return jsonify(error="This seva is closed because its end time has passed."), 400

        existing = db.execute(
            """
            SELECT id, status FROM signups
            WHERE seva_id = ? AND user_id = ?
              AND status NOT IN ('rejected', 'cancelled')
            """,
            (seva_id, user["id"]),
        ).fetchone()
        if existing:
            db.rollback()
            return jsonify(error="You already have a signup for this seva."), 409

        count = db.execute(
            """
            SELECT COUNT(*) AS count FROM signups
            WHERE seva_id = ? AND status NOT IN ('rejected', 'cancelled')
            """,
            (seva_id,),
        ).fetchone()["count"]
        if seva_item["max_volunteers"] and count >= seva_item["max_volunteers"]:
            waiting = db.execute(
                """
                SELECT id FROM seva_waitlist
                WHERE seva_id = ? AND user_id = ? AND status = 'waiting'
                """,
                (seva_id, user["id"]),
            ).fetchone()
            if waiting:
                db.rollback()
                return jsonify(
                    signup={
                        "id": waiting["id"],
                        "seva_id": seva_id,
                        "status": "waiting",
                    }
                ), 200
            result = db.execute(
                """
                INSERT INTO seva_waitlist (seva_id, user_id, status, created_at)
                VALUES (?, ?, 'waiting', ?) RETURNING id
                """,
                (seva_id, user["id"], legacy.utc_now()),
            ).fetchone()
            legacy.log_activity(
                db,
                user,
                "joined waitlist",
                "seva",
                seva_id,
                {"title": seva_item["title"]},
            )
            db.commit()
            notify_after_mobile_signup(
                user,
                "Added to Seva waitlist",
                f"You are on the waitlist for {seva_item['title']}. If a spot opens, "
                "Smart Seva will notify you.",
            )
            return jsonify(
                signup={"id": result["id"], "seva_id": seva_id, "status": "waiting"}
            ), 201

        result = db.execute(
            """
            INSERT INTO signups (user_id, seva_id, status, created_at)
            VALUES (?, ?, 'pending', ?) RETURNING id
            """,
            (user["id"], seva_id, legacy.utc_now()),
        ).fetchone()
        legacy.log_activity(
            db,
            user,
            "signed up",
            "seva",
            seva_id,
            {"title": seva_item["title"]},
        )
        db.execute(
            """
            UPDATE seva_waitlist SET status = 'promoted'
            WHERE seva_id = ? AND user_id = ? AND status = 'waiting'
            """,
            (seva_id, user["id"]),
        )
        db.commit()
        notify_after_mobile_signup(
            user,
            "Seva signup confirmed",
            f"You signed up for {seva_item['title']}.",
        )
        return jsonify(
            signup={"id": result["id"], "seva_id": seva_id, "status": "pending"}
        ), 201
    except legacy.IntegrityError:
        if db is not None:
            db.rollback()
        return jsonify(error="You already have a signup for this seva."), 409
    except (RuntimeError, PsycopgError) as error:
        if db is not None:
            db.rollback()
        app.logger.error("Mobile seva signup failed: %s", type(error).__name__)
        return jsonify(error="Could not submit the seva signup. Please try again."), 503
    finally:
        if db is not None:
            db.close()


app.add_url_rule(
    "/api/auth/login",
    endpoint="mobile_api_login",
    view_func=mobile_login,
    methods=["POST"],
)
app.add_url_rule(
    "/api/auth/signup",
    endpoint="mobile_api_signup",
    view_func=mobile_signup,
    methods=["POST"],
)
app.add_url_rule(
    "/api/auth/refresh",
    endpoint="mobile_api_refresh",
    view_func=mobile_refresh,
    methods=["POST"],
)
app.add_url_rule(
    "/api/me",
    endpoint="mobile_api_me",
    view_func=mobile_me,
    methods=["GET"],
)
app.add_url_rule(
    "/api/mobile/seva",
    endpoint="mobile_api_seva_list",
    view_func=mobile_seva_list,
    methods=["GET"],
)
app.add_url_rule(
    "/api/mobile/seva/<int:seva_id>/signup",
    endpoint="mobile_api_seva_signup",
    view_func=mobile_seva_signup,
    methods=["POST"],
)


@app.get("/health")
def health():
    return jsonify(status="ok")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")))
