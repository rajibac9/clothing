from .address import CustomerAddressViewSet
from .customer import CustomerViewSet
from .duplicate_check import CustomerDuplicateCheckView
from .group import CustomerGroupViewSet

__all__ = ["CustomerAddressViewSet", "CustomerViewSet", "CustomerDuplicateCheckView", "CustomerGroupViewSet"]
