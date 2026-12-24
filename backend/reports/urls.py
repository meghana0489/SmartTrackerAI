from django.urls import path
from .views import (
    CategoryBreakdownView,
    DashboardSummaryView,
    ExpensePredictionView,
    ExportTransactionsCSVView,
    MonthlyTrendsView,
)

urlpatterns = [
    path("dashboard/", DashboardSummaryView.as_view(), name="reports-dashboard"),
    path("monthly-trends/", MonthlyTrendsView.as_view(), name="reports-monthly-trends"),
    path("category-breakdown/", CategoryBreakdownView.as_view(), name="reports-category-breakdown"),
    path("expense-prediction/", ExpensePredictionView.as_view(), name="reports-expense-prediction"),
    path("export-csv/", ExportTransactionsCSVView.as_view(), name="reports-export-csv"),
]

