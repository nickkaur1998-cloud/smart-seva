"""Behaviour tests for app.py: payments, access control, navigation, deletion and headers.

The database is replaced with an in-memory stub, so these tests need no Supabase
connection. They check application logic, not SQL against a real database.
"""
import json
import hashlib
import hmac
import os
import time
import unittest
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path

os.environ.setdefault("STRIPE_SECRET_KEY", "sk_test_dummy")
os.environ.setdefault("STRIPE_WEBHOOK_SECRET", "whsec_dummy")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "service_dummy")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")

ROOT = Path(__file__).resolve().parent.parent


def load_app():
    """Import app.py without running init_db(), which needs a live database."""
    source = (ROOT / "app.py").read_text(encoding="utf-8").replace("\ninit_db()\n", "\n", 1)
    namespace = {"__name__": "smart_seva_app_under_test", "__file__": str(ROOT / "app.py")}
    exec(compile(source, "app.py", "exec"), namespace)
    return namespace


NS = load_app()
APP = NS["app"]


class Row(dict):
    """dict that also supports attribute-free access like psycopg's dict_row."""


class StubCursor:
    def __init__(self, rows):
        self.rows = rows

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return list(self.rows)


class StubDB:
    """Records SQL and returns canned rows chosen by a handler function."""

    def __init__(self, handler=None):
        self.handler = handler or (lambda sql, params: [])
        self.statements = []
        self.committed = False
        self.rolled_back = False

    def execute(self, sql, params=()):
        self.statements.append((" ".join(sql.split()), params))
        return StubCursor(self.handler(sql, params))

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        pass


def user_row(role="student", user_id="11111111-1111-1111-1111-111111111111"):
    return Row(id=user_id, role=role, name="Test User", email="test@example.org", goal_hours=40)


class PaymentMathTests(unittest.TestCase):
    def setUp(self):
        self.breakdown = NS["paath_charge_breakdown"]

    def test_gurdwara_receives_exact_amount(self):
        for price in ("550", "100", "25.50", "1000"):
            with self.subTest(price=price):
                net, fee, total = self.breakdown(Decimal(price))
                self.assertEqual(net, Decimal(price).quantize(Decimal("0.01")))
                self.assertEqual(total, net + fee)
                # What Stripe keeps: 2.9% + $0.30 of the total. Net must cover the target.
                kept = total * NS["STRIPE_FEE_PERCENT"] + NS["STRIPE_FEE_FIXED"]
                self.assertGreaterEqual(total - kept, net - Decimal("0.01"))
                self.assertLess(total - kept, net + Decimal("0.01"))

    def test_known_value_for_550(self):
        net, fee, total = self.breakdown(Decimal("550"))
        self.assertEqual(total, Decimal("566.74"))
        self.assertEqual(fee, Decimal("16.74"))

    def test_zero_price_has_no_fee(self):
        self.assertEqual(self.breakdown(Decimal("0")), (Decimal("0.00"), Decimal("0.00"), Decimal("0.00")))


class CutoffTests(unittest.TestCase):
    def setUp(self):
        self.open = NS["paath_signups_open"]
        self.tz = NS["APP_TIMEZONE"]

    def slot_starting_in(self, hours):
        start = datetime.now(self.tz) + timedelta(hours=hours)
        return {"date": start.strftime("%Y-%m-%d"), "start_time": start.strftime("%H:%M")}

    def test_open_more_than_12_hours_before(self):
        self.assertTrue(self.open(self.slot_starting_in(30)))

    def test_closed_within_12_hours(self):
        self.assertFalse(self.open(self.slot_starting_in(11)))

    def test_closed_after_start(self):
        self.assertFalse(self.open(self.slot_starting_in(-1)))

    def test_unreadable_schedule_fails_closed(self):
        self.assertFalse(self.open({"date": "not-a-date", "start_time": "??"}))
        self.assertFalse(self.open({}))


class PaymentMatchTests(unittest.TestCase):
    def setUp(self):
        self.matches = NS["paath_payment_matches"]

    def signup(self, amount="566.74", user_id="u1"):
        return {"user_id": user_id, "amount": Decimal(amount)}

    def session(self, amount_total=56674, currency="usd", user_id="u1"):
        return {"amount_total": amount_total, "currency": currency, "metadata": {"user_id": user_id}}

    def test_exact_match_passes(self):
        self.assertTrue(self.matches(self.signup(), self.session()))

    def test_wrong_amount_fails(self):
        self.assertFalse(self.matches(self.signup(), self.session(amount_total=55000)))

    def test_wrong_currency_fails(self):
        self.assertFalse(self.matches(self.signup(), self.session(currency="eur")))

    def test_different_payer_fails(self):
        self.assertFalse(self.matches(self.signup(), self.session(user_id="someone-else")))

    def test_bad_stored_amount_fails(self):
        self.assertFalse(self.matches({"user_id": "u1", "amount": None}, self.session()))


class RateLimitTests(unittest.TestCase):
    def test_allows_up_to_limit_then_blocks(self):
        key = f"test-{time.time()}"
        results = [NS["rate_limited"]("unit-test", key, 3, 60) for _ in range(4)]
        self.assertEqual(results, [False, False, False, True])

    def test_keys_are_independent(self):
        bucket = f"unit-{time.time()}"
        NS["rate_limited"](bucket, "a", 1, 60)
        self.assertTrue(NS["rate_limited"](bucket, "a", 1, 60))
        self.assertFalse(NS["rate_limited"](bucket, "b", 1, 60))


class NavigationTests(unittest.TestCase):
    STAFF_ROLES = ("admin", "seva_admin", "paath_admin", "pantry_admin", "events_admin")

    def test_staff_never_see_student_calendar_or_explore(self):
        for role in self.STAFF_ROLES:
            with self.subTest(role=role):
                html = NS["build_nav"]({"role": role})
                self.assertNotIn("My Calendar", html)
                self.assertNotIn("Explore", html)
                self.assertNotIn("Special Events", html)

    def test_each_staff_role_has_its_management_link(self):
        expected = {
            "admin": "/admin/seva",
            "seva_admin": "/admin/seva",
            "paath_admin": "/admin/paath",
            "pantry_admin": "/admin/pantry",
            "events_admin": "/admin/events",
        }
        for role, link in expected.items():
            with self.subTest(role=role):
                self.assertIn(f'href="{link}"', NS["build_nav"]({"role": role}))

    def test_student_has_full_menu(self):
        html = NS["build_nav"]({"role": "student"})
        for link in ("/seva", "/paath", "/pantry", "/events", "/my-calendar", "/profile"):
            self.assertIn(f'href="{link}"', html)

    def test_visitor_sees_login_and_register(self):
        html = NS["build_nav"](None)
        self.assertIn('href="/login"', html)
        self.assertIn('href="/register"', html)

    def test_logout_is_converted_to_post_form_in_layout(self):
        # build_nav emits a plain link; layout() swaps it for a CSRF-protected POST form.
        NS["current_user"] = lambda: user_row("student")
        NS["get_db"] = lambda: StubDB()
        with APP.test_request_context("/"):
            html = NS["layout"]("<p>x</p>", "Test")
        self.assertIn('action="/logout"', html)
        self.assertNotIn('href="/logout"', html)


class RoutePermissionTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()

    def login_as(self, role):
        with self.client.session_transaction() as s:
            s["user_id"] = "11111111-1111-1111-1111-111111111111"
            s["csrf_token"] = "tok"
        NS["current_user"] = lambda: user_row(role)
        NS["get_db"] = lambda: StubDB()

    def test_anonymous_is_sent_to_login(self):
        self.client.get("/logout")  # clears any session
        with self.client.session_transaction() as s:
            s.clear()
        for path in ("/seva", "/paath", "/my-calendar", "/profile"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 302)
                self.assertIn("/login", response.headers["Location"])

    def test_staff_get_on_student_pages_redirected_to_management(self):
        self.login_as("paath_admin")
        for path in ("/my-calendar", "/events", "/seva", "/pantry", "/dashboard"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 302)
                self.assertTrue(response.headers["Location"].endswith("/admin/paath"))

    def test_staff_post_on_student_actions_forbidden(self):
        self.login_as("paath_admin")
        self.assertEqual(self.client.post("/paath/signup/1", data={"csrf_token": "tok"}).status_code, 403)
        self.assertEqual(self.client.post("/account/delete", data={"csrf_token": "tok"}).status_code, 403)

    def test_post_without_csrf_token_rejected(self):
        self.login_as("student")
        self.assertEqual(self.client.post("/account/delete", data={"password": "x", "confirm": "DELETE"}).status_code, 400)

    def test_public_pages_load(self):
        NS["current_user"] = lambda: None
        for path in ("/login", "/register", "/qr-code"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 200)


class SecurityHeaderTests(unittest.TestCase):
    def test_headers_present_on_html_pages(self):
        NS["current_user"] = lambda: None
        response = APP.test_client().get("/login")
        self.assertEqual(response.headers.get("X-Frame-Options"), "DENY")
        self.assertEqual(response.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertIn("default-src 'self'", response.headers.get("Content-Security-Policy", ""))
        self.assertIn("frame-ancestors 'none'", response.headers.get("Content-Security-Policy", ""))

    def test_secret_key_is_never_the_old_public_default(self):
        self.assertNotEqual(APP.secret_key, "smart-seva-local-development-only")
        self.assertGreaterEqual(len(APP.secret_key), 32)


class WebhookTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()
        self.refunds = []
        self.notices = []
        self.state = {"signup": {"user_id": "u1", "amount": Decimal("566.74"), "status": "pending"}}
        NS["refund_paath_payment"] = lambda pi, sid: self.refunds.append(pi)
        NS["notify_user"] = lambda *args: self.notices.append(args)
        NS["get_db"] = lambda: StubDB(self.handler)

    def handler(self, sql, params):
        if "SELECT user_id, amount, status" in sql:
            return [self.state["signup"]]
        if "RETURNING user_id" in sql:
            return [Row(user_id="u1", status="pending")]
        return []

    def post(self, event_type, obj, secret=b"whsec_dummy"):
        payload = json.dumps({"id": "evt_t", "object": "event", "type": event_type, "data": {"object": obj}})
        ts = str(int(time.time()))
        sig = hmac.new(secret, f"{ts}.{payload}".encode(), hashlib.sha256).hexdigest()
        return self.client.post(
            "/stripe/webhook", data=payload,
            headers={"Stripe-Signature": f"t={ts},v1={sig}", "Content-Type": "application/json"},
        )

    def paid(self, **overrides):
        obj = {"id": "cs_1", "payment_status": "paid", "payment_intent": "pi_ok", "amount_total": 56674,
               "currency": "usd", "metadata": {"paath_signup_id": "7", "user_id": "u1"}}
        obj.update(overrides)
        return obj

    def test_bad_signature_rejected(self):
        response = self.post("checkout.session.completed", self.paid(), secret=b"wrong")
        self.assertEqual(response.status_code, 400)

    def test_correct_payment_marks_paid_without_refund(self):
        response = self.post("checkout.session.completed", self.paid())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.refunds, [])
        self.assertEqual(len(self.notices), 1)

    def test_wrong_amount_is_refunded(self):
        self.post("checkout.session.completed", self.paid(amount_total=55000, payment_intent="pi_bad"))
        self.assertEqual(self.refunds, ["pi_bad"])

    def test_wrong_payer_is_refunded(self):
        self.post("checkout.session.completed", self.paid(
            metadata={"paath_signup_id": "7", "user_id": "someone-else"}, payment_intent="pi_user"))
        self.assertEqual(self.refunds, ["pi_user"])

    def test_unrelated_event_ignored(self):
        self.assertEqual(self.post("checkout.session.completed", {"id": "cs", "metadata": {}}).status_code, 200)
        self.assertEqual(self.refunds, [])

    def test_unpaid_async_session_waits(self):
        response = self.post("checkout.session.completed", self.paid(payment_status="unpaid"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.refunds, [])


class AccountDeletionTests(unittest.TestCase):
    def setUp(self):
        self.client = APP.test_client()
        self.deleted_auth = []
        self.db = None
        self.auth_ok = True
        NS["current_user"] = lambda: user_row("student")
        NS["supabase_auth_request"] = self.fake_auth
        NS["delete_supabase_auth_user"] = self.fake_delete_auth
        NS["get_db"] = self.make_db
        with self.client.session_transaction() as s:
            s["user_id"] = "11111111-1111-1111-1111-111111111111"
            s["csrf_token"] = "tok"

    def make_db(self):
        self.db = StubDB(lambda sql, params: [Row(n=0)] if "COUNT(*) AS n" in sql else [])
        return self.db

    def fake_auth(self, endpoint, payload):
        if payload.get("password") != "correct-password":
            raise ValueError("Incorrect email or password.")
        return {}

    def fake_delete_auth(self, uid):
        if not self.auth_ok:
            raise RuntimeError("Supabase down")
        self.deleted_auth.append(uid)

    def delete(self, **fields):
        data = {"csrf_token": "tok", "password": "correct-password", "confirm": "DELETE"}
        data.update(fields)
        return self.client.post("/account/delete", data=data)

    def test_wrong_password_deletes_nothing(self):
        self.delete(password="nope")
        self.assertEqual(self.deleted_auth, [])
        self.assertFalse(self.db and self.db.committed)

    def test_missing_confirmation_deletes_nothing(self):
        self.delete(confirm="yes please")
        self.assertEqual(self.deleted_auth, [])

    def test_successful_delete_removes_personal_rows_and_login(self):
        self.delete()
        sql = " ".join(s for s, _ in self.db.statements)
        for table in ("notifications", "seva_waitlist", "paath_signups", "signups"):
            self.assertIn(f"DELETE FROM {table} WHERE user_id", sql)
        self.assertIn("DELETE FROM public.users WHERE id", sql)
        self.assertTrue(self.db.committed)
        self.assertEqual(self.deleted_auth, ["11111111-1111-1111-1111-111111111111"])

    def test_database_failure_keeps_login(self):
        def boom(sql, params):
            if "DELETE FROM signups" in sql:
                raise RuntimeError("foreign key violation")
            return []
        NS["get_db"] = lambda: StubDB(boom)
        self.delete()
        self.assertEqual(self.deleted_auth, [])

    def test_unpaid_delete_blocked_by_open_paid_sponsorship(self):
        NS["get_db"] = lambda: StubDB(lambda sql, params: [Row(n=1)] if "COUNT(*) AS n" in sql else [])
        self.delete()
        self.assertEqual(self.deleted_auth, [])

    def test_login_failure_after_data_removed_is_reported(self):
        self.auth_ok = False
        response = self.delete()
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.deleted_auth, [])

    def test_profile_offers_deletion(self):
        NS["get_db"] = lambda: StubDB(lambda sql, params: [Row(completed=0, hours=0)])
        html = self.client.get("/profile").get_data(as_text=True)
        self.assertIn("action='/account/delete'", html)


class ProfileAndDataSafetyTests(unittest.TestCase):
    def test_html_escaping_helper(self):
        self.assertEqual(NS["h"]("<script>x</script>"), "&lt;script&gt;x&lt;/script&gt;")

    def test_clean_trims_and_limits(self):
        self.assertEqual(NS["clean"]("  hello  ", 3), "hel")
        self.assertEqual(NS["clean"](None), "")


if __name__ == "__main__":
    unittest.main()
