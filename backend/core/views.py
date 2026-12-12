from pathlib import Path

from django.conf import settings
from django.http import JsonResponse
from rest_framework import generics, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from .ai import call_ai
from .extract import extract_pages
from .models import Conversation, Document, Message
from .serializers import (ConversationDetailSerializer, ConversationSerializer, DocumentSerializer,
                          EmailTokenObtainPairSerializer, MessageSerializer, RegisterSerializer, UserSerializer)


def health_check(request):
    return JsonResponse({"ok": True})


class EmailTokenObtainPairView(TokenObtainPairView):
    serializer_class = EmailTokenObtainPairSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class MeView(generics.RetrieveAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user


class DocumentViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin,
                      viewsets.GenericViewSet):
    serializer_class = DocumentSerializer
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return Document.objects.filter(owner=self.request.user)

    def create(self, request):
        f = request.FILES.get("file")
        if not f:
            raise ValidationError({"file": "Choose a file to upload."})
        if f.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
            raise ValidationError({"file": f"File is too large (max {settings.MAX_UPLOAD_MB} MB)."})
        if self.get_queryset().count() >= settings.MAX_DOCS_PER_USER:
            raise ValidationError({"file": f"Document limit reached ({settings.MAX_DOCS_PER_USER}). Delete one first."})
        try:
            pages = extract_pages(f, f.name)
        except ValueError as e:
            raise ValidationError({"file": str(e)})
        except Exception:
            raise ValidationError({"file": "Could not read this file. It may be corrupted or password protected."})
        f.seek(0)
        doc = Document.objects.create(owner=request.user, file=f, size=f.size, pages=len(pages),
                                      title=(request.data.get("title") or Path(f.name).stem)[:200])
        try:
            doc.chunks = call_ai("POST", "/ingest", {"doc_id": doc.id, "title": doc.title, "pages": pages})["chunks"]
            doc.status = Document.Status.READY
        except APIException as e:
            doc.error = str(e.detail)[:250]
        doc.save()
        return Response(DocumentSerializer(doc).data, status=201)

    def perform_destroy(self, instance):
        try:
            call_ai("DELETE", f"/documents/{instance.id}")
        except APIException:
            pass  # index cleanup is best effort
        instance.file.delete(save=False)
        instance.delete()


class ConversationViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "delete"]
    parser_classes = [JSONParser]
    throttle_scope = None  # set per-action on `ask`

    def get_queryset(self):
        return Conversation.objects.filter(owner=self.request.user)

    def get_serializer_class(self):
        return ConversationDetailSerializer if self.action == "retrieve" else ConversationSerializer

    def _set_documents(self, conv):
        ids = self.request.data.get("document_ids")
        if isinstance(ids, list):
            conv.documents.set(Document.objects.filter(owner=self.request.user, id__in=ids))

    def perform_create(self, serializer):
        self._set_documents(serializer.save(owner=self.request.user))

    def perform_update(self, serializer):
        self._set_documents(serializer.save())

    @action(detail=True, methods=["post"], throttle_classes=[ScopedRateThrottle], throttle_scope="ask")
    def ask(self, request, pk=None):
        conv = self.get_object()
        question = (request.data.get("question") or "").strip()
        if not question:
            raise ValidationError({"question": "Type a question first."})
        if len(question) > 2000:
            raise ValidationError({"question": "Question is too long (max 2000 characters)."})
        docs = conv.documents.filter(status="ready") if conv.documents.exists() else Document.objects.filter(owner=request.user, status="ready")
        if not docs.exists():
            raise ValidationError({"question": "Upload at least one document before asking questions."})
        history = [{"role": m.role, "content": m.content} for m in conv.messages.order_by("-id")[:6]][::-1]
        result = call_ai("POST", "/chat", {"question": question, "doc_ids": [d.id for d in docs], "history": history})
        user_msg = Message.objects.create(conversation=conv, role="user", content=question)
        bot_msg = Message.objects.create(conversation=conv, role="assistant", content=result["answer"],
                                         sources=result.get("sources", []), mode=result.get("mode", ""))
        if conv.title == "New chat":
            conv.title = question[:60]
        conv.save()
        return Response({"user": MessageSerializer(user_msg).data, "assistant": MessageSerializer(bot_msg).data})
