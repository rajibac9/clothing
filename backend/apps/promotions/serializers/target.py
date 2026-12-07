from rest_framework import serializers


class ProductTargetInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()


class ProductTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    product_id = serializers.UUIDField(source="product.public_id")
    product_name = serializers.CharField(source="product.name")
    product_sku = serializers.CharField(source="product.sku")


class VariantTargetInputSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()


class VariantTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    variant_id = serializers.UUIDField(source="variant.public_id")
    variant_sku = serializers.CharField(source="variant.sku")


class CategoryTargetInputSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()


class CategoryTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    category_id = serializers.UUIDField(source="category.public_id")
    category_name = serializers.CharField(source="category.name")


class BrandTargetInputSerializer(serializers.Serializer):
    brand_id = serializers.UUIDField()


class BrandTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    brand_id = serializers.UUIDField(source="brand.public_id")
    brand_name = serializers.CharField(source="brand.name")


class CustomerTargetInputSerializer(serializers.Serializer):
    customer_id = serializers.UUIDField()


class CustomerTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    customer_id = serializers.UUIDField(source="customer.public_id")
    customer_name = serializers.CharField(source="customer.display_name")


class CustomerGroupTargetInputSerializer(serializers.Serializer):
    customer_group_id = serializers.UUIDField()


class CustomerGroupTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    customer_group_id = serializers.UUIDField(source="customer_group.public_id")
    customer_group_name = serializers.CharField(source="customer_group.name")


class BranchTargetInputSerializer(serializers.Serializer):
    branch_id = serializers.UUIDField()


class BranchTargetSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="pk")
    branch_id = serializers.UUIDField(source="branch.public_id")
    branch_name = serializers.CharField(source="branch.name")
