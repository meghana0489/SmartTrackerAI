from django.db.models import Count, Q, Sum
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Category, Transaction
from .serializers import CategorySerializer, TransactionSerializer
from .signals import ensure_default_categories


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        # Ensure defaults exist if user was created via shell/admin without signal
        if not Category.objects.filter(user=user).exists():
            ensure_default_categories(user)
        qs = Category.objects.filter(user=user).annotate(
            transaction_count=Count("transactions")
        )
        cat_type = self.request.query_params.get("type")
        if cat_type in ("income", "expense"):
            qs = qs.filter(type=cat_type)
        return qs.order_by("type", "name")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user, is_default=False)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        # Keep transactions intact (SET_NULL via FK)
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)


class TransactionViewSet(viewsets.ModelViewSet):
    serializer_class = TransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = (
            Transaction.objects.filter(user=self.request.user)
            .select_related("category")
        )
        params = self.request.query_params

        tx_type = params.get("type")
        if tx_type in ("income", "expense"):
            qs = qs.filter(type=tx_type)

        category = params.get("category")
        if category and category.isdigit():
            qs = qs.filter(category_id=int(category))

        payment_method = params.get("payment_method")
        if payment_method:
            qs = qs.filter(payment_method=payment_method)

        start_date = params.get("start_date")
        if start_date:
            qs = qs.filter(date__gte=start_date)

        end_date = params.get("end_date")
        if end_date:
            qs = qs.filter(date__lte=end_date)

        month = params.get("month")
        year = params.get("year")
        if year and year.isdigit():
            qs = qs.filter(date__year=int(year))
        if month and month.isdigit():
            qs = qs.filter(date__month=int(month))

        search = params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(category__name__icontains=search)
            )

        ordering = params.get("ordering", "-date")
        allowed_ordering = {
            "date": ("date", "created_at"),
            "-date": ("-date", "-created_at"),
            "amount": ("amount",),
            "-amount": ("-amount",),
            "title": ("title",),
            "-title": ("-title",),
        }
        order_fields = allowed_ordering.get(ordering, ("-date", "-created_at"))
        return qs.order_by(*order_fields)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        qs = self.filter_queryset(self.get_queryset())
        totals = qs.aggregate(
            total_income=Sum("amount", filter=Q(type="income")),
            total_expense=Sum("amount", filter=Q(type="expense")),
        )
        income = float(totals["total_income"] or 0)
        expense = float(totals["total_expense"] or 0)
        return Response(
            {
                "total_income": round(income, 2),
                "total_expense": round(expense, 2),
                "net": round(income - expense, 2),
                "count": qs.count(),
            }
        )

