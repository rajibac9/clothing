from django.core.management.base import BaseCommand

from apps.documents.tasks import cleanup_deleted_files, cleanup_expired_temporary_documents, detect_orphan_files


class Command(BaseCommand):
    help = "Storage cleanup — see docs/documents/DOCUMENT_RETENTION.md. Intended for cron: --deleted/--temporary daily, --orphans weekly."

    def add_arguments(self, parser):
        parser.add_argument("--deleted", action="store_true", help="Physically remove storage bytes past the soft-delete grace period.")
        parser.add_argument("--temporary", action="store_true", help="Expire REPORT_DOCUMENT files past their retention window.")
        parser.add_argument("--orphans", action="store_true", help="Report (never delete) ACTIVE files with no reference anywhere.")

    def handle(self, *args, **options):
        ran_anything = False
        if options["deleted"]:
            count = cleanup_deleted_files()
            self.stdout.write(self.style.SUCCESS(f"Deleted-file cleanup: {count} file(s) physically removed."))
            ran_anything = True
        if options["temporary"]:
            count = cleanup_expired_temporary_documents()
            self.stdout.write(self.style.SUCCESS(f"Temporary-document cleanup: {count} document(s) expired."))
            ran_anything = True
        if options["orphans"]:
            orphans = detect_orphan_files()
            self.stdout.write(self.style.SUCCESS(f"Orphan scan: {len(orphans)} orphaned file(s) found: {orphans}"))
            ran_anything = True
        if not ran_anything:
            self.stdout.write(self.style.WARNING("Nothing to do — pass --deleted, --temporary, and/or --orphans."))
