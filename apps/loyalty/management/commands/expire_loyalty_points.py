"""
Expires eligible loyalty points across every tenant (Phase 20 spec
sections 43-46). Schedule-agnostic, mirroring `apps.expenses`'s own
`generate_recurring_expenses` command exactly — this project has no
Celery/task-queue configured anywhere, so invoking this is left to
whatever future infrastructure adds a scheduler; it is always safe to
call more than once (per-lot idempotent, see services/expiration.py).
"""

from django.core.management.base import BaseCommand

from apps.loyalty.models import LoyaltyProgram
from apps.loyalty.services.expiration import expire_points_for_tenant


class Command(BaseCommand):
    help = "Expire eligible loyalty points for every business whose program has expiry enabled. Safe to run repeatedly."

    def handle(self, *args, **options):
        tenants = {program.business.tenant for program in LoyaltyProgram.objects.filter(points_expiry_enabled=True).select_related("business__tenant")}
        total = 0
        for tenant in tenants:
            posted = expire_points_for_tenant(tenant=tenant)
            total += len(posted)
        self.stdout.write(self.style.SUCCESS(f"Loyalty point expiration complete: {total} expiration transaction(s) posted across {len(tenants)} tenant(s)."))
