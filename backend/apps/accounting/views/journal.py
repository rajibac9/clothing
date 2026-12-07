"""
    GET/POST  /api/v1/accounting/journals/            ?status= ?source_type= ?reference= ?account=
                                                        ?entry_date_from= ?entry_date_to= ?search= ?ordering=
    GET/PATCH /api/v1/accounting/journals/{id}/         PATCH (lines) only while DRAFT
    GET/POST  /api/v1/accounting/journals/{id}/lines/
    DELETE    /api/v1/accounting/journals/{id}/lines/{line_id}/
    POST      /api/v1/accounting/journals/{id}/post/
    POST      /api/v1/accounting/journals/{id}/reverse/

No DELETE on the journal itself and no PATCH once POSTED (spec section
45's mandatory immutability) — a mistaken DRAFT is simply never posted;
a mistaken POSTED entry is corrected only via `reverse/`.
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import JournalEntry
from ..resolvers import resolve_account, resolve_branch, resolve_business, resolve_customer, resolve_supplier, resolve_warehouse
from ..serializers import (
    JournalEntryCreateSerializer,
    JournalEntryLineInputSerializer,
    JournalEntryLineSerializer,
    JournalEntrySerializer,
    ReverseJournalEntrySerializer,
)
from ..services import add_journal_line, create_journal_entry, post_journal_entry, remove_journal_line, reverse_journal_entry


class JournalEntryViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = JournalEntry.objects.select_related("business", "fiscal_year", "accounting_period", "posted_by", "created_by").prefetch_related("lines__account")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["journal_number", "description", "reference"]
    ordering_fields = ["entry_date", "created_at", "journal_number"]
    ordering = ["-entry_date", "-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return JournalEntryCreateSerializer
        return JournalEntrySerializer

    def get_permissions(self):
        code = {
            "create": "accounting.journal.create",
            "add_line": "accounting.journal.update",
            "remove_line": "accounting.journal.update",
            "post": "accounting.journal.post",
            "reverse": "accounting.journal.reverse",
        }.get(self.action, "accounting.journal.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("source_type"):
            queryset = queryset.filter(source_type=params["source_type"])
        if params.get("account"):
            queryset = queryset.filter(lines__account__public_id=params["account"]).distinct()
        if params.get("entry_date_from"):
            queryset = queryset.filter(entry_date__gte=params["entry_date_from"])
        if params.get("entry_date_to"):
            queryset = queryset.filter(entry_date__lte=params["entry_date_to"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        raw_lines = data.pop("lines", [])
        business = resolve_business(request.tenant)
        lines = [self._resolve_line(request.tenant, raw) for raw in raw_lines]
        journal_entry = create_journal_entry(tenant=request.tenant, business=business, created_by=request.user, lines=lines, **data)
        return Response(JournalEntrySerializer(journal_entry).data, status=201)

    def _resolve_line(self, tenant, raw):
        line = dict(raw)
        line["account"] = resolve_account(tenant, line.pop("account_id"))
        line["customer"] = resolve_customer(tenant, line.pop("customer_id", None))
        line["supplier"] = resolve_supplier(tenant, line.pop("supplier_id", None))
        line["branch"] = resolve_branch(tenant, line.pop("branch_id", None))
        line["warehouse"] = resolve_warehouse(tenant, line.pop("warehouse_id", None))
        return line

    @action(detail=True, methods=["post"], url_path="lines")
    def add_line(self, request, public_id=None):
        journal_entry = self.get_object()
        serializer = JournalEntryLineInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        line_data = self._resolve_line(request.tenant, dict(serializer.validated_data))
        add_journal_line(journal_entry=journal_entry, **line_data)
        journal_entry.refresh_from_db()
        return Response(JournalEntrySerializer(journal_entry).data, status=201)

    @action(detail=True, methods=["delete"], url_path="lines/(?P<line_id>[0-9]+)")
    def remove_line(self, request, public_id=None, line_id=None):
        journal_entry = self.get_object()
        line = journal_entry.lines.filter(pk=line_id).first()
        if line is None:
            raise NotFound("This journal line was not found.")
        remove_journal_line(line=line)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def post(self, request, public_id=None):
        journal_entry = post_journal_entry(journal_entry=self.get_object(), actor=request.user)
        return Response(JournalEntrySerializer(journal_entry).data)

    @action(detail=True, methods=["post"])
    def reverse(self, request, public_id=None):
        serializer = ReverseJournalEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reversal = reverse_journal_entry(original=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(JournalEntrySerializer(reversal).data, status=201)
