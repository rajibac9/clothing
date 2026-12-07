from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.services import (
    add_emergency_contact,
    add_employee_address,
    add_employee_document,
    create_compensation_profile,
    deactivate_emergency_contact,
    deactivate_employee_address,
    delete_employee_document,
    set_primary_address,
    set_primary_emergency_contact,
    update_compensation_profile,
)

from .factories import make_employee, make_tenant_with_business


class EmployeeAddressTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_add_address(self):
        address = add_employee_address(employee=self.employee, address_type="home", city="Kathmandu")
        self.assertEqual(address.employee_id, self.employee.pk)

    def test_one_active_primary_per_type(self):
        a1 = add_employee_address(employee=self.employee, address_type="home", city="A", is_primary=True)
        a2 = add_employee_address(employee=self.employee, address_type="home", city="B", is_primary=True)
        a1.refresh_from_db()
        self.assertFalse(a1.is_primary)
        self.assertTrue(a2.is_primary)

    def test_different_types_can_each_have_own_primary(self):
        home = add_employee_address(employee=self.employee, address_type="home", is_primary=True)
        work = add_employee_address(employee=self.employee, address_type="work", is_primary=True)
        home.refresh_from_db()
        self.assertTrue(home.is_primary)
        self.assertTrue(work.is_primary)

    def test_deactivate_address_clears_primary(self):
        address = add_employee_address(employee=self.employee, is_primary=True)
        address = deactivate_employee_address(address=address)
        self.assertFalse(address.is_active)
        self.assertFalse(address.is_primary)

    def test_inactive_address_cannot_be_made_primary(self):
        address = deactivate_employee_address(address=add_employee_address(employee=self.employee))
        with self.assertRaises(ApplicationError):
            set_primary_address(employee=self.employee, address=address)


class EmergencyContactTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_add_contact(self):
        contact = add_emergency_contact(employee=self.employee, name="John Doe", relationship="Spouse")
        self.assertEqual(contact.employee_id, self.employee.pk)

    def test_one_active_primary_overall(self):
        c1 = add_emergency_contact(employee=self.employee, name="A", is_primary=True)
        c2 = add_emergency_contact(employee=self.employee, name="B", is_primary=True)
        c1.refresh_from_db()
        self.assertFalse(c1.is_primary)
        self.assertTrue(c2.is_primary)

    def test_deactivate_contact(self):
        contact = deactivate_emergency_contact(contact=add_emergency_contact(employee=self.employee, name="A", is_primary=True))
        self.assertFalse(contact.is_active)
        self.assertFalse(contact.is_primary)


class EmployeeDocumentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_upload_valid_document(self):
        document = add_employee_document(
            employee=self.employee, file_url="https://files.example.com/contract.pdf",
            file_name="contract.pdf", file_type="application/pdf", file_size=1024, uploaded_by=self.owner,
        )
        self.assertEqual(document.employee_id, self.employee.pk)

    def test_disallowed_extension_rejected(self):
        with self.assertRaises(ApplicationError):
            add_employee_document(employee=self.employee, file_url="https://files.example.com/x.exe", file_name="x.exe", uploaded_by=self.owner)

    def test_oversized_file_rejected(self):
        with self.assertRaises(ApplicationError):
            add_employee_document(
                employee=self.employee, file_url="https://files.example.com/big.pdf", file_name="big.pdf",
                file_type="application/pdf", file_size=50 * 1024 * 1024, uploaded_by=self.owner,
            )

    def test_delete_document(self):
        document = add_employee_document(employee=self.employee, file_url="https://files.example.com/x.pdf", file_name="x.pdf", uploaded_by=self.owner)
        document_id = document.pk
        delete_employee_document(document=document)
        from apps.employees.models import EmployeeDocument

        self.assertFalse(EmployeeDocument.objects.filter(pk=document_id).exists())


class CompensationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_create_compensation_profile(self):
        profile = create_compensation_profile(employee=self.employee, base_salary=Decimal("50000"), currency="NPR", effective_from="2026-01-01", created_by=self.owner)
        self.assertTrue(profile.is_active)

    def test_new_profile_closes_out_previous(self):
        first = create_compensation_profile(employee=self.employee, base_salary=Decimal("50000"), currency="NPR", effective_from="2026-01-01", created_by=self.owner)
        second = create_compensation_profile(employee=self.employee, base_salary=Decimal("60000"), currency="NPR", effective_from="2026-06-01", created_by=self.owner)
        first.refresh_from_db()
        self.assertFalse(first.is_active)
        self.assertIsNotNone(first.effective_to)
        self.assertTrue(second.is_active)

    def test_effective_from_must_be_after_current(self):
        create_compensation_profile(employee=self.employee, base_salary=Decimal("50000"), currency="NPR", effective_from="2026-06-01", created_by=self.owner)
        with self.assertRaises(ApplicationError):
            create_compensation_profile(employee=self.employee, base_salary=Decimal("60000"), currency="NPR", effective_from="2026-01-01", created_by=self.owner)

    def test_update_compensation_notes(self):
        profile = create_compensation_profile(employee=self.employee, base_salary=Decimal("50000"), currency="NPR", effective_from="2026-01-01", created_by=self.owner)
        profile = update_compensation_profile(profile=profile, notes="Annual review")
        self.assertEqual(profile.notes, "Annual review")
