from rest_framework import serializers

from ..models import ExpensePayee


class ExpensePayeeSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = ExpensePayee
        fields = ["id", "name", "payee_type", "email", "phone", "tax_number", "address", "notes", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class ExpensePayeeCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    payee_type = serializers.ChoiceField(choices=ExpensePayee._meta.get_field("payee_type").choices, required=False, default="other")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    address = serializers.CharField(required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class ExpensePayeeUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    payee_type = serializers.ChoiceField(choices=ExpensePayee._meta.get_field("payee_type").choices, required=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
