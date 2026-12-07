from decimal import Decimal

from rest_framework import serializers

from ..models import JournalEntry, JournalEntryLine


class JournalEntryLineSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    account_id = serializers.UUIDField(source="account.public_id", read_only=True)
    account_code = serializers.CharField(source="account.code", read_only=True)
    account_name = serializers.CharField(source="account.name", read_only=True)
    customer_id = serializers.UUIDField(source="customer.public_id", read_only=True, allow_null=True)
    supplier_id = serializers.UUIDField(source="supplier.public_id", read_only=True, allow_null=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True, allow_null=True)

    class Meta:
        model = JournalEntryLine
        fields = [
            "id", "account_id", "account_code", "account_name", "description", "debit", "credit",
            "currency", "reference", "customer_id", "supplier_id", "branch_id", "warehouse_id", "created_at",
        ]
        read_only_fields = fields


class JournalEntryLineInputSerializer(serializers.Serializer):
    account_id = serializers.UUIDField()
    debit = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=Decimal("0"), default=Decimal("0"))
    credit = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=Decimal("0"), default=Decimal("0"))
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    customer_id = serializers.UUIDField(required=False, allow_null=True)
    supplier_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)


class JournalEntrySerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    fiscal_year_id = serializers.UUIDField(source="fiscal_year.public_id", read_only=True)
    accounting_period_id = serializers.IntegerField(source="accounting_period.id", read_only=True)
    accounting_period_name = serializers.CharField(source="accounting_period.name", read_only=True)
    is_editable = serializers.BooleanField(read_only=True)
    lines = JournalEntryLineSerializer(many=True, read_only=True)
    reverses_id = serializers.UUIDField(source="reverses.public_id", read_only=True, allow_null=True)
    total_debit = serializers.SerializerMethodField()
    total_credit = serializers.SerializerMethodField()
    posted_by_email = serializers.SerializerMethodField()
    created_by_email = serializers.SerializerMethodField()

    class Meta:
        model = JournalEntry
        fields = [
            "id", "journal_number", "entry_date", "fiscal_year_id", "accounting_period_id", "accounting_period_name",
            "reference", "description", "status", "is_editable", "source_type", "source_id", "reverses_id",
            "lines", "total_debit", "total_credit", "posted_by_email", "posted_at", "created_by_email",
            "created_at", "updated_at",
        ]
        read_only_fields = fields

    def get_total_debit(self, obj):
        return sum((line.debit for line in obj.lines.all()), Decimal("0"))

    def get_total_credit(self, obj):
        return sum((line.credit for line in obj.lines.all()), Decimal("0"))

    def get_posted_by_email(self, obj):
        return obj.posted_by.email if obj.posted_by_id else None

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None


class JournalEntryCreateSerializer(serializers.Serializer):
    entry_date = serializers.DateField()
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    lines = JournalEntryLineInputSerializer(many=True, required=False, default=list)


class ReverseJournalEntrySerializer(serializers.Serializer):
    entry_date = serializers.DateField(required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
