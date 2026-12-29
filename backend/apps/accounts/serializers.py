"""
Authentication serializers.

Deliberately explicit `fields` lists everywhere (never `fields = "__all__"`)
— this is exactly the kind of model where an accidental extra field
(password hash, is_staff, is_superuser) leaking into a response would be
a real security incident.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """The authenticated user's own safe profile — used by /me, and
    embedded in the login/register response. Never includes password,
    is_staff, is_superuser, or status: this is a profile, not an
    authorization payload. `is_platform_admin` only tells the app which
    screens to open with; the server checks every request itself."""

    id = serializers.UUIDField(source="public_id", read_only=True)
    email_verified = serializers.BooleanField(source="is_email_verified", read_only=True)
    is_platform_admin = serializers.BooleanField(source="is_superuser", read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "phone", "email_verified", "is_platform_admin", "created_at"]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")

    def validate_password(self, value):
        # Runs Django's configured AUTH_PASSWORD_VALIDATORS. Errors come
        # back as a plain list of messages under the `password` field —
        # exactly what a registration form needs to display inline.
        validate_password(value)
        return value


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class EmailVerifySerializer(serializers.Serializer):
    token = serializers.CharField()


class EmailResendSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordForgotSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        validate_password(value, user=self.context["request"].user)
        return value
