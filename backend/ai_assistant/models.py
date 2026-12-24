from django.conf import settings
from django.db import models
from transactions.models import Category, Transaction


class ChatMessage(models.Model):
    ROLE_CHOICES = [
        ("user", "User"),
        ("assistant", "Assistant"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ai_messages"
    )
    role = models.CharField(max_length=12, choices=ROLE_CHOICES)
    content = models.TextField()
    used_ai = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "smartspend_chat_messages"
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.role} @ {self.created_at:%Y-%m-%d %H:%M}"


class ReceiptScan(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending Review"),
        ("saved", "Saved as Transaction"),
        ("failed", "Extraction Failed"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="receipt_scans"
    )
    image = models.ImageField(upload_to="receipts/")
    merchant_name = models.CharField(max_length=160, blank=True, default="")
    purchase_date = models.DateField(null=True, blank=True)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=10, blank=True, default="")
    suggested_category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, blank=True, related_name="receipt_scans"
    )
    suggested_category_name = models.CharField(max_length=80, blank=True, default="")
    items = models.JSONField(default=list, blank=True)
    raw_notes = models.TextField(blank=True, default="")
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default="pending")
    transaction = models.ForeignKey(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name="receipt_scan"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "smartspend_receipt_scans"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Receipt: {self.merchant_name or 'Unknown'} ({self.status})"

