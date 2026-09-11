from rest_framework import serializers

from ..models import LoyaltyPointTransaction


class LoyaltyPointTransactionSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source="pk", read_only=True)
    account_id = serializers.UUIDField(source="loyalty_account.public_id", read_only=True)

    class Meta:
        model = LoyaltyPointTransaction
        fields = [
            "id", "account_id", "transaction_type", "points", "balance_after", "source_amount",
            "reference_type", "reference_id", "description", "expires_at", "created_at",
        ]
        read_only_fields = fields
