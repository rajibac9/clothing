from rest_framework import serializers

from apps.tenants.models import Tenant, TenantStatus

from .models import PlatformEvent


class OneLine(serializers.CharField):
    """It goes into the subject of an email."""

    def to_internal_value(self, data):
        return " ".join(super().to_internal_value(data).split())


class OwnerSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    first_name = OneLine(max_length=150, required=False, allow_blank=True)
    last_name = OneLine(max_length=150, required=False, allow_blank=True)
    phone = OneLine(max_length=32, required=False, allow_blank=True)


class NewShopSerializer(serializers.Serializer):
    name = OneLine(max_length=120)
    city = OneLine(max_length=100, required=False, allow_blank=True, default="")
    owner = OwnerSerializer()


class StatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[TenantStatus.ACTIVE, TenantStatus.SUSPENDED])
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")

    def validate(self, data):
        if data["status"] == TenantStatus.SUSPENDED and not data["note"]:
            raise serializers.ValidationError({"note": "Write why, so the next person knows."})
        return data


class EventSerializer(serializers.ModelSerializer):
    what = serializers.CharField(source="get_kind_display")
    who = serializers.SerializerMethodField()
    shop = serializers.UUIDField(source="tenant.public_id")
    shop_name = serializers.CharField(source="tenant.name")

    class Meta:
        model = PlatformEvent
        fields = ["id", "kind", "what", "who", "shop", "shop_name", "note", "at"]

    def get_who(self, event):
        return event.actor.get_full_name() if event.actor else "Someone who has left"


class ShopRowSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id")
    city = serializers.SerializerMethodField()
    sites = serializers.SerializerMethodField()
    owners = serializers.SerializerMethodField()
    waiting_orders = serializers.IntegerField()
    online_orders = serializers.IntegerField()
    last_order_at = serializers.DateTimeField()
    sales = serializers.DecimalField(max_digits=18, decimal_places=2, help_text="The last 30 days.")

    class Meta:
        model = Tenant
        fields = ["id", "name", "email", "phone", "city", "status", "created_at", "owners", "sites", "waiting_orders", "online_orders", "last_order_at", "sales"]

    def get_city(self, tenant):
        return getattr(getattr(tenant, "business_profile", None), "city", "")

    def get_sites(self, tenant):
        profile = getattr(tenant, "business_profile", None)
        return [{"domain": s.domain, "is_active": s.is_active, "last_seen_at": s.last_seen_at} for s in (profile.connected_sites if profile else [])]

    def get_owners(self, tenant):
        return [
            {
                "email": m.user.email,
                "name": f"{m.user.first_name} {m.user.last_name}".strip(),
                "phone": m.user.phone,
                "last_login": m.user.last_login,
                "has_password": m.user.has_usable_password(),
            }
            for m in tenant.owners
        ]
