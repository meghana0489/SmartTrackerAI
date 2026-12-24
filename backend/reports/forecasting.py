import calendar
from collections import defaultdict
from datetime import date
import numpy as np
from django.db.models import Sum
from transactions.models import Transaction


def _month_key(year: int, month: int):
    return (year, month)


def _add_months(year: int, month: int, delta: int):
    total = year * 12 + (month - 1) + delta
    return total // 12, (total % 12) + 1


def _month_label(year: int, month: int):
    return f"{calendar.month_abbr[month]} {year}"


def generate_expense_forecast(user, history_months: int = 12, forecast_months: int = 3):
    """
    Statistical expense & savings forecast from real historical user transactions.

    Methodology (blended statistical model):
    1. Aggregate actual monthly income and expenses over completed months.
    2. Compute Weighted Moving Average (exponentially recency-weighted).
    3. Compute Ordinary Least Squares (OLS) linear trend slope across monthly totals.
    4. Blend 60% Weighted Moving Average + 40% Linear Trend (when >= 3 completed months).
    5. Estimate uncertainty bounds (+/- 1 residual std dev) and confidence label.
    6. Also project the *current* month-to-date expense using daily pacing blended with historical baseline.
    """
    today = date.today()
    cur_y, cur_m = today.year, today.month
    days_in_cur_month = calendar.monthrange(cur_y, cur_m)[1]

    start_y, start_m = _add_months(cur_y, cur_m, -(history_months - 1))
    start_date = date(start_y, start_m, 1)

    tx_rows = (
        Transaction.objects.filter(user=user, date__gte=start_date, date__lte=today)
        .values("date__year", "date__month", "type")
        .annotate(total=Sum("amount"))
    )

    monthly_income = defaultdict(float)
    monthly_expense = defaultdict(float)
    for row in tx_rows:
        key = (row["date__year"], row["date__month"])
        if row["type"] == "income":
            monthly_income[key] += float(row["total"])
        else:
            monthly_expense[key] += float(row["total"])

    # Build chronological list of months up to current month
    timeline = []
    for i in range(history_months):
        y, m = _add_months(start_y, start_m, i)
        key = (y, m)
        inc = round(monthly_income.get(key, 0.0), 2)
        exp = round(monthly_expense.get(key, 0.0), 2)
        timeline.append(
            {
                "year": y,
                "month": m,
                "label": _month_label(y, m),
                "income": inc,
                "expense": exp,
                "is_current_month": (y == cur_y and m == cur_m),
            }
        )

    # Completed months with recorded expense data (exclude current partial month)
    active_completed = [
        t for t in timeline if not t["is_current_month"] and (t["expense"] > 0 or t["income"] > 0)
    ]
    expense_history = np.array([t["expense"] for t in active_completed], dtype=float)
    income_history = np.array([t["income"] for t in active_completed], dtype=float)

    current_entry = timeline[-1]
    cur_exp_mtd = current_entry["expense"]
    cur_inc_mtd = current_entry["income"]

    # Determine statistical confidence & model parameters
    n_months = len(active_completed)
    if n_months == 0:
        # Fallback to current-month pacing only (clearly labeled low confidence)
        daily_pace = (cur_exp_mtd / max(today.day, 1)) if cur_exp_mtd > 0 else 0.0
        cur_projected = round(daily_pace * days_in_cur_month, 2)
        model_used = "Daily Run-Rate Pacing (Insufficient History)"
        confidence = "low"
        std_err = round(cur_projected * 0.25, 2)
        base_exp = cur_projected
        base_inc = cur_inc_mtd
        slope = 0.0
        wma_exp = cur_projected
        r_squared = None
        trend_direction = "insufficient_data"
    elif n_months < 3:
        weights = np.arange(1, n_months + 1, dtype=float)
        wma_exp = float(np.average(expense_history, weights=weights))
        wma_inc = float(np.average(income_history, weights=weights))
        # Blend current MTD pacing with WMA
        month_progress = today.day / days_in_cur_month
        pace_proj = (cur_exp_mtd / max(month_progress, 0.1)) if cur_exp_mtd > 0 else wma_exp
        cur_projected = round(max(cur_exp_mtd, (pace_proj * month_progress) + (wma_exp * (1 - month_progress))), 2)
        base_exp = wma_exp
        base_inc = wma_inc
        slope = 0.0
        std_err = float(np.std(expense_history)) if n_months > 1 else wma_exp * 0.2
        model_used = "Weighted Moving Average (Limited History)"
        confidence = "low"
        r_squared = None
        trend_direction = "stable"
    else:
        x = np.arange(n_months, dtype=float)
        weights = np.linspace(1.0, 2.5, n_months)
        wma_exp = float(np.average(expense_history, weights=weights))
        wma_inc = float(np.average(income_history, weights=weights))

        # OLS Linear Regression on monthly expenses
        slope, intercept = np.polyfit(x, expense_history, 1)
        fitted = slope * x + intercept
        residuals = expense_history - fitted
        ss_res = float(np.sum(residuals ** 2))
        ss_tot = float(np.sum((expense_history - np.mean(expense_history)) ** 2))
        r_squared = round(1 - (ss_res / ss_tot), 3) if ss_tot > 0 else 1.0
        std_err = float(np.sqrt(ss_res / max(n_months - 2, 1)))

        # Project current partial month
        linear_cur = max(0.0, float(slope * n_months + intercept))
        baseline_cur = 0.6 * wma_exp + 0.4 * linear_cur
        month_progress = today.day / days_in_cur_month
        if month_progress >= 0.25 and cur_exp_mtd > 0:
            pace_proj = cur_exp_mtd / month_progress
            # Blend actual pace and statistical baseline
            cur_projected = round(
                max(cur_exp_mtd, 0.45 * pace_proj + 0.55 * baseline_cur), 2
            )
        else:
            cur_projected = round(max(cur_exp_mtd, baseline_cur), 2)

        base_exp = baseline_cur
        base_inc = wma_inc
        model_used = "Blended Statistical Model (60% Weighted Moving Average + 40% OLS Linear Trend)"
        cv = (std_err / wma_exp) if wma_exp > 0 else 1.0
        if n_months >= 6 and cv < 0.25:
            confidence = "high"
        elif n_months >= 4 and cv < 0.45:
            confidence = "medium"
        else:
            confidence = "low"

        if slope > max(20.0, wma_exp * 0.02):
            trend_direction = "increasing"
        elif slope < -max(20.0, wma_exp * 0.02):
            trend_direction = "decreasing"
        else:
            trend_direction = "stable"

    # Build chart series: Actual vs Predicted (backtested on completed months + current + future)
    chart_series = []
    if n_months >= 3:
        x_idx = 0
        for t in timeline:
            if not t["is_current_month"]:
                if t["expense"] > 0 or t["income"] > 0:
                    # Simple backtest prediction for visualization
                    pred = max(0.0, float(slope * x_idx + intercept))
                    chart_series.append(
                        {
                            "label": t["label"],
                            "actual_expense": t["expense"],
                            "predicted_expense": round(pred, 2),
                            "income": t["income"],
                            "estimated_savings": round(t["income"] - t["expense"], 2),
                            "type": "historical",
                            "is_estimate": False,
                        }
                    )
                    x_idx += 1
            else:
                chart_series.append(
                    {
                        "label": f"{t['label']} (MTD)",
                        "actual_expense": cur_exp_mtd,
                        "predicted_expense": cur_projected,
                        "income": cur_inc_mtd,
                        "estimated_savings": round(max(cur_inc_mtd, base_inc) - cur_projected, 2),
                        "lower_bound": round(max(cur_exp_mtd, cur_projected - std_err), 2),
                        "upper_bound": round(cur_projected + std_err, 2),
                        "type": "current",
                        "is_estimate": True,
                    }
                )
    else:
        for t in timeline:
            if t["expense"] > 0 or t["income"] > 0 or t["is_current_month"]:
                chart_series.append(
                    {
                        "label": f"{t['label']} (MTD)" if t["is_current_month"] else t["label"],
                        "actual_expense": t["expense"],
                        "predicted_expense": cur_projected if t["is_current_month"] else t["expense"],
                        "income": t["income"],
                        "estimated_savings": round(t["income"] - (cur_projected if t["is_current_month"] else t["expense"]), 2),
                        "type": "current" if t["is_current_month"] else "historical",
                        "is_estimate": t["is_current_month"],
                    }
                )

    # Future month forecasts
    future_forecasts = []
    for k in range(1, forecast_months + 1):
        fy, fm = _add_months(cur_y, cur_m, k)
        if n_months >= 3:
            linear_future = max(0.0, float(slope * (n_months + k) + intercept))
            pred_exp = round(max(0.0, 0.6 * wma_exp + 0.4 * linear_future), 2)
        else:
            pred_exp = round(max(0.0, base_exp), 2)

        band = std_err * (1.0 + 0.15 * (k - 1))
        pred_inc = round(max(0.0, base_inc), 2)
        est_savings = round(pred_inc - pred_exp, 2)

        future_forecasts.append(
            {
                "year": fy,
                "month": fm,
                "label": _month_label(fy, fm),
                "predicted_expense": pred_exp,
                "predicted_income": pred_inc,
                "expected_savings": est_savings,
                "lower_bound": round(max(0.0, pred_exp - band), 2),
                "upper_bound": round(pred_exp + band, 2),
                "is_estimate": True,
            }
        )
        chart_series.append(
            {
                "label": f"{_month_label(fy, fm)}*",
                "actual_expense": None,
                "predicted_expense": pred_exp,
                "income": pred_inc,
                "estimated_savings": est_savings,
                "lower_bound": round(max(0.0, pred_exp - band), 2),
                "upper_bound": round(pred_exp + band, 2),
                "type": "forecast",
                "is_estimate": True,
            }
        )

    # Category-level forecasts (based on trailing 3 completed months + current)
    three_m_y, three_m_m = _add_months(cur_y, cur_m, -3)
    cat_rows = (
        Transaction.objects.filter(
            user=user,
            type="expense",
            date__gte=date(three_m_y, three_m_m, 1),
            date__lt=date(cur_y, cur_m, 1),
        )
        .values("category__name", "category__color")
        .annotate(total=Sum("amount"))
        .order_by("-total")
    )
    divisor = min(max(n_months, 1), 3)
    category_forecasts = []
    for row in cat_rows[:8]:
        avg_spend = float(row["total"]) / divisor
        category_forecasts.append(
            {
                "category_name": row["category__name"] or "Uncategorized",
                "color": row["category__color"] or "#64748B",
                "avg_monthly": round(avg_spend, 2),
                "predicted_next_month": round(avg_spend * (1.0 + (slope / wma_exp if n_months >= 3 and wma_exp > 0 else 0) * 0.4), 2),
                "is_estimate": True,
            }
        )

    next_month = future_forecasts[0] if future_forecasts else None
    return {
        "disclaimer": (
            "All predicted values are statistical estimates derived from your recorded "
            "historical transactions and are not guaranteed future outcomes."
        ),
        "methodology": model_used,
        "confidence": confidence,
        "months_analyzed": n_months,
        "trend_direction": trend_direction,
        "monthly_trend_slope": round(float(slope), 2),
        "r_squared": r_squared,
        "current_month": {
            "label": _month_label(cur_y, cur_m),
            "day_of_month": today.day,
            "days_in_month": days_in_cur_month,
            "actual_expense_mtd": round(cur_exp_mtd, 2),
            "actual_income_mtd": round(cur_inc_mtd, 2),
            "projected_expense": cur_projected,
            "expected_savings": round(max(cur_inc_mtd, base_inc) - cur_projected, 2),
            "is_estimate": True,
        },
        "next_month_estimate": next_month,
        "future_forecasts": future_forecasts,
        "chart_series": chart_series,
        "category_forecasts": category_forecasts,
    }

