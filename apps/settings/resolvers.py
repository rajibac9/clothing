from apps.businesses.models import BusinessProfile


def resolve_business(tenant):
    if tenant is None:
        return None
    return BusinessProfile.objects.filter(tenant=tenant).first()
