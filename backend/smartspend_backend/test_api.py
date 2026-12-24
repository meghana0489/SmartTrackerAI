from datetime import date
from decimal import Decimal
from django.core.management import call_command
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from accounts.models import User
from transactions.models import Category, Transaction


@override_settings(GEMINI_API_KEY="")
class SmartSpendFullAPITests(APITestCase):
    def setUp(self):
        self.register_payload = {
            "email": "alice@smartspend.ai",
            "full_name": "Alice Tester",
            "password": "StrongPassword!123",
            "confirm_password": "StrongPassword!123",
            "preferred_currency": "USD",
        }

    def _register_and_auth(self, payload=None):
        res = self.client.post("/api/auth/register/", payload or self.register_payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.access = res.data["access"]
        self.refresh = res.data["refresh"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access}")
        return res.data

    def test_health_endpoint(self):
        res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["status"], "ok")

    def test_auth_lifecycle(self):
        data = self._register_and_auth()
        self.assertEqual(data["user"]["email"], "alice@smartspend.ai")
        self.assertEqual(data["user"]["initials"], "AT")

        # Profile read & update
        me_res = self.client.get("/api/auth/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        patch_res = self.client.patch(
            "/api/auth/me/",
            {"preferred_currency": "INR", "monthly_savings_goal": "15000.00"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["preferred_currency"], "INR")

        # Login fresh
        self.client.credentials()
        login_res = self.client.post(
            "/api/auth/login/",
            {"email": "alice@smartspend.ai", "password": "StrongPassword!123"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Logout & blacklist refresh
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        logout_res = self.client.post(
            "/api/auth/logout/", {"refresh": login_res.data["refresh"]}, format="json"
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Refreshed with blacklisted token should fail
        ref_res = self.client.post(
            "/api/auth/token/refresh/", {"refresh": login_res.data["refresh"]}, format="json"
        )
        self.assertEqual(ref_res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_transactions_categories_and_user_isolation(self):
        self._register_and_auth()
        cats_res = self.client.get("/api/categories/")
        self.assertEqual(cats_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(cats_res.data), 10)

        exp_cat = next(c for c in cats_res.data if c["type"] == "expense" and c["name"] == "Groceries")
        inc_cat = next(c for c in cats_res.data if c["type"] == "income" and c["name"] == "Salary")

        # Create income & expense
        today = date.today().isoformat()
        t_inc = self.client.post(
            "/api/transactions/",
            {"title": "Salary", "type": "income", "amount": "5000.00", "category": inc_cat["id"], "date": today},
            format="json",
        )
        self.assertEqual(t_inc.status_code, status.HTTP_201_CREATED, t_inc.data)
        t_exp = self.client.post(
            "/api/transactions/",
            {"title": "Whole Foods", "type": "expense", "amount": "185.50", "category": exp_cat["id"], "date": today},
            format="json",
        )
        self.assertEqual(t_exp.status_code, status.HTTP_201_CREATED, t_exp.data)
        tx_id = t_exp.data["id"]

        # Update
        upd = self.client.patch(f"/api/transactions/{tx_id}/", {"amount": "210.00"}, format="json")
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(upd.data["amount"], 210.0)

        # Search & summary
        srch = self.client.get("/api/transactions/?search=Whole")
        self.assertEqual(srch.data["count"], 1)
        summ = self.client.get("/api/transactions/summary/")
        self.assertEqual(summ.data["total_income"], 5000.0)
        self.assertEqual(summ.data["total_expense"], 210.0)
        self.assertEqual(summ.data["net"], 4790.0)

        # CSV Export
        csv_res = self.client.get("/api/reports/export-csv/")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("Whole Foods", csv_res.content.decode())

        # User B isolation
        bob_res = self.client.post(
            "/api/auth/register/",
            {
                "email": "bob@smartspend.ai",
                "full_name": "Bob Other",
                "password": "StrongPassword!123",
                "confirm_password": "StrongPassword!123",
            },
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {bob_res.data['access']}")
        bob_list = self.client.get("/api/transactions/")
        self.assertEqual(bob_list.data["count"], 0)
        bob_get = self.client.get(f"/api/transactions/{tx_id}/")
        self.assertEqual(bob_get.status_code, status.HTTP_404_NOT_FOUND)

    def test_budgets_reports_forecast_and_ai_fallbacks(self):
        # Seed realistic 6-month history via management command
        call_command("seed_demo_data", email="demo@smartspend.ai", password="DemoPassword!123", months=6)
        login_res = self.client.post(
            "/api/auth/login/",
            {"email": "demo@smartspend.ai", "password": "DemoPassword!123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")

        today = date.today()
        # Dashboard summary
        dash = self.client.get(f"/api/reports/dashboard/?month={today.month}&year={today.year}")
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertGreater(dash.data["all_time"]["transaction_count"], 50)
        self.assertGreater(dash.data["current_month"]["income"], 0)

        # Monthly trends
        trends = self.client.get("/api/reports/monthly-trends/?months=6")
        self.assertEqual(trends.status_code, status.HTTP_200_OK)
        self.assertEqual(len(trends.data["series"]), 6)

        # Category breakdown
        cat_bd = self.client.get(f"/api/reports/category-breakdown/?month={today.month}&year={today.year}")
        self.assertEqual(cat_bd.status_code, status.HTTP_200_OK)
        self.assertGreater(len(cat_bd.data["categories"]), 0)

        # Budget overview & alerts
        ov = self.client.get(f"/api/budgets/overview/?month={today.month}&year={today.year}")
        self.assertEqual(ov.status_code, status.HTTP_200_OK)
        self.assertGreater(len(ov.data["budgets"]), 0)

        # Statistical Expense Forecast
        fc = self.client.get("/api/reports/expense-prediction/?history_months=12&forecast_months=3")
        self.assertEqual(fc.status_code, status.HTTP_200_OK)
        self.assertEqual(len(fc.data["future_forecasts"]), 3)
        self.assertTrue(fc.data["next_month_estimate"]["is_estimate"])
        self.assertIn("statistical estimates", fc.data["disclaimer"].lower())

        # AI Spending Analysis (gracefully falls back when GEMINI_API_KEY is empty)
        analysis = self.client.get(f"/api/ai/spending-analysis/?month={today.month}&year={today.year}")
        self.assertEqual(analysis.status_code, status.HTTP_200_OK)
        self.assertFalse(analysis.data["gemini_configured"])
        self.assertGreater(len(analysis.data["suggestions"]), 0)

        # AI Budget Recommendations
        recs = self.client.get(f"/api/ai/budget-recommendations/?month={today.month}&year={today.year}")
        self.assertEqual(recs.status_code, status.HTTP_200_OK)
        self.assertGreater(len(recs.data["recommendations"]), 0)

        # AI Chat gracefully returns 503 with GEMINI_NOT_CONFIGURED when key missing
        chat_res = self.client.post("/api/ai/chat/ask/", {"message": "How much did I spend?"}, format="json")
        self.assertEqual(chat_res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(chat_res.data["code"], "GEMINI_NOT_CONFIGURED")

