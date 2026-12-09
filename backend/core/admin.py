from django.contrib import admin
from .models import Conversation, Document, Message

for m in (Document, Conversation, Message):
    admin.site.register(m)
