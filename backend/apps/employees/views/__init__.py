from .department import DepartmentViewSet
from .employee import EmployeeViewSet
from .position import JobPositionViewSet
from .subresources import (
    EmergencyContactViewSet,
    EmployeeAddressViewSet,
    EmployeeCompensationProfileViewSet,
    EmployeeDocumentViewSet,
)

__all__ = [
    "DepartmentViewSet",
    "EmployeeViewSet",
    "JobPositionViewSet",
    "EmergencyContactViewSet",
    "EmployeeAddressViewSet",
    "EmployeeCompensationProfileViewSet",
    "EmployeeDocumentViewSet",
]
