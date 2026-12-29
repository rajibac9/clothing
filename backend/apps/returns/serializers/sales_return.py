from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import SalesReturn, SalesReturnLine


class SalesReturnLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    piece_holder = "sales_order_line"

    id = serializers.IntegerField(read_only=True)
    sales_order_line_id = serializers.IntegerField(source="sales_order_line.id", read_only=True)
    product_name = serializers.CharField(source="sales_order_line.product_name_snapshot", read_only=True)
    sku = serializers.CharField(source="sales_order_line.sku_snapshot", read_only=True)
    reason_id = serializers.UUIDField(source="reason.public_id", read_only=True)
    reason_name = serializers.CharField(source="reason.name", read_only=True)

    class Meta:
        model = SalesReturnLine
        fields = [
            "id",
            "sales_order_line_id",
            "product_name",
            "sku",
            "options",
            "image_url",
            "reason_id",
            "reason_name",
            "quantity",
            "is_restockable",
            "condition_notes",
            "refund_amount",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class SalesReturnSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    sales_order_id = serializers.UUIDField(source="sales_order.public_id", read_only=True)
    sales_order_number = serializers.CharField(source="sales_order.order_number", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    is_editable = serializers.BooleanField(read_only=True)
    lines = SalesReturnLineSerializer(many=True, read_only=True)
    requested_by_email = serializers.SerializerMethodField()
    approved_by_email = serializers.SerializerMethodField()
    received_by_email = serializers.SerializerMethodField()
    rejected_by_email = serializers.SerializerMethodField()
    cancelled_by_email = serializers.SerializerMethodField()

    class Meta:
        model = SalesReturn
        fields = [
            "id",
            "sales_order_id",
            "sales_order_number",
            "warehouse_id",
            "warehouse_name",
            "return_number",
            "status",
            "is_editable",
            "total_refund_amount",
            "rejection_reason",
            "notes",
            "lines",
            "requested_by_email",
            "approved_by_email",
            "received_by_email",
            "rejected_by_email",
            "cancelled_by_email",
            "requested_at",
            "approved_at",
            "received_at",
            "completed_at",
            "rejected_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def _email(self, user):
        return user.email if user else None

    def get_requested_by_email(self, obj):
        return self._email(obj.requested_by)

    def get_approved_by_email(self, obj):
        return self._email(obj.approved_by)

    def get_received_by_email(self, obj):
        return self._email(obj.received_by)

    def get_rejected_by_email(self, obj):
        return self._email(obj.rejected_by)

    def get_cancelled_by_email(self, obj):
        return self._email(obj.cancelled_by)


class SalesReturnLineInputSerializer(serializers.Serializer):
    sales_order_line_id = serializers.IntegerField()
    reason_id = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    is_restockable = serializers.BooleanField(required=False, default=True)
    condition_notes = serializers.CharField(required=False, allow_blank=True, default="")


class SalesReturnCreateSerializer(serializers.Serializer):
    sales_order_id = serializers.UUIDField()
    warehouse_id = serializers.UUIDField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    lines = SalesReturnLineInputSerializer(many=True, required=False, default=list)


class RejectReturnSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(max_length=255)
