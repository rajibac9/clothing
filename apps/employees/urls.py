from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import (
    DepartmentViewSet,
    EmergencyContactViewSet,
    EmployeeAddressViewSet,
    EmployeeCompensationProfileViewSet,
    EmployeeDocumentViewSet,
    EmployeeViewSet,
    JobPositionViewSet,
)

router = SimpleRouter()
router.register("departments", DepartmentViewSet, basename="department")
router.register("job-positions", JobPositionViewSet, basename="job-position")
router.register("employee-addresses", EmployeeAddressViewSet, basename="employee-address")
router.register("emergency-contacts", EmergencyContactViewSet, basename="emergency-contact")
router.register("employee-documents", EmployeeDocumentViewSet, basename="employee-document")
router.register("employee-compensation", EmployeeCompensationProfileViewSet, basename="employee-compensation")
router.register("employees", EmployeeViewSet, basename="employee")

urlpatterns = [
    path("", include(router.urls)),
]
