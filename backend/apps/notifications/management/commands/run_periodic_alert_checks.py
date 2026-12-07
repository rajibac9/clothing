from django.core.management.base import BaseCommand

from apps.notifications.tasks import run_periodic_alert_checks


class Command(BaseCommand):
    help = "Runs time-based alert checks (promotions ending soon, coupons near limit, accounting integrity) for every tenant. Intended for a cron entry — see docs/notifications/NOTIFICATION_ARCHITECTURE.md."

    def handle(self, *args, **options):
        count = run_periodic_alert_checks()
        self.stdout.write(self.style.SUCCESS(f"Periodic alert checks complete: {count} notification(s) created."))
