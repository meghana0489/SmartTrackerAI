from django.urls import path
from .views import (
    AIStatusView,
    BudgetRecommendationsView,
    ChatAskView,
    ChatHistoryView,
    ReceiptScanConfirmView,
    ReceiptScanListCreateView,
    SpendingAnalysisView,
)

urlpatterns = [
    path("status/", AIStatusView.as_view(), name="ai-status"),
    path("chat/history/", ChatHistoryView.as_view(), name="ai-chat-history"),
    path("chat/ask/", ChatAskView.as_view(), name="ai-chat-ask"),
    path("spending-analysis/", SpendingAnalysisView.as_view(), name="ai-spending-analysis"),
    path("budget-recommendations/", BudgetRecommendationsView.as_view(), name="ai-budget-recommendations"),
    path("receipts/", ReceiptScanListCreateView.as_view(), name="ai-receipts"),
    path("receipts/<int:pk>/confirm/", ReceiptScanConfirmView.as_view(), name="ai-receipt-confirm"),
    path("receipts/<int:pk>/", ReceiptScanConfirmView.as_view(), name="ai-receipt-detail"),
]

