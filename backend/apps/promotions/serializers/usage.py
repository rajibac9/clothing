from rest_framework import serializers

from ..models import PromotionUsage


class PromotionUsageSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    promotion_id = serializers.UUIDField(source="promotion.public_id", read_only=True)
    coupon_code = serializers.CharField(source="coupon_code_snapshot", read_only=True)
    customer_id = serializers.UUIDField(source="customer.public_id", read_only=True, allow_null=True)
    sales_order_id = serializers.UUIDField(source="sales_order.public_id", read_only=True)
    sales_order_number = serializers.CharField(source="sales_order.order_number", read_only=True)

    class Meta:
        model = PromotionUsage
        fields = [
            "id", "promotion_id", "promotion_name_snapshot", "promotion_code_snapshot", "coupon_code",
            "customer_id", "sales_order_id", "sales_order_number",
            "discount_amount", "application_level", "promotion_type_snapshot",
            "is_override", "is_reversed", "reversed_at", "used_at",
        ]
        read_only_fields = fields
