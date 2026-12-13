from django.contrib import admin
from django.urls import include, path
from core.views import health_check

urlpatterns = [
    # Render's default service probe checks `/`; return 200 instead of leaving
    # the web service looking unhealthy while its API routes are available.
    path("", health_check),
    path("admin/", admin.site.urls),
    path("api/", include("core.urls")),
    path("health/", health_check),
]
