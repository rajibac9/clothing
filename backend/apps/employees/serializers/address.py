from rest_framework import serializers

from ..models import EmployeeAddress


class EmployeeAddressSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)

    class Meta:
        model = EmployeeAddress
        fields = [
            "id", "address_type", "label", "address_line_1", "address_line_2", "city", "state_province",
            "postal_code", "country", "is_primary", "is_active", "created_at", "updated_at",
        ]
        read_only_fields = fields


class EmployeeAddressCreateSerializer(serializers.Serializer):
    address_type = serializers.ChoiceField(choices=EmployeeAddress._meta.get_field("address_type").choices, required=False, default="home")
    label = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    country = serializers.CharField(max_length=2, required=False, allow_blank=True, default="")
    is_primary = serializers.BooleanField(required=False, default=False)


class EmployeeAddressUpdateSerializer(serializers.Serializer):
    address_type = serializers.ChoiceField(choices=EmployeeAddress._meta.get_field("address_type").choices, required=False)
    label = serializers.CharField(max_length=100, required=False, allow_blank=True)
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    country = serializers.CharField(max_length=2, required=False, allow_blank=True)
    is_primary = serializers.BooleanField(required=False)
