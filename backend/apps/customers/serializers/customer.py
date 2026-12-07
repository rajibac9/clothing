"""
Customer serializers.

TWO READ SHAPES, not one — a genuine exception to this project's usual
"one serializer, gate a field via to_representation()" convention
(Phase 06's `ProductSerializer` on). Spec section 35 explicitly wants
LIST responses leaner than detail ONE, independent of permission (its
own example list already omits `date_of_birth`/`tax_number`/
`internal_notes`/full addresses even for a fully-permitted caller) —
no prior phase's spec drew this particular line, so no prior phase
needed the split. `CustomerListSerializer` is intentionally lean;
`CustomerSerializer` (retrieve) is the fuller shape, and ADDITIONALLY
gates a sensitive-PII field bundle — `date_of_birth`, `tax_number`,
`registration_number`, `notes` — behind `customers.notes.view` in
`to_representation()`, the same pattern `ProductSerializer` established
for `products.product_cost.view` (Phase 06). Addresses are never
nested on either shape (spec section 35's "full addresses... should not
automatically be included everywhere") — always fetched via their own
`/customers/{id}/addresses/` endpoint instead.
"""

from rest_framework import serializers

from apps.roles.engine import has_permission

from ..models import Customer, CustomerType, PreferredContactMethod

SENSITIVE_FIELDS = ("date_of_birth", "tax_number", "registration_number", "notes")


class CustomerListSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    display_name = serializers.CharField(read_only=True)
    customer_group_id = serializers.SerializerMethodField()
    customer_group_name = serializers.CharField(source="customer_group.name", read_only=True, default=None)

    class Meta:
        model = Customer
        fields = [
            "id",
            "customer_number",
            "display_name",
            "customer_type",
            "email",
            "phone",
            "mobile_phone",
            "status",
            "customer_group_id",
            "customer_group_name",
            "created_at",
        ]
        read_only_fields = fields

    def get_customer_group_id(self, obj):
        return str(obj.customer_group.public_id) if obj.customer_group_id else None


class CustomerSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    display_name = serializers.CharField(read_only=True)
    customer_group_id = serializers.SerializerMethodField()
    customer_group_name = serializers.CharField(source="customer_group.name", read_only=True, default=None)

    class Meta:
        model = Customer
        fields = [
            "id",
            "customer_number",
            "display_name",
            "customer_type",
            "first_name",
            "middle_name",
            "last_name",
            "company_name",
            "email",
            "phone",
            "mobile_phone",
            "date_of_birth",
            "tax_number",
            "registration_number",
            "customer_group_id",
            "customer_group_name",
            "status",
            "preferred_contact_method",
            "notes",
            "metadata",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_customer_group_id(self, obj):
        return str(obj.customer_group.public_id) if obj.customer_group_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "customers.notes.view"):
            for field in SENSITIVE_FIELDS:
                data.pop(field, None)
        return data


class CustomerCreateSerializer(serializers.Serializer):
    customer_type = serializers.ChoiceField(choices=CustomerType.choices, required=False, default=CustomerType.INDIVIDUAL)
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    middle_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    company_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    mobile_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    customer_group_id = serializers.UUIDField(required=False, allow_null=True)
    preferred_contact_method = serializers.ChoiceField(choices=PreferredContactMethod.choices, required=False, default=PreferredContactMethod.NONE)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    metadata = serializers.JSONField(required=False, default=dict)
    # `customer_number` and `status` are deliberately absent — the
    # former is always server-generated (spec section 6), the latter
    # only changes via the dedicated lifecycle actions (Development Rule
    # 24's "never a bare PATCH field").


class CustomerUpdateSerializer(serializers.Serializer):
    customer_type = serializers.ChoiceField(choices=CustomerType.choices, required=False)
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    middle_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    company_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    mobile_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    customer_group_id = serializers.UUIDField(required=False, allow_null=True)
    preferred_contact_method = serializers.ChoiceField(choices=PreferredContactMethod.choices, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    metadata = serializers.JSONField(required=False)


class DuplicateCheckSerializer(serializers.Serializer):
    """Input for POST /api/v1/customers/duplicate-check/ (spec sections
    20, 57) — every field optional; the service simply matches on
    whichever are given."""

    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    mobile_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    company_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    exclude_customer_id = serializers.UUIDField(required=False, allow_null=True)
