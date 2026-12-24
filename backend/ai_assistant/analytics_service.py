import calendar
from collections import defaultdict
from datetime import date
from django.db.models import Q, Sum
from budgets.models import Budget
from reports.forecasting import _add_months
from transactions.models import Category, Transaction


def build_financial_context(user, month: int = None, year: int = None) -> dict:
    """Compile a comprehensive, accurate snapshot of the logged-in user's real DB data."""
    today = date.today()
    month = month or today.month
    year = year or today.year
    prev_y, prev_m = _add_months(year, month, -1)

    currency = user.preferred_currency or "USD"

    # All-time summary
    all_totals = Transaction.objects.filter(user=user).aggregate(
        income=Sum("amount", filter=Q(type="income")),
        expense=Sum("amount", filter=Q(type="expense")),
    )
    all_income = float(all_totals["income"] or 0)
    all_expense = float(all_totals["expense"] or 0)

    # Current month totals
    cur_qs = Transaction.objects.filter(user=user, date__year=year, date__month=month)
    cur_totals = cur_qs.aggregate(
        income=Sum("amount", filter=Q(type="income")),
        expense=Sum("amount", filter=Q(type="expense")),
    )
    cur_income = float(cur_totals["income"] or 0)
    cur_expense = float(cur_totals["expense"] or 0)

    # Previous month totals
    prev_qs = Transaction.objects.filter(user=user, date__year=prev_y, date__month=prev_m)
    prev_totals = prev_qs.aggregate(
        income=Sum("amount", filter=Q(type="income")),
        expense=Sum("amount", filter=Q(type="expense")),
    )
    prev_income = float(prev_totals["income"] or 0)
    prev_expense = float(prev_totals["expense"] or 0)

    # Current month expense breakdown by category
    cur_cat_rows = (
        cur_qs.filter(type="expense")
        .values("category_id", "category__name", "category__color")
        .annotate(total=Sum("amount"))
        .order_by("-total")
    )
    cur_categories = [
        {
            "category_id": r["category_id"],
            "name": r["category__name"] or "Uncategorized",
            "color": r["category__color"] or "#64748B",
            "amount": round(float(r["total"]), 2),
            "share_pct": round((float(r["total"]) / cur_expense) * 100, 1) if cur_expense > 0 else 0.0,
        }
        for r in cur_cat_rows
    ]

    # Previous 3 months category averages for anomaly detection
    start_3m_y, start_3m_m = _add_months(year, month, -3)
    prev_3m_rows = (
        Transaction.objects.filter(
            user=user,
            type="expense",
            date__gte=date(start_3m_y, start_3m_m, 1),
            date__lt=date(year, month, 1),
        )
        .values("date__year", "date__month", "category_id", "category__name")
        .annotate(total=Sum("amount"))
    )
    active_prev_months = set()
    cat_prev_totals = defaultdict(float)
    cat_names = {}
    for r in prev_3m_rows:
        active_prev_months.add((r["date__year"], r["date__month"]))
        cid = r["category_id"] or 0
        cat_prev_totals[cid] += float(r["total"])
        cat_names[cid] = r["category__name"] or "Uncategorized"

    denom_months = max(len(active_prev_months), 1)
    anomalies = []
    cur_cat_map = {c["category_id"] or 0: c for c in cur_categories}
    for cid, cinfo in cur_cat_map.items():
        if cid in cat_prev_totals:
            avg_prev = cat_prev_totals[cid] / denom_months
            if avg_prev > 0:
                change_pct = ((cinfo["amount"] - avg_prev) / avg_prev) * 100
                if change_pct >= 25 and (cinfo["amount"] - avg_prev) >= 20:
                    anomalies.append(
                        {
                            "category": cinfo["name"],
                            "current_amount": cinfo["amount"],
                            "baseline_avg": round(avg_prev, 2),
                            "increase_amount": round(cinfo["amount"] - avg_prev, 2),
                            "increase_pct": round(change_pct, 1),
                            "severity": "high" if change_pct >= 60 else "medium",
                        }
                    )
    anomalies.sort(key=lambda x: x["increase_pct"], reverse=True)

    # 6-month trend summary
    six_y, six_m = _add_months(year, month, -5)
    trend_rows = (
        Transaction.objects.filter(user=user, date__gte=date(six_y, six_m, 1))
        .values("date__year", "date__month", "type")
        .annotate(total=Sum("amount"))
    )
    t_inc, t_exp = defaultdict(float), defaultdict(float)
    for r in trend_rows:
        k = (r["date__year"], r["date__month"])
        if r["type"] == "income":
            t_inc[k] += float(r["total"])
        else:
            t_exp[k] += float(r["total"])

    monthly_history = []
    for i in range(6):
        y, m = _add_months(six_y, six_m, i)
        inc = round(t_inc.get((y, m), 0.0), 2)
        exp = round(t_exp.get((y, m), 0.0), 2)
        monthly_history.append(
            {
                "label": f"{calendar.month_abbr[m]} {y}",
                "income": inc,
                "expenses": exp,
                "savings": round(inc - exp, 2),
            }
        )

    # Budgets for current month
    budgets = Budget.objects.filter(user=user, month=month, year=year).select_related("category")
    budget_list = []
    for b in budgets:
        b_qs = cur_qs.filter(type="expense")
        if b.category_id:
            b_qs = b_qs.filter(category_id=b.category_id)
        spent = float(b_qs.aggregate(total=Sum("amount"))["total"] or 0)
        amt = float(b.amount)
        budget_list.append(
            {
                "name": b.category.name if b.category else "Overall Monthly Budget",
                "limit": round(amt, 2),
                "spent": round(spent, 2),
                "utilization_pct": round((spent / amt) * 100, 1) if amt > 0 else 0.0,
            }
        )

    # Recent 15 transactions
    recent_tx = [
        {
            "date": tx.date.isoformat(),
            "title": tx.title,
            "type": tx.type,
            "amount": float(tx.amount),
            "category": tx.category.name if tx.category else "Uncategorized",
            "payment_method": tx.payment_method,
        }
        for tx in Transaction.objects.filter(user=user).select_related("category")[:15]
    ]

    return {
        "currency": currency,
        "today": today.isoformat(),
        "period_label": f"{calendar.month_name[month]} {year}",
        "month": month,
        "year": year,
        "prev_period_label": f"{calendar.month_name[prev_m]} {prev_y}",
        "all_time": {
            "income": round(all_income, 2),
            "expenses": round(all_expense, 2),
            "balance": round(all_income - all_expense, 2),
        },
        "current_month": {
            "income": round(cur_income, 2),
            "expenses": round(cur_expense, 2),
            "savings": round(cur_income - cur_expense, 2),
            "savings_rate": round(((cur_income - cur_expense) / cur_income) * 100, 1)
            if cur_income > 0
            else 0.0,
        },
        "previous_month": {
            "income": round(prev_income, 2),
            "expenses": round(prev_expense, 2),
            "savings": round(prev_income - prev_expense, 2),
        },
        "category_breakdown": cur_categories,
        "anomalies": anomalies,
        "monthly_history": monthly_history,
        "budgets": budget_list,
        "recent_transactions": recent_tx,
        "savings_goal": float(user.monthly_savings_goal or 0),
        "total_transaction_count": Transaction.objects.filter(user=user).count(),
        "months_with_baseline_history": len(active_prev_months),
    }


def compute_statistical_budget_recommendations(user, month: int, year: int) -> dict:
    """Compute data-driven monthly budget recommendations from real user records."""
    today = date.today()
    start_y, start_m = _add_months(year, month, -3)
    hist_qs = Transaction.objects.filter(
        user=user,
        date__gte=date(start_y, start_m, 1),
        date__lt=date(year, month, 1),
    )

    months_seen = set(
        (d.year, d.month) for d in hist_qs.values_list("date", flat=True)
    )
    if not months_seen:
        # Fall back to current month data if available
        hist_qs = Transaction.objects.filter(user=user, date__year=year, date__month=month)
        months_seen = {(year, month)} if hist_qs.exists() else set()

    divisor = max(len(months_seen), 1)
    avg_income = float(
        hist_qs.filter(type="income").aggregate(total=Sum("amount"))["total"] or 0
    ) / divisor
    total_avg_expense = float(
        hist_qs.filter(type="expense").aggregate(total=Sum("amount"))["total"] or 0
    ) / divisor

    expense_cats = Category.objects.filter(user=user, type="expense")
    cat_spend = (
        hist_qs.filter(type="expense")
        .values("category_id")
        .annotate(total=Sum("amount"))
    )
    spend_map = {r["category_id"]: float(r["total"]) / divisor for r in cat_spend}

    recommendations = []
    target_total = round(avg_income * 0.8, 2) if avg_income > 0 else round(total_avg_expense * 0.9, 2)

    for cat in expense_cats:
        hist_avg = spend_map.get(cat.id, 0.0)
        if hist_avg <= 0:
            continue
        # Suggest 5-12% optimization on discretionary categories, keep essentials steady
        discretionary = cat.name.lower() in (
            "food & dining", "shopping", "entertainment", "travel", "subscriptions", "other expense"
        )
        factor = 0.88 if discretionary else 0.97
        recommended = round(max(10.0, hist_avg * factor), 2)
        reason = (
            f"Trim ~12% from your {hist_avg:.2f}/mo average to boost savings."
            if discretionary
            else f"Based closely on your essential spending average of {hist_avg:.2f}/mo."
        )
        recommendations.append(
            {
                "category_id": cat.id,
                "category_name": cat.name,
                "color": cat.color,
                "historical_avg": round(hist_avg, 2),
                "recommended_amount": recommended,
                "potential_savings": round(max(0.0, hist_avg - recommended), 2),
                "reason": reason,
            }
        )

    recommendations.sort(key=lambda r: r["recommended_amount"], reverse=True)
    sum_recommended = sum(r["recommended_amount"] for r in recommendations)

    return {
        "month": month,
        "year": year,
        "currency": user.preferred_currency or "USD",
        "avg_monthly_income": round(avg_income, 2),
        "avg_monthly_expense": round(total_avg_expense, 2),
        "recommended_overall_budget": round(max(target_total, sum_recommended), 2) if recommendations else round(target_total, 2),
        "target_monthly_savings": round(max(0.0, avg_income - (sum_recommended or target_total)), 2) if avg_income > 0 else 0.0,
        "based_on_months": len(months_seen),
        "recommendations": recommendations,
    }


def build_fallback_analysis_tips(ctx: dict) -> list[dict]:
    """Deterministic, DB-grounded spending tips used alongside or when Gemini isn't configured."""
    cur = ctx["current_month"]
    prev = ctx["previous_month"]
    currency = ctx["currency"]
    tips = []

    if cur["income"] > 0 and cur["savings_rate"] < 20:
        tips.append(
            {
                "title": "Increase Your Savings Rate",
                "description": (
                    f"Your savings rate this month is {cur['savings_rate']}%. "
                    "Aiming for 20% or higher builds a stronger emergency buffer."
                ),
                "impact": "high",
            }
        )
    elif cur["savings"] > 0:
        tips.append(
            {
                "title": "Positive Savings Momentum",
                "description": (
                    f"You are saving {currency} {cur['savings']:.2f} ({cur['savings_rate']}% of income) "
                    f"in {ctx['period_label']}. Consider directing surplus funds toward investments or goals."
                ),
                "impact": "positive",
            }
        )

    if ctx["category_breakdown"]:
        top = ctx["category_breakdown"][0]
        tips.append(
            {
                "title": f"Top Category: {top['name']}",
                "description": (
                    f"{top['name']} accounts for {top['share_pct']}% ({currency} {top['amount']:.2f}) "
                    "of your monthly expenses. Reviewing recurring charges here yields the fastest savings."
                ),
                "impact": "medium" if top["share_pct"] < 40 else "high",
            }
        )

    if ctx["anomalies"]:
        a = ctx["anomalies"][0]
        tips.append(
            {
                "title": f"Unusual Spike in {a['category']}",
                "description": (
                    f"Spending rose {a['increase_pct']}% above your recent monthly average "
                    f"({currency} {a['baseline_avg']:.2f} → {currency} {a['current_amount']:.2f})."
                ),
                "impact": "high",
            }
        )

    if prev["expenses"] > 0 and cur["expenses"] > prev["expenses"]:
        diff = cur["expenses"] - prev["expenses"]
        pct = (diff / prev["expenses"]) * 100
        tips.append(
            {
                "title": "Higher Month-over-Month Spend",
                "description": (
                    f"Expenses are up {pct:.1f}% (+{currency} {diff:.2f}) compared to {ctx['prev_period_label']}."
                ),
                "impact": "medium",
            }
        )

    if not tips:
        tips.append(
            {
                "title": "Add More Transactions to Unlock Insights",
                "description": "Record your daily income and expenses so SmartSpend AI can detect trends, anomalies, and savings opportunities.",
                "impact": "info",
            }
        )
    return tips

