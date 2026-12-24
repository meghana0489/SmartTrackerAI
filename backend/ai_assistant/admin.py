from django.contrib import admin
from .models import ChatMessage, ReceiptScan


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "used_ai", "created_at")
    list_filter = ("role", "used_ai")


@admin.register(ReceiptScan)
class ReceiptScanAdmin(admin.ModelAdmin):
    list_display = ("merchant_name", "total_amount", "purchase_date", "status", "user")
    list_filter = ("status",)

