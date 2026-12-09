from django.conf import settings
from django.db import models

User = settings.AUTH_USER_MODEL


class Document(models.Model):
    class Status(models.TextChoices):
        READY = "ready", "Ready"
        FAILED = "failed", "Failed"

    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="documents")
    title = models.CharField(max_length=200)
    file = models.FileField(upload_to="docs/")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.FAILED)
    error = models.CharField(max_length=255, blank=True)
    size = models.PositiveIntegerField(default=0)
    pages = models.PositiveIntegerField(default=0)
    chunks = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Conversation(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="conversations")
    title = models.CharField(max_length=120, default="New chat")
    documents = models.ManyToManyField(Document, blank=True, related_name="conversations")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class Message(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    role = models.CharField(max_length=10)  # "user" or "assistant"
    content = models.TextField()
    sources = models.JSONField(default=list, blank=True)
    mode = models.CharField(max_length=20, blank=True)  # llm / extractive / no_context
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
