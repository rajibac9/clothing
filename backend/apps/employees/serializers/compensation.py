from decimal import Decimal

from rest_framework import serializers

from ..models import EmployeeCompensationProfile


class EmployeeCompensationProfileSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)

    class Meta:
        model = EmployeeCompensationProfile
        fields = ["id", "base_salary", "currency", "effective_from", "effective_to", "is_active", "notes", "created_at", "updated_at"]
        read_only_fields = fields


class EmployeeCompensationProfileCreateSerializer(serializers.Serializer):
    base_salary = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    currency = serializers.CharField(max_length=3)
    effective_from = serializers.DateField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class EmployeeCompensationProfileUpdateSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)
    effective_to = serializers.DateField(required=False, allow_null=True)
