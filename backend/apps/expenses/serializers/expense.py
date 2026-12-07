from decimal import Decimal

from rest_framework import serializers

from ..models import Expense
from .attachment import ExpenseAttachmentSerializer


class ExpenseSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    business_id = serializers.UUIDField(source="business.public_id", read_only=True)
    category_id = serializers.UUIDField(source="category.public_id", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    payee_id = serializers.UUIDField(source="payee.public_id", read_only=True, allow_null=True)
    payee_name = serializers.CharField(source="payee.name", read_only=True, allow_null=True)
    supplier_id = serializers.UUIDField(source="supplier.public_id", read_only=True, allow_null=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True, allow_null=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True, allow_null=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True, allow_null=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True, allow_null=True)
    employee_id = serializers.UUIDField(source="employee.public_id", read_only=True, allow_null=True)
    employee_email = serializers.CharField(source="employee.email", read_only=True, allow_null=True)
    payment_method_id = serializers.UUIDField(source="payment_method.public_id", read_only=True, allow_null=True)
    payment_method_name = serializers.CharField(source="payment_method.name", read_only=True, allow_null=True)
    is_editable = serializers.BooleanField(read_only=True)
    attachments = ExpenseAttachmentSerializer(many=True, read_only=True)

    created_by_email = serializers.SerializerMethodField()
    submitted_by_email = serializers.SerializerMethodField()
    approved_by_email = serializers.SerializerMethodField()
    rejected_by_email = serializers.SerializerMethodField()
    paid_by_email = serializers.SerializerMethodField()
    cancelled_by_email = serializers.SerializerMethodField()

    class Meta:
        model = Expense
        fields = [
            "id",
            "business_id",
            "expense_number",
            "status",
            "is_editable",
            "category_id",
            "category_name",
            "payee_id",
            "payee_name",
            "supplier_id",
            "supplier_name",
            "branch_id",
            "branch_name",
            "warehouse_id",
            "warehouse_name",
            "employee_id",
            "employee_email",
            "expense_date",
            "description",
            "reference_number",
            "currency",
            "subtotal",
            "tax_rate",
            "tax_amount",
            "total_amount",
            "payment_method_id",
            "payment_method_name",
            "payment_reference",
            "notes",
            "internal_notes",
            "attachments",
            "created_by_email",
            "submitted_by_email",
            "approved_by_email",
            "rejected_by_email",
            "paid_by_email",
            "cancelled_by_email",
            "submitted_at",
            "approved_at",
            "rejected_at",
            "rejection_reason",
            "paid_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def _email(self, user):
        return user.email if user else None

    def get_created_by_email(self, obj):
        return self._email(obj.created_by)

    def get_submitted_by_email(self, obj):
        return self._email(obj.submitted_by)

    def get_approved_by_email(self, obj):
        return self._email(obj.approved_by)

    def get_rejected_by_email(self, obj):
        return self._email(obj.rejected_by)

    def get_paid_by_email(self, obj):
        return self._email(obj.paid_by)

    def get_cancelled_by_email(self, obj):
        return self._email(obj.cancelled_by)


class ExpenseCreateSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()
    payee_id = serializers.UUIDField(required=False, allow_null=True)
    supplier_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    employee_id = serializers.UUIDField(required=False, allow_null=True)
    payment_method_id = serializers.UUIDField(required=False, allow_null=True)

    expense_date = serializers.DateField()
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reference_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")

    currency = serializers.CharField(max_length=3)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    tax_rate = serializers.DecimalField(max_digits=6, decimal_places=3, required=False, allow_null=True, min_value=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))

    payment_reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    internal_notes = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


class ExpenseUpdateSerializer(serializers.Serializer):
    category_id = serializers.UUIDField(required=False)
    payee_id = serializers.UUIDField(required=False, allow_null=True)
    supplier_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    employee_id = serializers.UUIDField(required=False, allow_null=True)
    payment_method_id = serializers.UUIDField(required=False, allow_null=True)

    expense_date = serializers.DateField(required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    reference_number = serializers.CharField(max_length=100, required=False, allow_blank=True)

    currency = serializers.CharField(max_length=3, required=False)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"))
    tax_rate = serializers.DecimalField(max_digits=6, decimal_places=3, required=False, allow_null=True, min_value=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"))

    payment_reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    internal_notes = serializers.CharField(required=False, allow_blank=True)


class RejectExpenseSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(max_length=255)


class PayExpenseSerializer(serializers.Serializer):
    payment_method_id = serializers.UUIDField(required=False, allow_null=True)
    payment_reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
