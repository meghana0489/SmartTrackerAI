from rest_framework import serializers
from .models import Category, Transaction


class CategorySerializer(serializers.ModelSerializer):
    transaction_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "type",
            "icon",
            "color",
            "is_default",
            "transaction_count",
            "created_at",
        ]
        read_only_fields = ["id", "is_default", "transaction_count", "created_at"]

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Category name cannot be empty.")
        return cleaned

    def validate(self, attrs):
        user = self.context["request"].user
        name = attrs.get("name", getattr(self.instance, "name", ""))
        cat_type = attrs.get("type", getattr(self.instance, "type", "expense"))
        qs = Category.objects.filter(user=user, name__iexact=name, type=cat_type)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                {"name": f"A {cat_type} category named '{name}' already exists."}
            )
        return attrs


class TransactionSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_color = serializers.CharField(source="category.color", read_only=True)
    category_icon = serializers.CharField(source="category.icon", read_only=True)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, coerce_to_string=False)

    class Meta:
        model = Transaction
        fields = [
            "id",
            "title",
            "amount",
            "type",
            "category",
            "category_name",
            "category_color",
            "category_icon",
            "description",
            "date",
            "payment_method",
            "is_recurring",
            "source",
            "receipt_image",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "category_name",
            "category_color",
            "category_icon",
            "source",
            "created_at",
            "updated_at",
        ]

    def validate_title(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Title / merchant name is required.")
        return cleaned

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value

    def validate_category(self, value):
        if value and value.user != self.context["request"].user:
            raise serializers.ValidationError("Invalid category selected.")
        return value

    def validate(self, attrs):
        category = attrs.get("category", getattr(self.instance, "category", None))
        tx_type = attrs.get("type", getattr(self.instance, "type", None))
        if category and tx_type and category.type != tx_type:
            raise serializers.ValidationError(
                {"category": f"Selected category is for {category.type}, not {tx_type}."}
            )
        return attrs

