from decimal import Decimal

from rest_framework import serializers

from ..models import RecurringExpenseTemplate


class RecurringExpenseTemplateSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    category_id = serializers.UUIDField(source="category.public_id", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    payee_id = serializers.UUIDField(source="payee.public_id", read_only=True, allow_null=True)
    payee_name = serializers.CharField(source="payee.name", read_only=True, allow_null=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True, allow_null=True)
    payment_method_id = serializers.UUIDField(source="payment_method.public_id", read_only=True, allow_null=True)

    class Meta:
        model = RecurringExpenseTemplate
        fields = [
            "id",
            "category_id",
            "category_name",
            "payee_id",
            "payee_name",
            "branch_id",
            "warehouse_id",
            "description",
            "currency",
            "subtotal",
            "tax_amount",
            "payment_method_id",
            "frequency",
            "start_date",
            "end_date",
            "next_run_date",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class RecurringExpenseTemplateCreateSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()
    payee_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    payment_method_id = serializers.UUIDField(required=False, allow_null=True)

    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    currency = serializers.CharField(max_length=3)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))

    frequency = serializers.ChoiceField(choices=RecurringExpenseTemplate._meta.get_field("frequency").choices)
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class RecurringExpenseTemplateUpdateSerializer(serializers.Serializer):
    payee_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    payment_method_id = serializers.UUIDField(required=False, allow_null=True)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"))
    end_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True)
