from decimal import Decimal

from rest_framework import serializers

from ..models import CashMovement, POSSession


class CashMovementSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    created_by_email = serializers.SerializerMethodField()

    class Meta:
        model = CashMovement
        fields = ["id", "movement_type", "amount", "reason", "reference", "created_by_email", "created_at"]
        read_only_fields = fields

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None


class CashMovementInputSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


class POSSessionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    register_id = serializers.UUIDField(source="register.public_id", read_only=True)
    register_name = serializers.CharField(source="register.name", read_only=True)
    cashier_email = serializers.CharField(source="cashier.email", read_only=True)
    closed_by_email = serializers.SerializerMethodField()
    is_open = serializers.BooleanField(read_only=True)

    class Meta:
        model = POSSession
        fields = [
            "id",
            "register_id",
            "register_name",
            "cashier_email",
            "closed_by_email",
            "status",
            "is_open",
            "opening_cash",
            "expected_cash",
            "closing_cash",
            "cash_difference",
            "notes",
            "opened_at",
            "closed_at",
        ]
        read_only_fields = fields

    def get_closed_by_email(self, obj):
        return obj.closed_by.email if obj.closed_by_id else None


class POSSessionOpenSerializer(serializers.Serializer):
    register_id = serializers.UUIDField()
    opening_cash = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class POSSessionCloseSerializer(serializers.Serializer):
    closing_cash = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    notes = serializers.CharField(required=False, allow_blank=True)


class POSSessionSummarySerializer(serializers.Serializer):
    """Shapes the plain dict `services/sessions.py:calculate_session_summary()`
    returns — not a ModelSerializer, since this isn't one row of any
    single model (spec section 31: "expose only the POS session summary
    required by POS", not a reporting module)."""

    number_of_sales = serializers.IntegerField()
    gross_sales = serializers.DecimalField(max_digits=14, decimal_places=4)
    discounts = serializers.DecimalField(max_digits=14, decimal_places=4)
    taxes = serializers.DecimalField(max_digits=14, decimal_places=4)
    net_sales = serializers.DecimalField(max_digits=14, decimal_places=4)
    cash_sales = serializers.DecimalField(max_digits=14, decimal_places=4)
    opening_cash = serializers.DecimalField(max_digits=14, decimal_places=4)
    cash_in = serializers.DecimalField(max_digits=14, decimal_places=4)
    cash_out = serializers.DecimalField(max_digits=14, decimal_places=4)
    expected_cash = serializers.DecimalField(max_digits=14, decimal_places=4)
    closing_cash = serializers.DecimalField(max_digits=14, decimal_places=4, allow_null=True)
    cash_difference = serializers.DecimalField(max_digits=14, decimal_places=4, allow_null=True)
    cashier = serializers.SerializerMethodField()
    register = serializers.SerializerMethodField()
    branch = serializers.SerializerMethodField()
    warehouse = serializers.SerializerMethodField()
    opened_at = serializers.DateTimeField()
    closed_at = serializers.DateTimeField(allow_null=True)

    def get_cashier(self, obj):
        return obj["cashier"].email

    def get_register(self, obj):
        return obj["register"].name

    def get_branch(self, obj):
        return obj["branch"].name if obj["branch"] else None

    def get_warehouse(self, obj):
        return obj["warehouse"].name
