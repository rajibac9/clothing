from rest_framework import serializers

from ..models import Payment
from .transaction import PaymentTransactionSerializer


class PaymentSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    sales_order_id = serializers.UUIDField(source="sales_order.public_id", read_only=True)
    sales_order_number = serializers.CharField(source="sales_order.order_number", read_only=True)
    remaining_amount = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    refundable_amount = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    created_by_email = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "sales_order_id",
            "sales_order_number",
            "amount_due",
            "amount_paid",
            "amount_refunded",
            "remaining_amount",
            "refundable_amount",
            "currency",
            "status",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None


class PaymentCreateSerializer(serializers.Serializer):
    sales_order_id = serializers.UUIDField()


class PaymentWithTransactionsSerializer(PaymentSerializer):
    """The detail-view shape (spec section 39) — a `Payment` plus its
    full `PaymentTransaction` history, so a client never has to make a
    second round-trip to see how a balance was reached."""

    transactions = PaymentTransactionSerializer(many=True, read_only=True)

    class Meta(PaymentSerializer.Meta):
        fields = PaymentSerializer.Meta.fields + ["transactions"]
        read_only_fields = fields
