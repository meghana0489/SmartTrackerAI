from datetime import date
from django.db.models import Sum
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from transactions.models import Transaction
from .models import Budget
from .serializers import BudgetSerializer


class BudgetViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        qs = Budget.objects.filter(user=self.request.user).select_related("category")
        month = self.request.query_params.get("month")
        year = self.request.query_params.get("year")
        if year and year.isdigit():
            qs = qs.filter(year=int(year))
        if month and month.isdigit():
            qs = qs.filter(month=int(month))
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["get"])
    def overview(self, request):
        today = date.today()
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))

        qs = (
            Budget.objects.filter(user=request.user, month=month, year=year)
            .select_related("category")
        )
        serialized = BudgetSerializer(qs, many=True, context={"request": request}).data

        overall = next((b for b in serialized if b["category"] is None), None)
        category_budgets = [b for b in serialized if b["category"] is not None]

        total_actual_spent = float(
            Transaction.objects.filter(
                user=request.user, type="expense", date__year=year, date__month=month
            ).aggregate(total=Sum("amount"))["total"]
            or 0
        )
        total_income = float(
            Transaction.objects.filter(
                user=request.user, type="income", date__year=year, date__month=month
            ).aggregate(total=Sum("amount"))["total"]
            or 0
        )

        if overall:
            total_budgeted = float(overall["amount"])
        else:
            total_budgeted = sum(float(b["amount"]) for b in category_budgets)

        alerts = [
            {
                "budget_id": b["id"],
                "category_name": b["category_name"],
                "status": b["status"],
                "utilization_pct": b["utilization_pct"],
                "spent": b["spent"],
                "amount": float(b["amount"]),
                "message": (
                    f"{b['category_name']} exceeded its budget by "
                    f"{round(b['spent'] - float(b['amount']), 2):.2f} ({b['utilization_pct']}% used)."
                    if b["status"] == "exceeded"
                    else f"{b['category_name']} reached {b['utilization_pct']}% of its monthly limit."
                ),
            }
            for b in serialized
            if b["status"] in ("warning", "exceeded")
        ]

        return Response(
            {
                "month": month,
                "year": year,
                "total_income": round(total_income, 2),
                "total_budgeted": round(total_budgeted, 2),
                "total_spent": round(total_actual_spent, 2),
                "overall_utilization_pct": (
                    round((total_actual_spent / total_budgeted) * 100, 1)
                    if total_budgeted > 0
                    else 0.0
                ),
                "exceeded_count": sum(1 for b in serialized if b["status"] == "exceeded"),
                "warning_count": sum(1 for b in serialized if b["status"] == "warning"),
                "on_track_count": sum(1 for b in serialized if b["status"] == "on_track"),
                "alerts": alerts,
                "budgets": serialized,
            }
        )

    @action(detail=False, methods=["post"])
    def apply_recommendations(self, request):
        """Create or update multiple budgets at once from AI recommendations."""
        today = date.today()
        month = int(request.data.get("month", today.month))
        year = int(request.data.get("year", today.year))
        items = request.data.get("items", [])
        if not isinstance(items, list) or not items:
            return Response(
                {"detail": "Please provide a non-empty list of budget items."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        saved = []
        for item in items:
            cat_id = item.get("category_id")
            amount = item.get("amount")
            notes = item.get("notes", "AI-recommended budget")[:255]
            if amount is None or float(amount) <= 0:
                continue
            defaults = {"amount": round(float(amount), 2), "notes": notes}
            if cat_id is None:
                budget, _ = Budget.objects.update_or_create(
                    user=request.user,
                    category=None,
                    month=month,
                    year=year,
                    defaults=defaults,
                )
            else:
                budget, _ = Budget.objects.update_or_create(
                    user=request.user,
                    category_id=int(cat_id),
                    month=month,
                    year=year,
                    defaults=defaults,
                )
            saved.append(BudgetSerializer(budget, context={"request": request}).data)

        return Response({"saved_count": len(saved), "budgets": saved})

