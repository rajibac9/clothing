from django.core.management.base import BaseCommand

from apps.notifications.tasks import retry_failed_deliveries


class Command(BaseCommand):
    help = "Re-attempts every PENDING/FAILED external (email) delivery still within its retry budget. Intended for a frequent cron entry (e.g. every 5 minutes)."

    def handle(self, *args, **options):
        count = retry_failed_deliveries()
        self.stdout.write(self.style.SUCCESS(f"Retry sweep complete: {count} delivery attempt(s) processed."))
