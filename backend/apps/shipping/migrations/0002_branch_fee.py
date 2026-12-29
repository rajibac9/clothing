from django.db import migrations, models


def fill(apps, schema_editor):
    from apps.shipping.services.places import known_fee

    Branch = apps.get_model("shipping", "CourierBranch")
    rows = [b for b in Branch.objects.filter(courier="pickndrop") if known_fee("pickndrop", b.name) is not None]
    for row in rows:
        row.fee = known_fee("pickndrop", row.name)
    Branch.objects.bulk_update(rows, ["fee"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [("shipping", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="courierbranch",
            name="fee",
            field=models.DecimalField(
                blank=True,
                decimal_places=2,
                help_text="What delivery there costs. Couriers don't tell us: a platform admin keeps it.",
                max_digits=8,
                null=True,
            ),
        ),
        migrations.AlterField(
            model_name="shipment",
            name="recipient",
            field=models.JSONField(help_text="name, phone, area, landmark and the pin on the map, as sent to the courier."),
        ),
        migrations.RunPython(fill, migrations.RunPython.noop),
    ]
