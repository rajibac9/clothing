from django.db import migrations


def fill(apps, schema_editor):
    SalesOrder = apps.get_model("sales", "SalesOrder")
    SalesOrder.objects.filter(source="", online_order__isnull=False).update(source="website")
    SalesOrder.objects.filter(source="", pk__in=apps.get_model("pos", "POSCart").objects.exclude(sales_order=None).values("sales_order")).update(source="pos")


class Migration(migrations.Migration):
    dependencies = [
        ("storefront", "0003_pay_by_qr"),
        ("sales", "0004_source_and_request_key"),
        ("pos", "0001_initial"),
    ]

    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
