"""
Authentication API views.

    POST /api/v1/auth/register/
    POST /api/v1/auth/login/
    POST /api/v1/auth/token/refresh/
    POST /api/v1/auth/logout/
    GET  /api/v1/auth/me/
    POST /api/v1/auth/email/verify/
    POST /api/v1/auth/email/resend/
    POST /api/v1/auth/password/forgot/
    POST /api/v1/auth/password/reset/
    POST /api/v1/auth/password/change/

Every view is thin: request-shape validation lives in serializers.py,
the actual security-sensitive logic lives in services.py. Every response
goes through SuccessEnvelopeMixin (common/) for the standard
{"success", "message", "data"} shape.
"""

from django.contrib.auth import get_user_model
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from .cookies import clear_refresh_cookie, get_refresh_cookie, set_refresh_cookie
from .serializers import (
    EmailResendSerializer,
    EmailVerifySerializer,
    LoginSerializer,
    PasswordChangeSerializer,
    PasswordForgotSerializer,
    PasswordResetSerializer,
    RegisterSerializer,
    UserSerializer,
)
from .services import AuthService

User = get_user_model()


class BearerChallengeMixin:
    """DRF turns a 401 into a 403 when a view has no authenticator to name
    in WWW-Authenticate. Login and token refresh have none on purpose, but a
    wrong password or a dead token is still a 401."""

    def get_authenticate_header(self, request):
        return 'Bearer realm="api"'


class RegisterView(SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.register_user(**serializer.validated_data)
        return Response({"message": "Account created successfully. Please check your email to verify your address."})


class LoginView(BearerChallengeMixin, SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user, access, refresh_str = AuthService.login(request=request, **serializer.validated_data)

        response = Response(
            {
                "message": "Login successful.",
                "access": access,
                "user": UserSerializer(user).data,
            }
        )
        set_refresh_cookie(response, refresh_str)
        return response


class TokenRefreshView(BearerChallengeMixin, SuccessEnvelopeMixin, APIView):
    """Reads the refresh token from the HttpOnly cookie — never from the
    request body — so a token that was never exposed to JavaScript never
    needs to be handled by JavaScript either."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "token_refresh"

    def post(self, request):
        refresh_token_str = get_refresh_cookie(request)
        if not refresh_token_str:
            raise ValidationError({"detail": "No refresh token cookie was provided."})

        access, new_refresh = AuthService.refresh_access_token(refresh_token_str)

        response = Response({"access": access})
        if new_refresh:
            set_refresh_cookie(response, new_refresh)
        return response


class LogoutView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        all_devices = bool(request.data.get("all_devices", False))
        AuthService.logout(
            refresh_token_str=get_refresh_cookie(request),
            user=request.user,
            all_devices=all_devices,
        )
        response = Response({"message": "Logged out."})
        clear_refresh_cookie(response)
        return response


class MeView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class EmailVerifyView(SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = EmailVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.verify_email(**serializer.validated_data)
        return Response({"message": "Email verified successfully."})


class EmailResendView(SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "email_verify_resend"

    def post(self, request):
        serializer = EmailResendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.resend_verification(**serializer.validated_data)
        return Response({"message": "If that account exists and isn't already verified, a verification email has been sent."})


class PasswordForgotView(SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset"

    def post(self, request):
        serializer = PasswordForgotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.request_password_reset(**serializer.validated_data)
        return Response({"message": "If an account with that email exists, password reset instructions have been sent."})


class PasswordResetView(SuccessEnvelopeMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset"

    def post(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.reset_password(**serializer.validated_data)
        return Response({"message": "Password reset successfully. Please log in again."})


class PasswordChangeView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        AuthService.change_password(user=request.user, **serializer.validated_data)
        response = Response({"message": "Password changed successfully. Please log in again."})
        clear_refresh_cookie(response)
        return response
