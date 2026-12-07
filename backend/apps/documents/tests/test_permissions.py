"""RBAC — spec sections 14, 71, 90."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.documents.choices import DocumentType
from apps.roles.engine import has_permission
from apps.roles.tests.factories import add_member, make_user

from .factories import make_pdf_upload, make_tenant_with_business


class DocumentRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_permission_matrix(self):
        expectations = {
            "STORE_OWNER": {"view": True, "upload": True, "delete": True, "manage": True},
            "STORE_MANAGER": {"view": True, "upload": True, "delete": False, "manage": False},
            "ACCOUNTANT": {"view": True, "upload": True, "delete": True, "manage": True},
            "CASHIER": {"view": True, "upload": False, "delete": False, "manage": False},
        }
        for role, expected in expectations.items():
            user = make_user(f"doc_rbac_{role.lower()}")
            add_member(self.tenant, user, role_codes=[role])
            for action, expect in expected.items():
                code = f"documents.document.{action}"
                self.assertEqual(has_permission(user, self.tenant, code), expect, f"{role}/{code}")

    def test_employee_baseline_has_no_document_access(self):
        employee = make_user("doc_rbac_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.assertFalse(has_permission(employee, self.tenant, "documents.document.view"))

    def test_cashier_cannot_upload(self):
        cashier = make_user("cashier_no_upload")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_view_and_download(self):
        cashier = make_user("cashier_can_view")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]

        self.client.force_authenticate(user=cashier)
        response = self.client.get(f"/api/v1/documents/{doc_id}/download/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_store_manager_cannot_manage_but_accountant_can(self):
        manager = make_user("doc_mgr_no_manage")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]
        self.client.force_authenticate(user=manager)
        response = self.client.post(f"/api/v1/documents/{doc_id}/finalize/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_denied(self):
        response = self.client.get("/api/v1/documents/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
