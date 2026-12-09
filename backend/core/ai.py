import requests
from django.conf import settings
from rest_framework.exceptions import APIException


class AIUnavailable(APIException):
    status_code = 503
    default_detail = "The RAG service is unavailable."


def call_ai(method, path, payload=None):
    """Call the FastAPI RAG service (authenticated with a shared service key)."""
    try:
        r = requests.request(method, f"{settings.AI_SERVICE_URL}{path}", json=payload,
                             headers={"X-Service-Key": settings.AI_SERVICE_KEY}, timeout=120)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as exc:
        raise AIUnavailable(f"RAG service error: {exc}")
