from rest_framework import serializers

from ..models import CustomerAddress, CustomerAddressType


class CustomerAddressSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    customer_id = serializers.UUIDField(source="customer.public_id", read_only=True)

    class Meta:
        model = CustomerAddress
        fields = [
            "id",
            "customer_id",
            "address_type",
            "label",
            "recipient_name",
            "address_line_1",
            "address_line_2",
            "city",
            "state_province",
            "postal_code",
            "country",
            "phone",
            "is_primary",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class CustomerAddressWriteSerializer(serializers.Serializer):
    address_type = serializers.ChoiceField(choices=CustomerAddressType.choices, required=False)
    label = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    recipient_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    country = serializers.CharField(max_length=2, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    is_primary = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False)
