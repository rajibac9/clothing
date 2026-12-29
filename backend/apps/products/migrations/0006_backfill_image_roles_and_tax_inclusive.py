"""Data only: photo roles read from the captions staff typed until now, and
every price marked as final (VAT already inside), which is how shops enter them."""

import re

from django.db import migrations

CAPTION = re.compile(r"^(cutout(?:-back|-shadow)?|detail):", re.IGNORECASE)
ROLE = {"cutout": "front", "cutout-back": "back", "cutout-shadow": "shadow", "detail": "detail"}


def forwards(apps, schema_editor):
    ProductImage = apps.get_model("products", "ProductImage")
    taken = set()
    # Same order the website uses, so the photo it shows today keeps the role.
    rows = ProductImage.objects.filter(role="photo").exclude(alt_text="").order_by("product_id", "-is_primary", "sort_order", "id")
    for image in rows.iterator():
        match = CAPTION.match(image.alt_text)
        if not match:
            continue
        role = ROLE[match.group(1).lower()]
        if role != "detail":
            if (image.product_id, role) in taken:
                continue  # a second front stays a captioned photo, as it was
            taken.add((image.product_id, role))
        image.role = role
        image.save(update_fields=["role"])

    apps.get_model("products", "Product").objects.filter(tax_inclusive=False).update(tax_inclusive=True)


class Migration(migrations.Migration):
    dependencies = [("products", "0005_image_role_and_tax_inclusive_default")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
