from django.contrib.auth.models import User
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Conversation, Document, Message


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    username = serializers.CharField(required=False)
    email = serializers.EmailField(required=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # SimpleJWT recreates its username field during initialization, so
        # reapply required=False after the parent has built the fields.
        self.fields[User.USERNAME_FIELD].required = False

    def validate(self, attrs):
        email = attrs.pop("email", "").strip()
        username = attrs.pop("username", "").strip()

        if email:
            user = User.objects.filter(email__iexact=email).first()
            if not user:
                raise serializers.ValidationError({"email": "Invalid email or password."})
            attrs["username"] = user.get_username()
        elif username:
            attrs["username"] = username
        else:
            raise serializers.ValidationError({"email": "Enter your email or username."})

        return super().validate(attrs)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ["username", "email", "password"]
        extra_kwargs = {"email": {"required": True}}

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, data):
        return User.objects.create_user(**data)


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = ["id", "title", "status", "error", "size", "pages", "chunks", "created_at"]


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ["id", "role", "content", "sources", "mode", "created_at"]


class ConversationSerializer(serializers.ModelSerializer):
    document_ids = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ["id", "title", "document_ids", "updated_at"]

    def get_document_ids(self, obj):
        return list(obj.documents.values_list("id", flat=True))


class ConversationDetailSerializer(ConversationSerializer):
    messages = MessageSerializer(many=True, read_only=True)

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["messages"]
