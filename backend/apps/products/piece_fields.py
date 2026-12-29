"""What anybody handling a piece looks for: which size and colour, and the photo.

Every document that lists pieces (orders, purchases, transfers, returns, counts)
says it the same way through `PieceFieldsMixin`.
"""

from rest_framework import serializers


def options_text(variant) -> str:
    """ "M / Navy", or nothing when the product has no sizes or colours."""
    if variant is None:
        return ""
    values = sorted(variant.attribute_values.all(), key=lambda value: value.attribute.name)
    return " / ".join(value.option.value for value in values)


def photo_url(product) -> str | None:
    photo = product.primary_image if product is not None else None
    return (photo.resolved_url or None) if photo else None


def piece_prefetch(line: str, holder: str = "") -> list[str]:
    """What a view loads ahead, so that a long list does not ask once per row."""
    path = "__".join(part for part in (line, holder) if part)
    path = f"{path}__" if path else ""
    return [
        f"{path}product__images__file",
        f"{path}variant__attribute_values__option",
        f"{path}variant__attribute_values__attribute",
    ]


class PieceFieldsMixin(serializers.Serializer):
    """`piece_holder` names what holds the product and variant, when it is not the row itself."""

    piece_holder = ""

    options = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()

    def _holder(self, obj):
        return getattr(obj, self.piece_holder) if self.piece_holder else obj

    def get_options(self, obj):
        return options_text(self._holder(obj).variant)

    def get_image_url(self, obj):
        return photo_url(self._holder(obj).product)
