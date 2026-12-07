from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.services import add_expense_attachment, delete_expense_attachment

from .factories import make_category, make_expense, make_tenant_with_business


class ExpenseAttachmentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        self.expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)

    def test_upload_valid_pdf(self):
        attachment = add_expense_attachment(
            expense=self.expense, file_url="https://files.example.com/receipt.pdf",
            file_name="receipt.pdf", file_type="application/pdf", file_size=1024, uploaded_by=self.owner,
        )
        self.assertEqual(attachment.expense_id, self.expense.pk)

    def test_upload_valid_image(self):
        attachment = add_expense_attachment(
            expense=self.expense, file_url="https://files.example.com/receipt.jpg",
            file_name="receipt.jpg", file_type="image/jpeg", file_size=2048, uploaded_by=self.owner,
        )
        self.assertEqual(attachment.file_type, "image/jpeg")

    def test_disallowed_extension_rejected(self):
        with self.assertRaises(ApplicationError):
            add_expense_attachment(
                expense=self.expense, file_url="https://files.example.com/malware.exe",
                file_name="malware.exe", file_type="application/octet-stream", uploaded_by=self.owner,
            )

    def test_disallowed_mime_type_rejected(self):
        with self.assertRaises(ApplicationError):
            add_expense_attachment(
                expense=self.expense, file_url="https://files.example.com/script.sh",
                file_name="script.sh", file_type="application/x-sh", uploaded_by=self.owner,
            )

    def test_oversized_file_rejected(self):
        with self.assertRaises(ApplicationError):
            add_expense_attachment(
                expense=self.expense, file_url="https://files.example.com/huge.pdf",
                file_name="huge.pdf", file_type="application/pdf", file_size=50 * 1024 * 1024, uploaded_by=self.owner,
            )

    def test_delete_attachment(self):
        attachment = add_expense_attachment(
            expense=self.expense, file_url="https://files.example.com/receipt.pdf", file_name="receipt.pdf", uploaded_by=self.owner,
        )
        attachment_id = attachment.pk
        delete_expense_attachment(attachment=attachment)
        from apps.expenses.models import ExpenseAttachment

        self.assertFalse(ExpenseAttachment.objects.filter(pk=attachment_id).exists())
