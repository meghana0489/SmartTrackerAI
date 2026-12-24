from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


DEFAULT_CATEGORIES = [
    # Expense categories
    ("Food & Dining", "expense", "utensils", "#F97316"),
    ("Groceries", "expense", "shopping-cart", "#22C55E"),
    ("Transportation", "expense", "car", "#38BDF8"),
    ("Housing & Rent", "expense", "home", "#8B5CF6"),
    ("Utilities & Bills", "expense", "zap", "#EAB308"),
    ("Shopping", "expense", "shopping-bag", "#EC4899"),
    ("Entertainment", "expense", "film", "#A855F7"),
    ("Health & Medical", "expense", "heart-pulse", "#EF4444"),
    ("Education", "expense", "graduation-cap", "#06B6D4"),
    ("Travel", "expense", "plane", "#6366F1"),
    ("Subscriptions", "expense", "repeat", "#14B8A6"),
    ("Other Expense", "expense", "tag", "#64748B"),
    # Income categories
    ("Salary", "income", "briefcase", "#10B981"),
    ("Freelance", "income", "laptop", "#3B82F6"),
    ("Investments", "income", "trending-up", "#8B5CF6"),
    ("Bonus", "income", "gift", "#F59E0B"),
    ("Refund", "income", "rotate-ccw", "#06B6D4"),
    ("Other Income", "income", "plus-circle", "#64748B"),
]


class Category(models.Model):
    TYPE_CHOICES = [
        ("income", "Income"),
        ("expense", "Expense"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="categories"
    )
    name = models.CharField(max_length=80)
    type = models.CharField(max_length=10, choices=TYPE_CHOICES, default="expense")
    icon = models.CharField(max_length=40, default="tag")
    color = models.CharField(max_length=20, default="#6366F1")
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "smartspend_categories"
        ordering = ["type", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "name", "type"], name="unique_user_category_type"
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.type})"


class Transaction(models.Model):
    TYPE_CHOICES = [
        ("income", "Income"),
        ("expense", "Expense"),
    ]
    PAYMENT_CHOICES = [
        ("card", "Card"),
        ("bank", "Bank Transfer"),
        ("cash", "Cash"),
        ("upi", "UPI / Digital Wallet"),
        ("other", "Other"),
    ]
    SOURCE_CHOICES = [
        ("manual", "Manual"),
        ("receipt", "Receipt Scanner"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="transactions"
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transactions",
    )
    type = models.CharField(max_length=10, choices=TYPE_CHOICES)
    amount = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(0.01)]
    )
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    date = models.DateField(db_index=True)
    payment_method = models.CharField(
        max_length=20, choices=PAYMENT_CHOICES, default="card"
    )
    is_recurring = models.BooleanField(default=False)
    source = models.CharField(max_length=15, choices=SOURCE_CHOICES, default="manual")
    receipt_image = models.ImageField(upload_to="receipts/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "smartspend_transactions"
        ordering = ["-date", "-created_at"]
        indexes = [
            models.Index(fields=["user", "-date"]),
            models.Index(fields=["user", "type", "date"]),
        ]

    def __str__(self):
        return f"{self.title} ({self.type}: {self.amount})"

