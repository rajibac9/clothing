from django.core.management.base import BaseCommand, CommandError

from apps.notifications.tasks import send_daily_digest, send_weekly_digest


class Command(BaseCommand):
    help = "Sends the opt-in daily or weekly digest (spec section 57) to every subscribed, authorized user. Intended for a daily/weekly cron entry."

    def add_arguments(self, parser):
        parser.add_argument("--kind", choices=["daily", "weekly"], required=True)

    def handle(self, *args, **options):
        kind = options["kind"]
        if kind == "daily":
            count = send_daily_digest()
        elif kind == "weekly":
            count = send_weekly_digest()
        else:
            raise CommandError(f"Unknown kind '{kind}'.")
        self.stdout.write(self.style.SUCCESS(f"{kind.title()} digest complete: {count} notification(s) created."))
