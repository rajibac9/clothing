from rest_framework import serializers

from ..models import Employee
from .address import EmployeeAddressSerializer
from .document import EmployeeDocumentSerializer
from .emergency_contact import EmergencyContactSerializer


class EmployeeSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    business_id = serializers.UUIDField(source="business.public_id", read_only=True)
    user_id = serializers.UUIDField(source="user.public_id", read_only=True, allow_null=True)
    user_email = serializers.CharField(source="user.email", read_only=True, allow_null=True)
    department_id = serializers.UUIDField(source="department.public_id", read_only=True, allow_null=True)
    department_name = serializers.CharField(source="department.name", read_only=True, allow_null=True)
    position_id = serializers.UUIDField(source="position.public_id", read_only=True, allow_null=True)
    position_name = serializers.CharField(source="position.name", read_only=True, allow_null=True)
    manager_id = serializers.UUIDField(source="manager.public_id", read_only=True, allow_null=True)
    manager_name = serializers.CharField(source="manager.display_name", read_only=True, allow_null=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True, allow_null=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True, allow_null=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True, allow_null=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True, allow_null=True)
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = Employee
        fields = [
            "id", "business_id", "employee_number", "user_id", "user_email",
            "first_name", "middle_name", "last_name", "display_name", "full_name",
            "gender", "date_of_birth", "email", "phone", "mobile_phone", "profile_photo",
            "department_id", "department_name", "position_id", "position_name",
            "manager_id", "manager_name", "branch_id", "branch_name", "warehouse_id", "warehouse_name",
            "employment_type", "employment_status", "is_active",
            "hire_date", "probation_end_date", "termination_date", "termination_reason",
            "notes", "created_at", "updated_at",
        ]
        read_only_fields = fields


class EmployeeListSerializer(EmployeeSerializer):
    """Lighter shape for list responses — omits DOB/notes (spec section
    41's own "LIST and DETAIL are allowed to differ" precedent,
    Development Rule 41)."""

    class Meta(EmployeeSerializer.Meta):
        fields = [f for f in EmployeeSerializer.Meta.fields if f not in ("date_of_birth", "notes")]
        read_only_fields = fields


class EmployeeDetailSerializer(EmployeeSerializer):
    addresses = EmployeeAddressSerializer(many=True, read_only=True)
    emergency_contacts = EmergencyContactSerializer(many=True, read_only=True)
    documents = EmployeeDocumentSerializer(many=True, read_only=True)

    class Meta(EmployeeSerializer.Meta):
        fields = EmployeeSerializer.Meta.fields + ["addresses", "emergency_contacts", "documents"]
        read_only_fields = fields


class EmployeeCreateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100)
    middle_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=100)
    display_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    gender = serializers.ChoiceField(choices=Employee._meta.get_field("gender").choices, required=False, default="unspecified")
    date_of_birth = serializers.DateField(required=False, allow_null=True)

    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    mobile_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    profile_photo = serializers.URLField(required=False, allow_blank=True, default="")

    department_id = serializers.UUIDField(required=False, allow_null=True)
    position_id = serializers.UUIDField(required=False, allow_null=True)
    manager_id = serializers.UUIDField(required=False, allow_null=True)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)

    employment_type = serializers.ChoiceField(choices=Employee._meta.get_field("employment_type").choices, required=False, default="full_time")
    hire_date = serializers.DateField()
    probation_end_date = serializers.DateField(required=False, allow_null=True)

    notes = serializers.CharField(required=False, allow_blank=True, default="")


class EmployeeUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100, required=False)
    middle_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=100, required=False)
    display_name = serializers.CharField(max_length=255, required=False, allow_blank=True)

    gender = serializers.ChoiceField(choices=Employee._meta.get_field("gender").choices, required=False)
    date_of_birth = serializers.DateField(required=False, allow_null=True)

    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    mobile_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    profile_photo = serializers.URLField(required=False, allow_blank=True)

    department_id = serializers.UUIDField(required=False, allow_null=True)
    position_id = serializers.UUIDField(required=False, allow_null=True)
    manager_id = serializers.UUIDField(required=False, allow_null=True)

    employment_type = serializers.ChoiceField(choices=Employee._meta.get_field("employment_type").choices, required=False)
    probation_end_date = serializers.DateField(required=False, allow_null=True)

    notes = serializers.CharField(required=False, allow_blank=True)


class TerminateEmployeeSerializer(serializers.Serializer):
    termination_date = serializers.DateField(required=False)
    termination_reason = serializers.CharField(max_length=255)


class ResignRetireEmployeeSerializer(serializers.Serializer):
    termination_date = serializers.DateField(required=False)
    termination_reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class AssignBranchSerializer(serializers.Serializer):
    branch_id = serializers.UUIDField(allow_null=True)


class AssignWarehouseSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField(allow_null=True)


class LinkUserSerializer(serializers.Serializer):
    user_id = serializers.UUIDField()
