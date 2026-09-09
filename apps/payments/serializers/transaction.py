from decimal import Decimal

from rest_framework import serializers

from ..models import PaymentTransaction


class PaymentTransactionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    payment_id = serializers.UUIDField(source="payment.public_id", read_only=True)
    payment_method_name = serializers.CharField(source="payment_method.name", read_only=True)
    provider_name = serializers.CharField(source="provider.name", read_only=True, allow_null=True)
    refund_of_id = serializers.UUIDField(source="refund_of.public_id", read_only=True, allow_null=True)
    created_by_email = serializers.SerializerMethodField()

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "payment_id",
            "transaction_number",
            "transaction_type",
            "payment_method_name",
            "provider_name",
            "amount",
            "currency",
            "status",
            "amount_tendered",
            "change_amount",
            "provider_transaction_id",
            "provider_reference",
            "internal_reference",
            "failure_code",
            "failure_message",
            "refund_of_id",
            "refund_reason",
            "created_by_email",
            "initiated_at",
            "completed_at",
            "failed_at",
        ]
        read_only_fields = fields

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None


class ProcessPaymentSerializer(serializers.Serializer):
    payment_method_id = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    amount_tendered = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False, allow_null=True)
    provider_id = serializers.UUIDField(required=False, allow_null=True)
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    internal_reference = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class CreateRefundSerializer(serializers.Serializer):
    transaction_id = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
