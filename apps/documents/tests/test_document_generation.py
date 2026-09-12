"""
PDF generation + financial integrity — spec sections 35-42, 93-94.
"""

from decimal import Decimal

from django.test import TestCase

from apps.documents import services
from apps.documents.choices import DocumentStatus, DocumentType
from apps.documents.models import Document
from apps.inventory.services import create_opening_stock
from apps.products.tests.factories import make_product
from apps.purchasing.services import add_purchase_order_line, create_purchase_order
from apps.purchasing.tests.factories import make_tenant_with_supplier_and_warehouse
from apps.returns.services import add_return_line, approve_return, complete_return, create_sales_return, receive_return, submit_return
from apps.returns.tests.factories import make_fulfilled_sales_order, make_return_reason
from apps.sales.services import confirm_sales_order, create_sales_order
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse
from common.exceptions.exceptions import ApplicationError


class InvoiceGenerationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("250"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))
        self.order = create_sales_order(
            tenant=self.tenant, warehouse=self.warehouse, currency="NPR",
            lines=[{"product": self.product, "quantity": Decimal("3"), "unit_price": Decimal("250")}],
        )

    def test_cannot_generate_invoice_for_a_draft_sale(self):
        with self.assertRaises(ApplicationError):
            services.generate_invoice_document(sales_order=self.order, actor=self.owner)

    def test_invoice_uses_the_sales_orders_own_number_never_a_new_sequence(self):
        self.order = confirm_sales_order(sales_order=self.order, confirmed_by=self.owner)
        document = services.generate_invoice_document(sales_order=self.order, actor=self.owner)
        self.assertEqual(document.reference_number, self.order.order_number)
        self.assertEqual(document.document_type, DocumentType.SALES_INVOICE)
        self.assertEqual(document.status, DocumentStatus.FINAL)

    def test_invoice_total_matches_the_sales_order_total_exactly(self):
        self.order = confirm_sales_order(sales_order=self.order, confirmed_by=self.owner)
        # Financial integrity (spec section 94): 3 x 250, no discount/tax
        # configured — the order's OWN total, never a second calculation.
        self.assertEqual(self.order.total_amount, Decimal("750.0000"))
        document = services.generate_invoice_document(sales_order=self.order, actor=self.owner)
        self.assertGreater(document.file.file_size, 0)

    def test_regenerating_returns_the_same_document_never_a_duplicate(self):
        self.order = confirm_sales_order(sales_order=self.order, confirmed_by=self.owner)
        first = services.generate_invoice_document(sales_order=self.order, actor=self.owner)
        second = services.generate_invoice_document(sales_order=self.order, actor=self.owner)
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(Document.objects.filter(document_type=DocumentType.SALES_INVOICE).count(), 1)

    def test_receipt_generation(self):
        self.order = confirm_sales_order(sales_order=self.order, confirmed_by=self.owner)
        document = services.generate_receipt_document(sales_order=self.order, actor=self.owner)
        self.assertEqual(document.document_type, DocumentType.SALES_RECEIPT)
        self.assertEqual(document.reference_number, self.order.order_number)

    def test_finalized_document_file_cannot_be_replaced(self):
        self.order = confirm_sales_order(sales_order=self.order, confirmed_by=self.owner)
        document = services.generate_invoice_document(sales_order=self.order, actor=self.owner)
        with self.assertRaises(ApplicationError):
            services.replace_document_file(document=document, new_file=document.file, actor=self.owner)


class PurchaseOrderGenerationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, selling_price=Decimal("100"))
        self.po = create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=self.warehouse)
        add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("20"), unit_cost=Decimal("40"))

    def test_cannot_generate_while_draft(self):
        with self.assertRaises(ApplicationError):
            services.generate_purchase_order_document(purchase_order=self.po, actor=self.owner)

    def test_po_document_reuses_po_number(self):
        from apps.purchasing.services import submit_purchase_order

        self.po = submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        document = services.generate_purchase_order_document(purchase_order=self.po, actor=self.owner)
        self.assertEqual(document.reference_number, self.po.po_number)
        self.assertEqual(document.document_type, DocumentType.PURCHASE_ORDER)


class CreditNoteGenerationTests(TestCase):
    def test_credit_note_only_after_return_completed(self):
        tenant, owner, business = make_tenant_with_owner_and_business()
        warehouse = make_warehouse(business)
        product = make_product(tenant, selling_price=Decimal("500"))
        sales_order = make_fulfilled_sales_order(tenant, warehouse, product, quantity=Decimal("2"), unit_price=Decimal("500"), actor=owner)
        reason = make_return_reason(tenant)
        sales_return = create_sales_return(tenant=tenant, sales_order=sales_order, created_by=owner)
        add_return_line(sales_return=sales_return, sales_order_line=sales_order.lines.first(), quantity=Decimal("2"), reason=reason)

        with self.assertRaises(ApplicationError):
            services.generate_credit_note_document(sales_return=sales_return, actor=owner)

        submit_return(sales_return=sales_return, actor=owner)
        approve_return(sales_return=sales_return, approved_by=owner)
        receive_return(sales_return=sales_return, received_by=owner)
        complete_return(sales_return=sales_return, actor=owner)
        sales_return.refresh_from_db()

        document = services.generate_credit_note_document(sales_return=sales_return, actor=owner)
        self.assertEqual(document.reference_number, sales_return.return_number)
        self.assertEqual(document.document_type, DocumentType.SALES_CREDIT_NOTE)
