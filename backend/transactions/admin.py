from django.contrib import admin
from .models import Category, Transaction


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "type", "user", "color", "is_default")
    list_filter = ("type", "is_default")
    search_fields = ("name", "user__email")


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ("title", "type", "amount", "category", "date", "user", "source")
    list_filter = ("type", "source", "payment_method", "date")
    search_fields = ("title", "description", "user__email")

