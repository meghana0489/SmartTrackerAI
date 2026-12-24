from rest_framework import serializers
from .models import ChatMessage, ReceiptScan


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ["id", "role", "content", "used_ai", "created_at"]
        read_only_fields = ["id", "role", "used_ai", "created_at"]


class ReceiptScanSerializer(serializers.ModelSerializer):
    suggested_category_color = serializers.CharField(
        source="suggested_category.color", read_only=True
    )
    total_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, coerce_to_string=False, allow_null=True, required=False
    )

    class Meta:
        model = ReceiptScan
        fields = [
            "id",
            "image",
            "merchant_name",
            "purchase_date",
            "total_amount",
            "currency",
            "suggested_category",
            "suggested_category_name",
            "suggested_category_color",
            "items",
            "raw_notes",
            "status",
            "transaction",
            "created_at",
        ]
        read_only_fields = ["id", "status", "transaction", "created_at"]

