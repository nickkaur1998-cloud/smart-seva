import unittest
from datetime import date, time
from unittest.mock import patch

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


class MobileApiTests(unittest.TestCase):
    def setUp(self):
        api.app.config.update(TESTING=True)
        self.client = api.app.test_client()

    def test_health_is_public(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"status": "ok"})

    def test_login_requires_json_object(self):
        response = self.client.post("/api/auth/login", data="not json")
        self.assertEqual(response.status_code, 415)
        self.assertIn("error", response.get_json())

    @patch.object(api, "get_db")
    @patch.object(api, "supabase_password_login")
    def test_login_returns_session_and_public_profile(self, auth_login, get_db):
        user = {
            "id": "user-1",
            "name": "Test User",
            "email": "test@example.org",
            "role": "student",
        }
        auth_login.return_value = {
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
        auth_login.assert_called_once_with("test@example.org", "password123")

    def test_seva_requires_authentication(self):
        response = self.client.get("/api/seva")
        self.assertEqual(response.status_code, 401)

    @patch.object(api, "get_db")
    @patch.object(api, "bearer_user")
    def test_seva_returns_mobile_fields_and_closes_database(self, bearer_user, get_db):
        bearer_user.return_value = {"id": "user-1"}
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
            "/api/seva",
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


class ValidationTests(unittest.TestCase):
    def test_finite_number_accepts_values_in_range(self):
        self.assertEqual(api.finite_number("42", minimum=1, maximum=100), 42.0)

    def test_finite_number_rejects_non_finite_and_out_of_range_values(self):
        for value in ("NaN", "101"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                api.finite_number(value, minimum=1, maximum=100)


if __name__ == "__main__":
    unittest.main()
