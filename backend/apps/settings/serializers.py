"""
Explicit, allowlisted fields only (spec section 74 — never mass
assignment). Every write serializer accepts a `<field>_id` (a
`public_id`) for a foreign key, exactly the established convention
(`apps.expenses.serializers.expense`); `views.py` resolves each one
tenant/business-scoped before handing it to `services.py` — a
serializer here never touches the database itself.
"""

import re

from rest_framework import serializers

from .choices import DateFormat, InventorySyncMode, NumberFormat, PriceSyncMode, TableDensity, TaxDisplayMode, Theme, TimeFormat
from .models import Currency, DocumentPrefix, DocumentSettings, EcommerceSettings, POSSettings, PurchaseSettings, SalesSettings, StoreAPICredential, TaxSettings, UserPreference


class CurrencySerializer(serializers.ModelSerializer):
    class Meta:
        model = Currency
        fields = ["code", "name", "symbol", "decimal_places"]
        read_only_fields = fields


# ---------------------------------------------------------------------------
# Business — a facade over Tenant + BusinessProfile + BusinessSettings
# (see selectors.get_business_settings_view / services.update_business_profile)
# ---------------------------------------------------------------------------

class BusinessSettingsReadSerializer(serializers.Serializer):
    name = serializers.CharField(read_only=True)
    legal_name = serializers.CharField(read_only=True)
    email = serializers.EmailField(read_only=True)
    phone = serializers.CharField(read_only=True)
    logo = serializers.CharField(read_only=True)
    country = serializers.CharField(read_only=True)
    currency = serializers.CharField(read_only=True)
    language = serializers.CharField(read_only=True)
    timezone = serializers.CharField(read_only=True)
    business_type = serializers.CharField(read_only=True, allow_null=True)
    registration_number = serializers.CharField(read_only=True)
    tax_number = serializers.CharField(read_only=True)
    website = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    address_line_1 = serializers.CharField(read_only=True)
    address_line_2 = serializers.CharField(read_only=True)
    city = serializers.CharField(read_only=True)
    state_province = serializers.CharField(read_only=True)
    postal_code = serializers.CharField(read_only=True)
    display_name = serializers.CharField(read_only=True)
    support_email = serializers.CharField(read_only=True)
    alternate_phone = serializers.CharField(read_only=True)
    facebook_url = serializers.CharField(read_only=True)
    instagram_url = serializers.CharField(read_only=True)
    twitter_url = serializers.CharField(read_only=True)
    date_format = serializers.CharField(read_only=True, allow_null=True)
    time_format = serializers.CharField(read_only=True, allow_null=True)
    number_format = serializers.CharField(read_only=True, allow_null=True)
    multi_currency_enabled = serializers.BooleanField(read_only=True)
    allowed_currencies = serializers.ListField(child=serializers.CharField(), read_only=True)


class BusinessSettingsWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    legal_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    logo = serializers.URLField(required=False, allow_blank=True)
    country = serializers.CharField(max_length=2, required=False)
    currency = serializers.CharField(max_length=3, required=False)
    language = serializers.CharField(max_length=10, required=False)
    timezone = serializers.CharField(max_length=64, required=False)

    business_type = serializers.CharField(max_length=20, required=False)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    website = serializers.URLField(required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)

    display_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    support_email = serializers.EmailField(required=False, allow_blank=True)
    alternate_phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    facebook_url = serializers.URLField(required=False, allow_blank=True)
    instagram_url = serializers.URLField(required=False, allow_blank=True)
    twitter_url = serializers.URLField(required=False, allow_blank=True)
    date_format = serializers.ChoiceField(choices=DateFormat.choices, required=False)
    time_format = serializers.ChoiceField(choices=TimeFormat.choices, required=False)
    number_format = serializers.ChoiceField(choices=NumberFormat.choices, required=False)
    multi_currency_enabled = serializers.BooleanField(required=False)
    allowed_currencies = serializers.ListField(child=serializers.CharField(max_length=3), required=False)


# ---------------------------------------------------------------------------
# Sales / Purchase
# ---------------------------------------------------------------------------

class SalesSettingsSerializer(serializers.ModelSerializer):
    default_customer_id = serializers.UUIDField(source="default_customer.public_id", read_only=True, allow_null=True)

    class Meta:
        model = SalesSettings
        fields = [
            "default_customer_id", "require_customer", "require_salesperson", "allow_line_discount",
            "allow_order_discount", "max_discount_percent", "discount_approval_threshold_percent",
        ]
        read_only_fields = fields


class SalesSettingsWriteSerializer(serializers.Serializer):
    default_customer_id = serializers.UUIDField(required=False, allow_null=True)
    require_customer = serializers.BooleanField(required=False)
    require_salesperson = serializers.BooleanField(required=False)
    allow_line_discount = serializers.BooleanField(required=False)
    allow_order_discount = serializers.BooleanField(required=False)
    max_discount_percent = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True, min_value=0, max_value=100)
    discount_approval_threshold_percent = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True, min_value=0, max_value=100)


class PurchaseSettingsSerializer(serializers.ModelSerializer):
    default_supplier_id = serializers.UUIDField(source="default_supplier.public_id", read_only=True, allow_null=True)
    default_warehouse_id = serializers.UUIDField(source="default_warehouse.public_id", read_only=True, allow_null=True)

    class Meta:
        model = PurchaseSettings
        fields = [
            "default_supplier_id", "default_warehouse_id", "require_purchase_approval",
            "approval_threshold_amount", "allow_purchase_without_supplier",
        ]
        read_only_fields = fields


class PurchaseSettingsWriteSerializer(serializers.Serializer):
    default_supplier_id = serializers.UUIDField(required=False, allow_null=True)
    default_warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    require_purchase_approval = serializers.BooleanField(required=False)
    approval_threshold_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=0)
    allow_purchase_without_supplier = serializers.BooleanField(required=False)


# ---------------------------------------------------------------------------
# POS
# ---------------------------------------------------------------------------

class POSSettingsSerializer(serializers.ModelSerializer):
    default_warehouse_id = serializers.UUIDField(source="default_warehouse.public_id", read_only=True, allow_null=True)
    default_payment_method_id = serializers.UUIDField(source="default_payment_method.public_id", read_only=True, allow_null=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)

    class Meta:
        model = POSSettings
        fields = [
            "branch_id", "default_warehouse_id", "default_payment_method_id", "auto_print_receipt",
            "ask_customer", "allow_hold_sale", "allow_discount", "allow_return",
        ]
        read_only_fields = fields


class POSSettingsWriteSerializer(serializers.Serializer):
    default_warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    default_payment_method_id = serializers.UUIDField(required=False, allow_null=True)
    auto_print_receipt = serializers.BooleanField(required=False)
    ask_customer = serializers.BooleanField(required=False)
    allow_hold_sale = serializers.BooleanField(required=False)
    allow_discount = serializers.BooleanField(required=False)
    allow_return = serializers.BooleanField(required=False)


# ---------------------------------------------------------------------------
# Tax
# ---------------------------------------------------------------------------

class TaxSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaxSettings
        fields = ["tax_enabled", "prices_include_tax", "tax_display_mode"]
        read_only_fields = fields


class TaxSettingsWriteSerializer(serializers.Serializer):
    tax_enabled = serializers.BooleanField(required=False)
    prices_include_tax = serializers.BooleanField(required=False)
    tax_display_mode = serializers.ChoiceField(choices=TaxDisplayMode.choices, required=False)


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------

class DocumentSettingsSerializer(serializers.ModelSerializer):
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)

    class Meta:
        model = DocumentSettings
        fields = [
            "branch_id", "show_customer_address", "show_tax", "show_sku", "show_barcode",
            "show_discount", "show_payment_method", "invoice_footer_text", "invoice_terms_text", "receipt_footer_text",
        ]
        read_only_fields = fields


class DocumentSettingsWriteSerializer(serializers.Serializer):
    show_customer_address = serializers.BooleanField(required=False)
    show_tax = serializers.BooleanField(required=False)
    show_sku = serializers.BooleanField(required=False)
    show_barcode = serializers.BooleanField(required=False)
    show_discount = serializers.BooleanField(required=False)
    show_payment_method = serializers.BooleanField(required=False)
    invoice_footer_text = serializers.CharField(max_length=500, required=False, allow_blank=True)
    invoice_terms_text = serializers.CharField(required=False, allow_blank=True)
    receipt_footer_text = serializers.CharField(max_length=255, required=False, allow_blank=True)


# ---------------------------------------------------------------------------
# E-commerce
# ---------------------------------------------------------------------------

class EcommerceSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = EcommerceSettings
        fields = ["enabled", "auto_publish_products", "require_publish_approval"]
        read_only_fields = fields


class EcommerceSettingsWriteSerializer(serializers.Serializer):
    enabled = serializers.BooleanField(required=False)
    auto_publish_products = serializers.BooleanField(required=False)
    require_publish_approval = serializers.BooleanField(required=False)


class StoreSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    name = serializers.CharField(max_length=150)
    domain = serializers.CharField(max_length=255)
    is_active = serializers.BooleanField(read_only=True)
    inventory_sync_mode = serializers.ChoiceField(choices=InventorySyncMode.choices, required=False, default=InventorySyncMode.MANUAL)
    price_sync_mode = serializers.ChoiceField(choices=PriceSyncMode.choices, required=False, default=PriceSyncMode.ERP_PRICE)

    def validate_domain(self, value):
        """People paste "https://www.shop.com.np/"; the website answers on "shop.com.np"."""
        host = re.sub(r"^[a-z]+://", "", value.strip().lower()).split("/")[0].removeprefix("www.")
        if not re.fullmatch(r"(?:[a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?", host):
            raise serializers.ValidationError("Enter the website's address, like shop.com.np.")
        return host


class StoreUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    is_active = serializers.BooleanField(required=False)
    inventory_sync_mode = serializers.ChoiceField(choices=InventorySyncMode.choices, required=False)
    price_sync_mode = serializers.ChoiceField(choices=PriceSyncMode.choices, required=False)


class StoreCredentialSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)

    class Meta:
        model = StoreAPICredential
        fields = ["id", "key_id", "is_active", "created_at", "last_used_at", "revoked_at"]
        read_only_fields = fields


class StoreCredentialCreatedSerializer(StoreCredentialSerializer):
    """ONLY returned once, at creation — includes the raw secret. spec
    section 57: never returned again after this response."""

    secret = serializers.CharField(read_only=True)

    class Meta(StoreCredentialSerializer.Meta):
        fields = StoreCredentialSerializer.Meta.fields + ["secret"]
        read_only_fields = fields


# ---------------------------------------------------------------------------
# Numbering
# ---------------------------------------------------------------------------

class DocumentPrefixSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentPrefix
        fields = ["document_type", "prefix"]
        read_only_fields = fields


class DocumentPrefixWriteSerializer(serializers.Serializer):
    document_type = serializers.CharField(max_length=30)
    prefix = serializers.RegexField(r"^[A-Z0-9_-]{1,10}$", help_text="Uppercase letters/digits/hyphen/underscore only.")


# ---------------------------------------------------------------------------
# User preferences
# ---------------------------------------------------------------------------

class UserPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPreference
        fields = ["theme", "language", "timezone", "table_density", "dashboard_layout"]
        read_only_fields = fields


class UserPreferenceWriteSerializer(serializers.Serializer):
    theme = serializers.ChoiceField(choices=Theme.choices, required=False)
    language = serializers.CharField(max_length=10, required=False, allow_blank=True)
    timezone = serializers.CharField(max_length=64, required=False, allow_blank=True)
    table_density = serializers.ChoiceField(choices=TableDensity.choices, required=False)
    dashboard_layout = serializers.JSONField(required=False)
