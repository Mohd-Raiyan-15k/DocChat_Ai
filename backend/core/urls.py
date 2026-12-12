from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

router = DefaultRouter()
router.register("documents", views.DocumentViewSet, basename="document")
router.register("conversations", views.ConversationViewSet, basename="conversation")

urlpatterns = [
    path("health/", views.health_check),
    path("auth/register/", views.RegisterView.as_view()),
    path("auth/login/", views.EmailTokenObtainPairView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", views.MeView.as_view()),
    path("", include(router.urls)),
]
