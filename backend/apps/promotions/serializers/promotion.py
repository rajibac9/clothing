from rest_framework import serializers

from ..models import ApplicationLevel, BranchScope, ChannelScope, CustomerScope, Promotion, PromotionType, StackingPolicy, TargetScope


class PromotionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    status = serializers.CharField(source="computed_status", read_only=True)
    stored_status = serializers.CharField(source="status", read_only=True)

    class Meta:
        model = Promotion
        fields = [
            "id", "name", "code", "description", "promotion_type", "status", "stored_status",
            "priority", "stacking_policy", "application_level",
            "target_scope", "customer_scope", "branch_scope", "channel_scope",
            "percentage", "fixed_amount", "maximum_discount_amount",
            "minimum_order_amount", "minimum_quantity", "currency",
            "usage_limit", "usage_limit_per_customer", "usage_count",
            "start_at", "end_at", "created_at", "updated_at",
        ]
        read_only_fields = fields


class PromotionCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    code = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    promotion_type = serializers.ChoiceField(choices=PromotionType.choices)
    priority = serializers.IntegerField(required=False, default=0, min_value=0)
    stacking_policy = serializers.ChoiceField(choices=StackingPolicy.choices, required=False, default=StackingPolicy.STACKABLE)
    application_level = serializers.ChoiceField(choices=ApplicationLevel.choices, required=False, default=ApplicationLevel.LINE_LEVEL)
    target_scope = serializers.ChoiceField(choices=TargetScope.choices, required=False, default=TargetScope.ALL_PRODUCTS)
    customer_scope = serializers.ChoiceField(choices=CustomerScope.choices, required=False, default=CustomerScope.ALL_CUSTOMERS)
    branch_scope = serializers.ChoiceField(choices=BranchScope.choices, required=False, default=BranchScope.ALL_BRANCHES)
    channel_scope = serializers.ChoiceField(choices=ChannelScope.choices, required=False, default=ChannelScope.ALL)
    percentage = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True, default=None)
    fixed_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, default=None)
    maximum_discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, default=None)
    minimum_order_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, default="0")
    minimum_quantity = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, default="0")
    currency = serializers.CharField(max_length=3)
    usage_limit = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    usage_limit_per_customer = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class PromotionUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False)
    code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    promotion_type = serializers.ChoiceField(choices=PromotionType.choices, required=False)
    priority = serializers.IntegerField(required=False, min_value=0)
    stacking_policy = serializers.ChoiceField(choices=StackingPolicy.choices, required=False)
    application_level = serializers.ChoiceField(choices=ApplicationLevel.choices, required=False)
    target_scope = serializers.ChoiceField(choices=TargetScope.choices, required=False)
    customer_scope = serializers.ChoiceField(choices=CustomerScope.choices, required=False)
    branch_scope = serializers.ChoiceField(choices=BranchScope.choices, required=False)
    channel_scope = serializers.ChoiceField(choices=ChannelScope.choices, required=False)
    percentage = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True)
    fixed_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    maximum_discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    minimum_order_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False)
    minimum_quantity = serializers.DecimalField(max_digits=14, decimal_places=4, required=False)
    currency = serializers.CharField(max_length=3, required=False)
    usage_limit = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    usage_limit_per_customer = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    start_at = serializers.DateTimeField(required=False)
    end_at = serializers.DateTimeField(required=False, allow_null=True)
