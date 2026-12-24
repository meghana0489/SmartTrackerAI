from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def api_root(request):
    return JsonResponse(
        {
            "service": "SmartSpend AI Backend API",
            "status": "running",
            "frontend_url": "http://localhost:5173",
            "database_engine": settings.DATABASES["default"]["ENGINE"].split(".")[-1],
            "gemini_configured": bool(settings.GEMINI_API_KEY),
            "endpoints": {
                "health": "/api/health/",
                "auth": "/api/auth/",
                "transactions": "/api/transactions/",
                "categories": "/api/categories/",
                "budgets": "/api/budgets/",
                "reports": "/api/reports/",
                "ai": "/api/ai/",
                "admin": "/admin/",
            },
        }
    )


def health_check(request):
    gemini_configured = bool(settings.GEMINI_API_KEY)
    return JsonResponse(
        {
            "status": "ok",
            "service": "SmartSpend AI Backend",
            "database_engine": settings.DATABASES["default"]["ENGINE"].split(".")[-1],
            "gemini_configured": gemini_configured,
        }
    )


urlpatterns = [
    path("", api_root, name="api-root"),
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("transactions.urls")),
    path("api/budgets/", include("budgets.urls")),
    path("api/ai/", include("ai_assistant.urls")),
    path("api/reports/", include("reports.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

