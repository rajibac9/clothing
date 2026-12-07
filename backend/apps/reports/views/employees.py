"""GET /api/v1/reports/employees/"""

from ..params import resolve_period_from_request
from ..resolvers import resolve_employee
from ..selectors.employees import employee_sales_report
from .base import ReportAPIView


class EmployeeSalesReportView(ReportAPIView):
    permission_code = "reports.employees.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        employee = resolve_employee(request.tenant, request.query_params.get("employee"))
        return self.ok(employee_sales_report(tenant=request.tenant, period=period, employee=employee))
