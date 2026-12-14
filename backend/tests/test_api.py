import os
import unittest
from datetime import date, time
from pathlib import Path
from unittest.mock import patch

os.environ["SMART_SEVA_SKIP_DB_INIT"] = "1"

from backend import app as api


class Cursor:
    def __init__(self, row=None, rows=None):
        self.row = row
        self.rows = rows or []

    def fetchone(self):
        return self.row

    def fetchall(self):
        return self.rows


class FakeDB:
    def __init__(self, profile=None, opportunities=None):
        self.profile = profile
        self.opportunities = opportunities or []
        self.closed = False

    def execute(self, query, _params=()):
        if "FROM public.users" in query:
            return Cursor(row=self.profile)
        if "FROM seva" in query:
            return Cursor(rows=self.opportunities)
        raise AssertionError(f"Unexpected SQL: {query}")

    def close(self):
        self.closed = True


class LegacyAppIntegrationTests(unittest.TestCase):
    def setUp(self):
        api.app.config.update(TESTING=True)
        self.client = api.app.test_client()

    def test_backend_uses_original_flask_app_and_keeps_web_routes(self):
        self.assertIn("login", api.app.view_functions)
        self.assertIn("register", api.app.view_functions)
        self.assertIn("seva", api.app.view_functions)
        self.assertIn("seva_api", api.app.view_functions)
        self.assertIs(api.app, api.legacy.app)
        self.assertEqual(
            Path(api.legacy.__file__).resolve(),
            Path(__file__).resolve().parents[2] / "legacy_python" / "app.py",
        )
        self.assertEqual(
            Path(api.app.static_folder).resolve(),
            Path(__file__).resolve().parents[2] / "static",
        )
        self.assertTrue(callable(api.current_user))
        self.assertTrue(callable(api.supabase_auth_request))

    def test_original_browser_routes_and_static_files_still_work(self):
        page = self.client.get("/login")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"text/html", page.content_type.encode())

        static_asset = self.client.get("/static/style.css")
        self.assertEqual(static_asset.status_code, 200)
        self.assertIn(b".night-sky", static_asset.data)
        static_asset.close()

    def test_existing_web_seva_api_still_uses_browser_session_auth(self):
        response = self.client.get("/api/seva")
        self.assertEqual(response.status_code, 302)
        self.assertIn("/login", response.headers["Location"])

    def test_health_is_public(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"status": "ok"})


class MobileApiTests(unittest.TestCase):
    def setUp(self):
        api.app.config.update(TESTING=True)
        self.client = api.app.test_client()

    def test_cors_preflight_is_enabled_for_mobile_api(self):
        response = self.client.options(
            "/api/auth/login",
            headers={
                "Origin": "https://mobile.example.org",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.headers["Access-Control-Allow-Origin"],
            "https://mobile.example.org",
        )
        self.assertIn("authorization", response.headers["Access-Control-Allow-Headers"].lower())

    def test_login_requires_json_object(self):
        response = self.client.post("/api/auth/login", data="not json")
        self.assertEqual(response.status_code, 415)
        self.assertIn("error", response.get_json())

    @patch.object(api.legacy, "get_db")
    @patch.object(api.legacy, "supabase_auth_request")
    def test_login_returns_the_mobile_contract(self, auth_request, get_db):
        user = {
            "id": "user-1",
            "name": "Test User",
            "email": "test@example.org",
            "role": "student",
        }
        auth_request.return_value = {
            "access_token": "access-token",
            "refresh_token": "refresh-token",
            "expires_in": 3600,
            "token_type": "bearer",
            "user": {"id": "user-1"},
        }
        get_db.return_value = FakeDB(profile=user)

        response = self.client.post(
            "/api/auth/login",
            json={"email": "TEST@example.org", "password": "password123"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json(),
            {
                "session": {
                    "access_token": "access-token",
                    "refresh_token": "refresh-token",
                    "expires_in": 3600,
                    "token_type": "bearer",
                },
                "user": user,
            },
        )
        auth_request.assert_called_once_with(
            "token?grant_type=password",
            {"email": "test@example.org", "password": "password123"},
        )

    @patch.object(api.legacy, "get_db")
    @patch.object(api.legacy, "supabase_auth_request")
    def test_signup_uses_legacy_supabase_and_validation(self, auth_request, get_db):
        user = {
            "id": "user-2",
            "name": "New User",
            "email": "new@example.org",
            "role": "student",
        }
        auth_request.return_value = {
            "user": {
                "id": "user-2",
                "user_metadata": {"name": "New User", "goal_hours": 20},
            }
        }
        get_db.return_value = FakeDB(profile=user)

        response = self.client.post(
            "/api/auth/signup",
            json={
                "name": "New User",
                "email": "NEW@example.org",
                "password": "password123",
                "goal_hours": "20",
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.get_json(),
            {"session": None, "user": user, "confirmation_required": True},
        )
        auth_request.assert_called_once_with(
            "signup",
            {
                "email": "new@example.org",
                "password": "password123",
                "data": {"name": "New User", "goal_hours": 20.0},
            },
        )

    def test_seva_api_requires_bearer_authentication(self):
        response = self.client.get("/api/mobile/seva")
        self.assertEqual(response.status_code, 401)

    @patch.object(api, "get_bearer_profile")
    def test_mobile_page_renders_safe_legacy_content_and_form_fields(self, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "student"}, None)
        markup = (
            "<main><section class='card'><h1>Seva</h1>"
            "<form method='POST' action='/signup/12'>"
            "<input type='hidden' name='csrf_token' value='secret'>"
            "<label>Message<input name='message' required></label>"
            "<button>Join</button></form><script>alert('no')</script></section></main>"
        )
        with patch.dict(api.app.view_functions, {"seva": lambda: markup}):
            response = self.client.get(
                "/api/mobile/page",
                query_string={"path": "/seva"},
                headers={"Authorization": "Bearer access-token"},
            )

        self.assertEqual(response.status_code, 200)
        content = response.get_json()["content"]
        self.assertEqual(content[0]["tag"], "section")
        self.assertEqual(content[0]["children"][0]["children"], ["Seva"])
        form = content[0]["children"][1]
        self.assertEqual(form["attrs"]["action"], "/signup/12")
        self.assertNotIn("csrf_token", str(content))
        self.assertNotIn("alert", str(content))

    @patch.object(api, "get_bearer_profile")
    def test_mobile_action_uses_legacy_form_handler_and_csrf_context(self, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "admin"}, None)

        def fake_create_seva():
            self.assertEqual(api.request.form["title"], "Kitchen")
            self.assertEqual(
                api.request.form["csrf_token"],
                api.session["csrf_token"],
            )
            self.assertEqual(api.session["user_id"], "user-1")
            return api.legacy.redirect("/admin/seva")

        with patch.dict(api.app.view_functions, {"create_seva": fake_create_seva}):
            response = self.client.post(
                "/api/mobile/action",
                json={
                    "action": "/admin/create-seva",
                    "fields": {"title": "Kitchen"},
                },
                headers={"Authorization": "Bearer access-token"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"ok": True, "redirect": "/admin/seva"})

    @patch.object(api, "get_bearer_profile")
    def test_mobile_action_rejects_non_action_legacy_routes(self, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "admin"}, None)
        response = self.client.post(
            "/api/mobile/action",
            json={"action": "/admin", "fields": {}},
            headers={"Authorization": "Bearer access-token"},
        )
        self.assertEqual(response.status_code, 404)

    @patch.object(api, "get_bearer_profile")
    def test_mobile_page_exposes_seva_bot_form_for_students(self, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "student"}, None)
        response = self.client.get(
            "/api/mobile/page",
            query_string={"path": "/seva-bot"},
            headers={"Authorization": "Bearer access-token"},
        )
        self.assertEqual(response.status_code, 200)
        form = response.get_json()["content"][2]
        self.assertEqual(form["attrs"], {"action": "/seva-bot", "method": "post"})

    @patch.object(api, "get_bearer_profile")
    def test_mobile_page_returns_legacy_qr_image(self, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "student"}, None)
        image = api.app.response_class(b"png-bytes", mimetype="image/png")
        with patch.dict(api.app.view_functions, {"qr_code": lambda: image}):
            response = self.client.get(
                "/api/mobile/page",
                query_string={"path": "/qr-code"},
                headers={"Authorization": "Bearer access-token"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["image_base64"], "cG5nLWJ5dGVz")

    @patch.object(api.legacy, "supabase_auth_request")
    def test_signup_rejects_out_of_range_goal_before_contacting_supabase(self, auth_request):
        response = self.client.post(
            "/api/auth/signup",
            json={
                "name": "New User",
                "email": "new@example.org",
                "password": "password123",
                "goal_hours": 10001,
            },
        )
        self.assertEqual(response.status_code, 400)
        auth_request.assert_not_called()

    @patch.object(api, "get_bearer_profile")
    @patch.object(api.legacy, "get_db")
    def test_seva_response_matches_mobile_opportunity_shape(self, get_db, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "student"}, None)
        db = FakeDB(
            opportunities=[
                {
                    "id": 8,
                    "title": "Community Kitchen",
                    "description": "Help prepare meals",
                    "location": "Main Hall",
                    "date": date(2026, 12, 20),
                    "start_time": time(9, 30),
                    "end_time": time(12, 0),
                    "signed_up": False,
                    "signup_count": 2,
                    "max_volunteers": 10,
                }
            ]
        )
        get_db.return_value = db

        response = self.client.get(
            "/api/mobile/seva",
            headers={"Authorization": "Bearer access-token"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json(),
            [
                {
                    "id": 8,
                    "title": "Community Kitchen",
                    "description": "Help prepare meals",
                    "location": "Main Hall",
                    "date": "2026-12-20",
                    "start_time": "09:30",
                    "end_time": "12:00",
                    "signed_up": False,
                    "signup_count": 2,
                    "max_volunteers": 10,
                }
            ],
        )
        self.assertTrue(db.closed)

    @patch.object(api, "get_bearer_profile")
    @patch.object(api.legacy, "notify_user")
    @patch.object(api.legacy, "get_db")
    def test_seva_signup_returns_json_success(self, get_db, _notify_user, bearer_profile):
        bearer_profile.return_value = ({"id": "user-1", "role": "student"}, None)

        class SignupDB(FakeDB):
            def execute(self, query, _params=()):
                if "FROM seva WHERE id" in query:
                    return Cursor(
                        row={
                            "id": 8,
                            "title": "Community Kitchen",
                            "date": date(2027, 1, 20),
                            "start_time": time(9, 30),
                            "end_time": time(12, 0),
                            "max_volunteers": 10,
                        }
                    )
                if "FROM signups" in query:
                    if "COUNT(*)" in query:
                        return Cursor(row={"count": 2})
                    return Cursor()
                if "INSERT INTO signups" in query:
                    return Cursor(row={"id": 51})
                return Cursor()

            def commit(self):
                self.committed = True

            def rollback(self):
                pass

        db = SignupDB()
        db.committed = False
        get_db.return_value = db

        response = self.client.post(
            "/api/mobile/seva/8/signup",
            headers={"Authorization": "Bearer access-token"},
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.get_json(),
            {"signup": {"id": 51, "seva_id": 8, "status": "pending"}},
        )
        self.assertTrue(db.committed)
        self.assertTrue(db.closed)


if __name__ == "__main__":
    unittest.main()
