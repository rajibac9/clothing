"""Data only: prices are entered with VAT inside, in every shop."""

from django.db import migrations


def forwards(apps, schema_editor):
    apps.get_model("settings", "TaxSettings").objects.filter(prices_include_tax=False).update(prices_include_tax=True)


class Migration(migrations.Migration):
    dependencies = [("settings", "0002_prices_include_tax_default")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
