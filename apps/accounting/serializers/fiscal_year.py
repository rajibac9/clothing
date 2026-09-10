from rest_framework import serializers

from ..models import AccountingPeriod, FiscalYear


class AccountingPeriodSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)

    class Meta:
        model = AccountingPeriod
        fields = ["id", "name", "period_number", "start_date", "end_date", "status", "closed_at"]
        read_only_fields = fields


class FiscalYearSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    periods = AccountingPeriodSerializer(many=True, read_only=True)

    class Meta:
        model = FiscalYear
        fields = ["id", "name", "start_date", "end_date", "status", "is_current", "periods", "closed_at", "created_at", "updated_at"]
        read_only_fields = fields


class FiscalYearCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    is_current = serializers.BooleanField(required=False, default=False)


class FiscalYearUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    is_current = serializers.BooleanField(required=False)
