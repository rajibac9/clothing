from rest_framework import serializers

from ..models import AccountingAccountMapping


class AccountingAccountMappingSerializer(serializers.ModelSerializer):
    account_id = serializers.UUIDField(source="account.public_id", read_only=True)
    account_code = serializers.CharField(source="account.code", read_only=True)
    account_name = serializers.CharField(source="account.name", read_only=True)

    class Meta:
        model = AccountingAccountMapping
        fields = ["mapping_type", "account_id", "account_code", "account_name", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class SetAccountMappingSerializer(serializers.Serializer):
    mapping_type = serializers.ChoiceField(choices=AccountingAccountMapping._meta.get_field("mapping_type").choices)
    account_id = serializers.UUIDField()
