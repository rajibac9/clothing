from django.conf import settings
from django.core.mail import send_mail


def send_owner_welcome(user, shop_name, token=None):
    """`token` is for someone who has no password yet."""
    if token:
        days = settings.AUTH_INVITE_TOKEN_TIMEOUT // 86400
        way_in = f"Choose your password here. The link works for {days} days:\n\n{settings.FRONTEND_URL}/reset-password?welcome=1&token={token}\n\nThen sign in with this email address."
    else:
        way_in = f"Sign in with the password you already have:\n\n{settings.FRONTEND_URL}/login"
    send_mail(
        subject=f"{shop_name}: your shop is ready",
        message=f"Namaste {user.first_name or user.email},\n\nYou are an owner of {shop_name}.\n\n{way_in}\n\nIf you don't know this shop, you can ignore this email.\n",
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )
