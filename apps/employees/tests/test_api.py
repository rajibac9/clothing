from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_department, make_position, make_tenant_with_business


class EmployeeAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_employee(self):
        response = self.client.post(
            "/api/v1/employees/", {"first_name": "Jane", "last_name": "Doe", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["data"]["employee_number"].startswith("EMP-"))
        self.assertEqual(response.data["data"]["display_name"], "Jane Doe")

    def test_full_lifecycle_via_api(self):
        create_response = self.client.post(
            "/api/v1/employees/", {"first_name": "John", "last_name": "Smith", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        employee_id = create_response.data["data"]["id"]

        suspend_response = self.client.post(f"/api/v1/employees/{employee_id}/suspend/", format="json", **self._headers())
        self.assertEqual(suspend_response.status_code, status.HTTP_200_OK, suspend_response.data)
        self.assertEqual(suspend_response.data["data"]["employment_status"], "suspended")

        activate_response = self.client.post(f"/api/v1/employees/{employee_id}/activate/", format="json", **self._headers())
        self.assertEqual(activate_response.status_code, status.HTTP_200_OK)

        terminate_response = self.client.post(
            f"/api/v1/employees/{employee_id}/terminate/", {"termination_reason": "Restructuring"}, format="json", **self._headers()
        )
        self.assertEqual(terminate_response.status_code, status.HTTP_200_OK, terminate_response.data)
        self.assertEqual(terminate_response.data["data"]["employment_status"], "terminated")
        self.assertFalse(terminate_response.data["data"]["is_active"])

    def test_arbitrary_status_patch_ignored(self):
        create_response = self.client.post(
            "/api/v1/employees/", {"first_name": "A", "last_name": "B", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        employee_id = create_response.data["data"]["id"]
        response = self.client.patch(f"/api/v1/employees/{employee_id}/", {"employment_status": "terminated"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["employment_status"], "active")

    def test_create_department_and_position(self):
        dept_response = self.client.post("/api/v1/departments/", {"name": "Finance", "code": "FIN1"}, format="json", **self._headers())
        self.assertEqual(dept_response.status_code, status.HTTP_201_CREATED, dept_response.data)
        dept_id = dept_response.data["data"]["id"]

        pos_response = self.client.post(
            "/api/v1/job-positions/", {"name": "Accountant", "code": "ACCT1", "department_id": dept_id}, format="json", **self._headers()
        )
        self.assertEqual(pos_response.status_code, status.HTTP_201_CREATED, pos_response.data)
        self.assertEqual(pos_response.data["data"]["department_id"], dept_id)

    def test_employee_addresses_via_api(self):
        create_response = self.client.post(
            "/api/v1/employees/", {"first_name": "A", "last_name": "B", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        employee_id = create_response.data["data"]["id"]

        add_response = self.client.post(
            f"/api/v1/employees/{employee_id}/addresses/", {"address_type": "home", "city": "Kathmandu"}, format="json", **self._headers()
        )
        self.assertEqual(add_response.status_code, status.HTTP_201_CREATED, add_response.data)
        address_id = add_response.data["data"]["id"]

        list_response = self.client.get(f"/api/v1/employees/{employee_id}/addresses/", **self._headers())
        self.assertEqual(len(list_response.data["results"]), 1)

        delete_response = self.client.delete(f"/api/v1/employee-addresses/{address_id}/", **self._headers())
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_employee_search_and_filter(self):
        self.client.post(
            "/api/v1/employees/", {"first_name": "Searchable", "last_name": "Person", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        response = self.client.get("/api/v1/employees/?search=Searchable", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 1)

        response2 = self.client.get("/api/v1/employees/?employment_status=terminated", **self._headers())
        self.assertEqual(len(response2.data["results"]), 0)

    def test_link_and_unlink_user_via_api(self):
        from apps.roles.tests.factories import add_member, make_user

        create_response = self.client.post(
            "/api/v1/employees/", {"first_name": "A", "last_name": "B", "hire_date": "2026-01-15"}, format="json", **self._headers()
        )
        employee_id = create_response.data["data"]["id"]
        user = make_user("api_link_user")
        add_member(self.tenant, user, role_codes=["EMPLOYEE"])

        link_response = self.client.post(f"/api/v1/employees/{employee_id}/link-user/", {"user_id": str(user.public_id)}, format="json", **self._headers())
        self.assertEqual(link_response.status_code, status.HTTP_200_OK, link_response.data)
        self.assertEqual(link_response.data["data"]["user_id"], str(user.public_id))

        unlink_response = self.client.post(f"/api/v1/employees/{employee_id}/unlink-user/", format="json", **self._headers())
        self.assertEqual(unlink_response.status_code, status.HTTP_200_OK)
        self.assertIsNone(unlink_response.data["data"]["user_id"])
