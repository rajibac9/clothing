from django.core.management.base import BaseCommand

from apps.notifications.tasks import cleanup_expired_notifications


class Command(BaseCommand):
    help = "Deletes notifications past their retention window (spec sections 76-77). Intended for a daily cron entry."

    def handle(self, *args, **options):
        count = cleanup_expired_notifications()
        self.stdout.write(self.style.SUCCESS(f"Cleanup complete: {count} notification(s) removed."))
