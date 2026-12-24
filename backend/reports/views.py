import calendar
import csv
from collections import defaultdict
from datetime import date
from django.db.models import Q, Sum
from django.http import HttpResponse
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from budgets.models import Budget
from transactions.models import Transaction
from transactions.serializers import TransactionSerializer
from .forecasting import _add_months, generate_expense_forecast


class DashboardSummaryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        today = date.today()
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))

        prev_y, prev_m = _add_months(year, month, -1)

        # All-time totals for Available Balance
        all_totals = Transaction.objects.filter(user=user).aggregate(
            income=Sum("amount", filter=Q(type="income")),
            expense=Sum("amount", filter=Q(type="expense")),
        )
        all_income = float(all_totals["income"] or 0)
        all_expense = float(all_totals["expense"] or 0)
        available_balance = round(all_income - all_expense, 2)

        # Current selected month totals
        cur_totals = Transaction.objects.filter(
            user=user, date__year=year, date__month=month
        ).aggregate(
            income=Sum("amount", filter=Q(type="income")),
            expense=Sum("amount", filter=Q(type="expense")),
        )
        month_income = float(cur_totals["income"] or 0)
        month_expense = float(cur_totals["expense"] or 0)
        month_savings = round(month_income - month_expense, 2)
        savings_rate = (
            round((month_savings / month_income) * 100, 1) if month_income > 0 else 0.0
        )

        # Previous month totals for delta comparisons
        prev_totals = Transaction.objects.filter(
            user=user, date__year=prev_y, date__month=prev_m
        ).aggregate(
            income=Sum("amount", filter=Q(type="income")),
            expense=Sum("amount", filter=Q(type="expense")),
        )
        prev_income = float(prev_totals["income"] or 0)
        prev_expense = float(prev_totals["expense"] or 0)
        prev_savings = prev_income - prev_expense

        def pct_change(cur, prev):
            if prev == 0:
                return None if cur == 0 else 100.0
            return round(((cur - prev) / abs(prev)) * 100, 1)

        # Recent transactions
        recent_qs = (
            Transaction.objects.filter(user=user)
            .select_related("category")
            .order_by("-date", "-created_at")[:8]
        )
        recent_tx = TransactionSerializer(recent_qs, many=True).data

        # Budget utilization alerts count
        budgets = Budget.objects.filter(user=user, month=month, year=year).select_related("category")
        active_alerts = 0
        for b in budgets:
            b_qs = Transaction.objects.filter(
                user=user, type="expense", date__year=year, date__month=month
            )
            if b.category_id:
                b_qs = b_qs.filter(category_id=b.category_id)
            spent = float(b_qs.aggregate(total=Sum("amount"))["total"] or 0)
            if float(b.amount) > 0 and (spent / float(b.amount)) * 100 >= b.alert_threshold_pct:
                active_alerts += 1

        # Transaction counts
        tx_count_month = Transaction.objects.filter(
            user=user, date__year=year, date__month=month
        ).count()
        tx_count_total = Transaction.objects.filter(user=user).count()

        return Response(
            {
                "period": {
                    "month": month,
                    "year": year,
                    "label": f"{calendar.month_name[month]} {year}",
                },
                "all_time": {
                    "total_income": round(all_income, 2),
                    "total_expenses": round(all_expense, 2),
                    "available_balance": available_balance,
                    "transaction_count": tx_count_total,
                },
                "current_month": {
                    "income": round(month_income, 2),
                    "expenses": round(month_expense, 2),
                    "savings": month_savings,
                    "savings_rate": savings_rate,
                    "transaction_count": tx_count_month,
                    "income_change_pct": pct_change(month_income, prev_income),
                    "expense_change_pct": pct_change(month_expense, prev_expense),
                    "savings_change_pct": pct_change(month_savings, prev_savings),
                },
                "savings_goal": float(user.monthly_savings_goal or 0),
                "active_budget_alerts": active_alerts,
                "recent_transactions": recent_tx,
            }
        )


class MonthlyTrendsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        months = int(request.query_params.get("months", 6))
        months = max(3, min(months, 24))
        today = date.today()
        start_y, start_m = _add_months(today.year, today.month, -(months - 1))
        start_date = date(start_y, start_m, 1)

        rows = (
            Transaction.objects.filter(user=request.user, date__gte=start_date)
            .values("date__year", "date__month", "type")
            .annotate(total=Sum("amount"))
        )

        inc_map = defaultdict(float)
        exp_map = defaultdict(float)
        for r in rows:
            key = (r["date__year"], r["date__month"])
            if r["type"] == "income":
                inc_map[key] += float(r["total"])
            else:
                exp_map[key] += float(r["total"])

        series = []
        for i in range(months):
            y, m = _add_months(start_y, start_m, i)
            inc = round(inc_map.get((y, m), 0.0), 2)
            exp = round(exp_map.get((y, m), 0.0), 2)
            series.append(
                {
                    "year": y,
                    "month": m,
                    "label": f"{calendar.month_abbr[m]} {str(y)[-2:]}",
                    "full_label": f"{calendar.month_name[m]} {y}",
                    "income": inc,
                    "expenses": exp,
                    "savings": round(inc - exp, 2),
                }
            )
        return Response({"months": months, "series": series})


class CategoryBreakdownView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = date.today()
        tx_type = request.query_params.get("type", "expense")
        if tx_type not in ("income", "expense"):
            tx_type = "expense"

        qs = Transaction.objects.filter(user=request.user, type=tx_type)
        scope = request.query_params.get("scope", "month")
        if scope == "month":
            month = int(request.query_params.get("month", today.month))
            year = int(request.query_params.get("year", today.year))
            qs = qs.filter(date__year=year, date__month=month)
        elif scope == "year":
            year = int(request.query_params.get("year", today.year))
            qs = qs.filter(date__year=year)

        rows = (
            qs.values("category_id", "category__name", "category__color", "category__icon")
            .annotate(total=Sum("amount"))
            .order_by("-total")
        )
        grand_total = sum(float(r["total"]) for r in rows)
        items = []
        for r in rows:
            val = round(float(r["total"]), 2)
            items.append(
                {
                    "category_id": r["category_id"],
                    "name": r["category__name"] or "Uncategorized",
                    "color": r["category__color"] or "#64748B",
                    "icon": r["category__icon"] or "tag",
                    "amount": val,
                    "percentage": round((val / grand_total) * 100, 1) if grand_total > 0 else 0.0,
                }
            )
        return Response(
            {
                "type": tx_type,
                "scope": scope,
                "total": round(grand_total, 2),
                "categories": items,
            }
        )


class ExpensePredictionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        history_months = int(request.query_params.get("history_months", 12))
        forecast_months = int(request.query_params.get("forecast_months", 3))
        history_months = max(3, min(history_months, 24))
        forecast_months = max(1, min(forecast_months, 6))
        result = generate_expense_forecast(
            request.user,
            history_months=history_months,
            forecast_months=forecast_months,
        )
        return Response(result)


class ExportTransactionsCSVView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            Transaction.objects.filter(user=request.user)
            .select_related("category")
            .order_by("-date", "-created_at")
        )
        tx_type = request.query_params.get("type")
        if tx_type in ("income", "expense"):
            qs = qs.filter(type=tx_type)
        start_date = request.query_params.get("start_date")
        if start_date:
            qs = qs.filter(date__gte=start_date)
        end_date = request.query_params.get("end_date")
        if end_date:
            qs = qs.filter(date__lte=end_date)

        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="smartspend_transactions.csv"'
        writer = csv.writer(response)
        writer.writerow(["Date", "Title", "Type", "Category", "Amount", "Payment Method", "Source", "Description"])
        for tx in qs:
            writer.writerow(
                [
                    tx.date.isoformat(),
                    tx.title,
                    tx.type,
                    tx.category.name if tx.category else "Uncategorized",
                    f"{tx.amount:.2f}",
                    tx.payment_method,
                    tx.source,
                    tx.description,
                ]
            )
        return response

