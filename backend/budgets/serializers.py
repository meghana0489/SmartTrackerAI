from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
from transactions.models import Transaction
from .models import Budget


class BudgetSerializer(serializers.ModelSerializer):
    category_name = serializers.SerializerMethodField()
    category_color = serializers.SerializerMethodField()
    category_icon = serializers.SerializerMethodField()
    spent = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()
    utilization_pct = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, coerce_to_string=False)

    class Meta:
        model = Budget
        fields = [
            "id",
            "category",
            "category_name",
            "category_color",
            "category_icon",
            "amount",
            "month",
            "year",
            "alert_threshold_pct",
            "notes",
            "spent",
            "remaining",
            "utilization_pct",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "category_name",
            "category_color",
            "category_icon",
            "spent",
            "remaining",
            "utilization_pct",
            "status",
            "created_at",
            "updated_at",
        ]

    def _get_spent(self, obj):
        cache_key = f"_spent_{obj.pk}"
        if not hasattr(self, cache_key):
            qs = Transaction.objects.filter(
                user=obj.user,
                type="expense",
                date__year=obj.year,
                date__month=obj.month,
            )
            if obj.category_id is not None:
                qs = qs.filter(category_id=obj.category_id)
            total = qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
            setattr(self, cache_key, float(total))
        return getattr(self, cache_key)

    def get_category_name(self, obj):
        return obj.category.name if obj.category else "Overall Monthly Budget"

    def get_category_color(self, obj):
        return obj.category.color if obj.category else "#7C3AED"

    def get_category_icon(self, obj):
        return obj.category.icon if obj.category else "wallet"

    def get_spent(self, obj):
        return round(self._get_spent(obj), 2)

    def get_remaining(self, obj):
        return round(float(obj.amount) - self._get_spent(obj), 2)

    def get_utilization_pct(self, obj):
        budget_amount = float(obj.amount)
        if budget_amount <= 0:
            return 0.0
        return round((self._get_spent(obj) / budget_amount) * 100, 1)

    def get_status(self, obj):
        pct = self.get_utilization_pct(obj)
        if pct >= 100:
            return "exceeded"
        if pct >= obj.alert_threshold_pct:
            return "warning"
        return "on_track"

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Budget amount must be greater than zero.")
        return value

    def validate_category(self, value):
        if value:
            if value.user != self.context["request"].user:
                raise serializers.ValidationError("Invalid category selected.")
            if value.type != "expense":
                raise serializers.ValidationError("Budgets can only be set for expense categories.")
        return value

    def validate(self, attrs):
        user = self.context["request"].user
        category = attrs.get("category", getattr(self.instance, "category", None))
        month = attrs.get("month", getattr(self.instance, "month", None))
        year = attrs.get("year", getattr(self.instance, "year", None))

        qs = Budget.objects.filter(user=user, month=month, year=year)
        if category is None:
            qs = qs.filter(category__isnull=True)
        else:
            qs = qs.filter(category=category)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            label = category.name if category else "Overall Monthly Budget"
            raise serializers.ValidationError(
                f"A budget for '{label}' already exists for {month:02d}/{year}."
            )
        return attrs

