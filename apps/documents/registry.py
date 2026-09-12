"""
The server-side allowlist for generic attachments (spec sections 9-10,
55, 75-77) — the ONLY place a string like `"SUPPLIER"` is ever mapped to
a real Django model. `views.py`'s attachment endpoints accept EXACTLY
this string set for `entity_type`; anything else is a 400, never a
lookup against the raw Django ContentType framework by client-supplied
app label/model name (which would let a client probe for content types
of models never meant to be attachable at all).

Deliberately EXCLUDES `Expense` (Phase 16 already has `ExpenseAttachment`)
and `Employee` (Phase 18 already has `EmployeeDocument`) — see
`models/attachment.py`'s own docstring for why this app never builds a
second, competing attachment mechanism for either.

Each entry supplies:
- `model`: the Django model class.
- `tenant_of(obj)`: resolves the owning `Tenant` from an instance —
  every entry's owning chain differs (`Supplier`/`Customer` are direct
  `TenantOwnedModel`; `PurchaseOrder` too; `BusinessProfile` IS the
  business, one hop from `Tenant` itself).
- `lookup(tenant, public_id)`: the ONE tenant-scoped query used to
  resolve `entity_id` (a `public_id`, never an internal pk) into a real
  object — a well-formed id belonging to another tenant raises
  `Model.DoesNotExist`, exactly like every other resolver in this
  project (Development Rule 12).
- `permission_code`: the RBAC permission required to VIEW/manage this
  entity type's own attachments — reuses each owning app's OWN already-
  seeded permission, never a new one (spec section 14's own "documents.*"
  permissions gate the ACT of uploading/downloading; whether you may see
  THIS record's attachments at all is still that record's own permission).
"""


def _supplier_entry():
    from apps.suppliers.models import Supplier

    return dict(
        model=Supplier,
        tenant_of=lambda obj: obj.tenant,
        lookup=lambda tenant, public_id: Supplier.objects.get(tenant=tenant, public_id=public_id),
        permission_code="suppliers.supplier.view",
    )


def _customer_entry():
    from apps.customers.models import Customer

    return dict(
        model=Customer,
        tenant_of=lambda obj: obj.tenant,
        lookup=lambda tenant, public_id: Customer.objects.get(tenant=tenant, public_id=public_id),
        permission_code="customers.customer.view",
    )


def _purchase_order_entry():
    from apps.purchasing.models import PurchaseOrder

    return dict(
        model=PurchaseOrder,
        tenant_of=lambda obj: obj.tenant,
        lookup=lambda tenant, public_id: PurchaseOrder.objects.get(tenant=tenant, public_id=public_id),
        permission_code="purchasing.purchase_order.view",
    )


def _goods_receipt_entry():
    from apps.purchasing.models import GoodsReceipt

    return dict(
        model=GoodsReceipt,
        tenant_of=lambda obj: obj.tenant,
        lookup=lambda tenant, public_id: GoodsReceipt.objects.get(tenant=tenant, public_id=public_id),
        permission_code="purchasing.receipt.view",
    )


def _business_profile_entry():
    from apps.businesses.models import BusinessProfile

    return dict(
        model=BusinessProfile,
        tenant_of=lambda obj: obj.tenant,
        lookup=lambda tenant, public_id: BusinessProfile.objects.get(tenant=tenant),  # one per tenant — public_id unused
        permission_code="business.business.view",
    )


# Built lazily (functions, not a module-level dict of model classes) so
# importing this module never forces every other app to already be
# fully loaded — the same "avoid app-loading-order coupling" reasoning
# apps.notifications.resolvers/signals already apply throughout.
_BUILDERS = {
    "SUPPLIER": _supplier_entry,
    "CUSTOMER": _customer_entry,
    "PURCHASE_ORDER": _purchase_order_entry,
    "GOODS_RECEIPT": _goods_receipt_entry,
    "BUSINESS_PROFILE": _business_profile_entry,
}


def get_attachable_entry(entity_type):
    builder = _BUILDERS.get(entity_type)
    if builder is None:
        return None
    return builder()


def attachable_entity_types():
    return sorted(_BUILDERS.keys())
