# Phase A — Clothing & Fancy Retail Edition: Implementation Audit

**Audit Date:** 2026-11-07  
**Scope:** Milestone A0 — Repository Inspection & Implementation Plan for Phase A (`Size/Color Matrix`, `Bulk Variant Creation`, `Barcode Label Printing`, `Variant-Level Stock Management`, `Retail-Specific Product Reports`)

---

## Executive Summary

The ERPFORNEPAL backend already possesses a solid, multi-tenant foundation for product attributes, product variants, warehouse-level variant inventory balances, immutable stock movements, POS barcode/variant lookup, ReportLab PDF generation, and CSV report exports. However, several **critical backend retail endpoints/selectors** and **nearly all frontend variant/matrix/barcode/variant-stock UI surfaces** are currently **PARTIAL** or **MISSING**.

Importantly, **no destructive schema change or parallel table is required**: all five Phase A deliverables can be built cleanly on top of the existing `Product`, `AttributeDefinition`, `AttributeOption`, `ProductVariant`, `ProductVariantAttributeValue`, `InventoryItem`, `InventoryBalance`, `StockMovement`, `SalesOrderLine`, and `POSCartItem` models without breaking any existing API contracts.

| Deliverable | Overall Status | Backend Status | Frontend Status | Schema Migration Needed? |
| :--- | :---: | :---: | :---: | :---: |
| **4.1 Size/Color Matrix** | **PARTIAL** | **PARTIAL** (Models & CRUD exist; matrix summary/stock-coupled view missing) | **MISSING** (No Variant/Matrix UI or Attribute Option UI) | **No** (Existing `AttributeDefinition`, `AttributeOption`, `ProductVariant`, `ProductVariantAttributeValue` cover all fields) |
| **4.2 Bulk Variant Creation** | **PARTIAL** | **PARTIAL** (`generate_variant_combinations` helper exists; no bulk preview/create API endpoint or SKU/barcode generator) | **MISSING** (No bulk generator wizard/grid UI) | **No** |
| **4.3 Barcode Label Printing** | **MISSING** | **MISSING** (Barcode uniqueness & POS lookup exist; no barcode auto-generation or label PDF/SVG endpoint) | **MISSING** (No barcode label preview/print modal or batch print flow) | **No** (`reportlab.graphics.barcode` is already installed in `.venv` via `reportlab==4.2.5`) |
| **4.4 Variant-Level Stock Management** | **PARTIAL** | **EXISTING / PARTIAL** (`InventoryItem` & `InventoryBalance` already support `variant`, `reorder_level`, movements, transfers, counts; `InventoryBalanceSerializer` lacks variant attribute summary) | **PARTIAL / MISSING** (`InventoryListPage`, `ReceiveStockPage`, `TransferFormPage`, and `POSTerminal` only pass `product_id` and ignore `variant_id`) | **No** |
| **4.5 Retail-Specific Product Reports** | **PARTIAL** | **PARTIAL** (`variant_report`, `top_products`, `worst_performing_products`, `low_stock_report`, `inventory_aging_report` exist; missing Size Performance, Color/Attribute Performance, Variant Stock Report, Slow-Moving Variant metrics, and PDF/CSV export on retail reports) | **PARTIAL / MISSING** (`SalesReportsPanel` & `InventoryReportsPanel` do not expose Variant Sales, Size Performance, Color Performance, or Variant Stock tabs/filters/exports) | **No** |

---

## Detailed Audit by Deliverable

### 4.1 Size / Color Matrix

| Sub-Requirement | Status | Existing Implementation & File Citations | Gaps to Close in Phase A |
| :--- | :---: | :--- | :--- |
| **Tenant-scoped Variant Attributes (`Size`, `Color`, etc.)** | **EXISTING** (Backend)<br>**MISSING** (Frontend) | - Models: `AttributeDefinition` (`apps/products/models/attribute.py`, lines 18–83) with `data_type="choice"`, `is_variant_attribute=True`, and `AttributeOption` (`lines 147–210`) with `value`, `code`, `sort_order`, `is_active`.<br>- APIs: `AttributeDefinitionViewSet` (`apps/products/views/attribute.py`, `/api/v1/attributes/`) and `AttributeOptionViewSet` (`apps/products/views/attribute_option.py`, `/api/v1/attribute-options/`).<br>- Tests: `apps/products/tests/test_attribute_api.py`, `test_attribute_option_api.py`. | - Note: `AttributeDefinition.clean()` requires non-empty `choices` JSON list when `data_type="choice"`; our attribute seeding/helper service will keep `choices` and `AttributeOption` rows synchronized.<br>- Add a quick **Retail Preset Seeder / Bootstrap action** (`POST /api/v1/attributes/seed-retail-presets/`) that idempotently creates standard `Size` (`XS, S, M, L, XL, XXL, Free Size, 28, 30, 32, 34, 36, 38, 40, 42`) and `Color` (`Black, White, Red, Blue, Navy, Green, Yellow, Pink, Maroon, Grey, Beige, Brown, Multi`) attributes & options for the tenant.<br>- Build Frontend Attribute & Option management UI + selector in `frontend/src/features/products/`. |
| **Variant Combination Uniqueness & Signature** | **EXISTING** | - Model: `ProductVariant` (`apps/products/models/variant.py`, lines 23–164) enforces `UniqueConstraint(fields=["product", "combination_signature"])`.<br>- Service: `compute_combination_signature` & `validate_variant_attributes` (`apps/products/services/variant.py`, lines 30–103) prevent duplicate `(Product, Size, Color)` combinations.<br>- Tests: `apps/products/tests/test_variant_attributes.py`. | - None at model level; reuse `compute_combination_signature` in bulk creation. |
| **Product Detail Matrix View (Rows = Size, Columns = Color)** | **MISSING** | - `ProductDetailPage.tsx` (`frontend/src/features/products/ProductDetailPage.tsx`, lines 103–112) only has tabs `overview`, `pricing`, `images`, `attributes`.<br>- `productsApi` (`frontend/src/api/services/products.ts`) has no variant or attribute API methods. | - Add `GET /api/v1/products/{id}/matrix/` (or enrich `/api/v1/variants/?product={id}` with aggregated stock & warehouse breakdown) returning variants, axis definitions (`Size`, `Color`, or generic 1D/2D attributes), cell mapping, and per-variant `on_hand_quantity`, `reserved_quantity`, `available_quantity`, `is_low_stock`.<br>- Build `ProductVariantsTab.tsx` & `VariantMatrixGrid.tsx` inside `ProductDetailPage.tsx` showing the 2D `Size × Color` matrix (with fallback list/1D view for >2 attributes) and cell-level SKU, price, status, and stock badge. |
| **Variant-Level Edit / Enable / Disable** | **EXISTING** (Backend)<br>**MISSING** (Frontend) | - API: `ProductVariantViewSet` (`apps/products/views/variant.py`, `/api/v1/variants/{id}/`, `/activate/`, `/deactivate/`, `/archive/`).<br>- Service: `ProductVariantService.update_variant`, `activate_variant`, `deactivate_variant` (`apps/products/services/variant.py`, lines 155–234). | - Wire up frontend modal/drawer in `ProductVariantsTab.tsx` to edit individual variant SKU, barcode, cost price, selling price, status, and opening/adjustment stock. |

---

### 4.2 Bulk Variant Creation

| Sub-Requirement | Status | Existing Implementation & File Citations | Gaps to Close in Phase A |
| :--- | :---: | :--- | :--- |
| **Cartesian Combination Generator** | **PARTIAL** | - `generate_variant_combinations(*, product, attribute_options)` exists in `apps/products/services/variant.py` (lines 237–265) and is tested in `apps/products/tests/test_variant_attributes.py`.<br>- Not exposed via any REST endpoint. | - Expose `POST /api/v1/products/{id}/variants/bulk-preview/` and `POST /api/v1/products/{id}/variants/bulk-create/` on `ProductViewSet` (`apps/products/views/product.py`). |
| **Deterministic SKU & Barcode Generation + Collision Handling** | **PARTIAL** | - `check_sku_unique_for_tenant` and `check_barcode_unique_for_tenant` exist in `apps/products/services/identifiers.py` (lines 19–51).<br>- No automatic SKU formatter (`{PRODUCT_SKU}-{COLOR}-{SIZE}`) or barcode generator exists yet. | - Add deterministic SKU generation (`{product.sku}-{opt1.code}-{opt2.code}` uppercased/slugified, with collision suffix `-2`, `-3` if already taken in tenant) and optional auto-barcode generation in `apps/products/services/variant.py`.<br>- Detect already-existing combinations on the product (`already_exists: true`) so re-running bulk generation skips or updates cleanly without IntegrityError. |
| **Transactional Bulk Creation with Per-Row Overrides & Initial Stock** | **MISSING** | - Only single-variant `POST /api/v1/variants/` exists (`apps/products/views/variant.py`, lines 77–91). | - Implement `ProductVariantService.bulk_create_variants` inside `@transaction.atomic`: creates selected combinations, applies per-row overrides (`sku`, `barcode`, `cost_price`, `selling_price`, `compare_at_price`, `status`), ensures `InventoryItem` is created, and optionally posts initial `opening_stock` + `reorder_level` to a selected `warehouse_id` via `record_opening_stock` (`apps/inventory/services/stock.py`). |
| **Frontend Bulk Variant Generator Wizard / Grid** | **MISSING** | - No frontend component exists. | - Build `BulkVariantGeneratorModal.tsx` in `frontend/src/features/products/`:<br>  1. Select attributes (e.g., Size, Color) & check option values (with quick "+ Add Option" & "Load Clothing Presets").<br>  2. Preview generated combinations in an editable table (bulk-fill selling/cost price, reorder level, opening stock, warehouse, auto-generate barcodes, uncheck unwanted rows).<br>  3. Submit transactionally and refresh product matrix & inventory queries. |

---

### 4.3 Barcode Label Printing

| Sub-Requirement | Status | Existing Implementation & File Citations | Gaps to Close in Phase A |
| :--- | :---: | :--- | :--- |
| **Barcode Storage & Uniqueness** | **EXISTING** | - `Product.barcode` (`apps/products/models/product.py`) and `ProductVariant.barcode` (`apps/products/models/variant.py`).<br>- Tenant-wide cross-table uniqueness enforced by `check_barcode_unique_for_tenant` (`apps/products/services/identifiers.py`, lines 35–51). | - Add `POST /api/v1/products/{id}/generate-barcodes/` (and variant-level auto-barcode generation) producing deterministic, unique Code128 / EAN-13 compatible barcode strings when a product or variant has a blank barcode. |
| **Barcode Label PDF / Print Generation Endpoint** | **MISSING** | - `reportlab==4.2.5` is installed in `requirements/base.txt` (`line 33`) and used in `apps/documents/document_generators.py` (`_DocumentCanvas`).<br>- `reportlab.graphics.barcode.code128.Code128` is available in the installed `reportlab` package.<br>- No barcode label endpoint exists. | - Create `apps/products/services/barcode_labels.py` and endpoint `POST /api/v1/variants/barcode-labels/` (and `GET/POST /api/v1/products/{id}/barcode-labels/`):<br>  - Supports paper/label presets: **Thermal Roll (`50x25mm`, `40x20mm`, `38x25mm`)** and **A4 Sheet Grid (`A4 3×8 = 24 labels`, `A4 4×10 = 40 labels`)**.<br>  - Renders crisp vector **Code128** barcode bars via ReportLab + store name, product name, Size/Color attributes, SKU, barcode digits, and formatted selling price (`NPR` / tenant currency).<br>  - Supports custom label quantity per variant (or auto-fill from current warehouse stock / received stock quantity).<br>  - Returns either a downloadable/printable `application/pdf` stream or JSON label metadata for browser print preview. |
| **Frontend Barcode Label Preview & Print Modal** | **MISSING** | - No barcode UI exists in `frontend/src/`. | - Build `BarcodeLabelPrintModal.tsx` (`frontend/src/features/products/BarcodeLabelPrintModal.tsx`):<br>  - Accessible from `ProductDetailPage` (print all/selected variants), `ProductsListPage`, and `InventoryListPage`.<br>  - Interactive live visual preview of labels (SVG Code128 rendering in browser + PDF generation download/print button), label size selector (`50×25mm Thermal`, `38×25mm Thermal`, `A4 24-up`, `A4 40-up`), toggleable fields (`Store Name`, `Price`, `SKU`, `Variant Attributes`), and per-variant quantity inputs with "Match On-Hand Stock" quick button. |

---

### 4.4 Variant-Level Stock Management

| Sub-Requirement | Status | Existing Implementation & File Citations | Gaps to Close in Phase A |
| :--- | :---: | :--- | :--- |
| **Variant-Aware Inventory Ledger (`InventoryItem`, `InventoryBalance`, `StockMovement`)** | **EXISTING** | - `InventoryItem` (`apps/inventory/models/item.py`, lines 30–103) tracks `(product, variant)` with separate DB uniqueness constraints for simple products vs variants.<br>- `InventoryBalance` (`apps/inventory/models/balance.py`, lines 26–92) tracks `on_hand_quantity`, `reserved_quantity`, `available_quantity`, `reorder_level`, `reorder_quantity`, `is_low_stock` per `(warehouse, item)`.<br>- `apps/inventory/services/stock.py` (`record_opening_stock`, `receive_stock`, `adjust_stock`), `transfers.py`, `counts.py`, `reservations.py` all operate on `InventoryItem` (product or variant).<br>- Tests: `apps/inventory/tests/test_opening_stock.py`, `test_receiving.py`, `test_adjustments.py`, `test_transfers.py`, `test_balance_api.py`. | - Enrich `InventoryBalanceSerializer` (`apps/inventory/serializers/balance.py`) and `StockMovementSerializer` (`apps/inventory/serializers/movement.py`) with `variant_sku`, `variant_attributes` (e.g. `{"Size": "M", "Color": "Black"}`), `product_base_name`, `category_name`, `brand_name`, `branch_id`, and `branch_name` so the frontend can display and filter by Size, Color, and Branch clearly. |
| **Inventory Filter by Attribute (Size / Color) & Product Variant** | **PARTIAL** | - `InventoryBalanceViewSet` (`apps/inventory/views/balance.py`, lines 43–77) already filters by `warehouse`, `branch`, `product`, `variant`, `sku`, `barcode`, `low_stock`, and `search`. | - Add query filters `?category=`, `?brand=`, `?attribute_option=` / `?size=` / `?color=`, and `?has_variant=true|false` on `InventoryBalanceViewSet` (`apps/inventory/views/balance.py`). |
| **Frontend Variant Picker in Stock Operations (`Receive`, `Adjust`, `Opening Stock`, `Transfer`)** | **PARTIAL / MISSING** | - `ProductPicker.tsx` (`frontend/src/components/patterns/ProductPicker.tsx`) only selects a `Product` (`{ id, name }`), never a `ProductVariant`.<br>- `ReceiveStockPage.tsx` (`line 30`) and `TransferFormPage.tsx` (`line 55`) only send `product_id` and have no UI for `variant_id`, Adjust Stock, Opening Stock, or Reorder Level settings! | - Upgrade `ProductPicker.tsx` (or add `VariantAwareProductPicker.tsx`) so when a product with `has_variants=true` is chosen (or searched by variant SKU/barcode), the user selects the specific Size/Color variant (or sees variant stock badges).<br>- Add **Adjust Stock Modal**, **Opening Stock Modal**, and **Reorder Threshold (`reorder_level`) Editor** directly in `InventoryListPage.tsx` and `ProductVariantsTab.tsx`, and make `ReceiveStockPage.tsx` and `TransferFormPage.tsx` fully variant-aware. |
| **POS Variant Selection & Barcode Scan Flow** | **PARTIAL** | - Backend `lookup_product_by_barcode` & `search_pos_products` (`apps/pos/services/product_lookup.py`, lines 77–162) already return `variant_id`, `display_name`, `sku`, `barcode`, `unit_price`, and `available_quantity` per variant!<br>- **Bug in Frontend `POSTerminal.tsx`** (`frontend/src/features/pos/POSTerminal.tsx`, lines 55–57 & 115): `addProduct` only accepts `productId: string` and sends `{ product_id: productId, quantity: "1" }`, dropping `p.variant_id`! Also key `key={p.product_id}` collides when multiple variants of the same product are returned by `/pos/products/search/`. | - Fix `POSTerminal.tsx` (`frontend/src/features/pos/POSTerminal.tsx`) to pass `{ product_id: p.product_id, variant_id: p.variant_id ?? undefined, quantity: "1" }`, use `key={p.variant_id ?? p.product_id}`, display variant attributes/SKU/available stock clearly, and support instant barcode scan-to-cart on Enter in the POS search bar. |

---

### 4.5 Retail-Specific Product Reports

| Sub-Requirement | Status | Existing Implementation & File Citations | Gaps to Close in Phase A |
| :--- | :---: | :--- | :--- |
| **1. Variant Stock Report (by Product, Variant, Size, Color, Branch, Warehouse)** | **PARTIAL** | - `low_stock_report` & `out_of_stock_report` exist in `apps/reports/selectors/inventory.py` (`lines 78–114`), returning `b.item.display_name`, `sku`, `warehouse_name`, `current_stock`, `reorder_level`.<br>- Missing a comprehensive Variant Stock Report endpoint with Size/Color attributes, reserved/available/on-hand stock, cost/retail value, and stock status (`in_stock`, `low_stock`, `out_of_stock`). | - Add `variant_stock_report` selector in `apps/reports/selectors/inventory.py` and `VariantStockReportView` (`GET /api/v1/reports/inventory/variants/`) with filters (`branch`, `warehouse`, `category`, `brand`, `product`, `size`, `color`, `stock_status`) + CSV/PDF export. |
| **2. Sales by Size Report** | **MISSING** | - `variant_report` (`apps/reports/selectors/products.py`, lines 166–208) groups by `variant__public_id`, not by attribute option (`Size`). | - Add `attribute_performance_report(tenant, period, attribute_code="size", ...)` in `apps/reports/selectors/products.py` and endpoint `GET /api/v1/reports/sales/by-size/` (plus generic `?attribute=` support) returning `size_label`, `units_sold`, `Return Qty`, `gross_sales`, `discount`, `net_sales`, `cogs`, `gross_profit`, `margin_percent`, `share_of_Sales_percent`, and `current_stock`. |
| **3. Sales by Color Report** | **MISSING** | - Same as above — no aggregation by `Color` attribute option exists. | - Add endpoint `GET /api/v1/reports/sales/by-color/` powered by `attribute_performance_report(tenant, period, attribute_code="color", ...)` with filters (`period`, `date_from`, `date_to`, `branch`, `warehouse`, `category`, `brand`, `product`) + CSV/PDF export. |
| **4. Top / Bottom Selling Variants & Products** | **PARTIAL** | - `top_products`, `worst_performing_products`, and `variant_report` exist (`apps/reports/selectors/products.py`, lines 96–117, 166–208).<br>- Note: `_line_aggregates` (line 31) and `variant_report` compute cost using `product__cost_price` instead of `Coalesce("variant__cost_price", "product__cost_price")`, and `variant_report` does not include `cost`, `gross_profit`, `margin_percent`, `returns`, or filter by `branch`, `warehouse`, `category`, `brand`. | - Enhance `variant_report` in `apps/reports/selectors/products.py` to support `branch`, `warehouse`, `category`, `brand`, `sort_by` (`revenue`, `units`, `profit`, `margin`), `direction` (`top` / `bottom`), and accurate variant-level cost (`Coalesce("variant__cost_price", "product__cost_price")`), gross profit, and margin.<br>- Add `CSVExportMixin` (and PDF export) to `VariantReportView`, `TopProductsView`, `WorstProductsView`, `SalesBySizeView`, `SalesByColorView`. |
| **5. Slow-Moving / Aging / Low-Stock / Out-of-Stock Variant Report** | **PARTIAL** | - `inventory_aging_report` (`apps/reports/selectors/inventory.py`, lines 158–194) buckets balances by `0-30`, `31-60`, `61-90`, `91-180`, `180+`, `unknown` based on last stock-increasing movement.<br>- Does not include `variant_id`, `attributes` (`Size`/`Color`), `last_sold_date`, `days_since_last_sale`, or `units_sold_in_period` for slow-moving analysis, nor category/brand filters. | - Enrich `inventory_aging_report` and add `slow_moving_variants_report` (`GET /api/v1/reports/inventory/slow-moving/`) showing `product_name`, `variant_id`, `sku`, `attributes` (`Size`, `Color`), `warehouse_name`, `on_hand_quantity`, `inventory_value`, `units_sold_period`, `last_sold_at`, `days_since_last_sale`, `age_days` with filters (`branch`, `warehouse`, `category`, `brand`, `days_threshold`) and CSV/PDF export. |
| **Frontend Retail Reports UI & Exports** | **PARTIAL** | - `SalesReportsPanel.tsx` and `InventoryReportsPanel.tsx` render basic tables without branch/warehouse/category/brand filters or CSV/PDF export buttons, and do not include Variant Sales, Sales by Size, Sales by Color, Variant Stock, or Slow-Moving tabs. | - Update `SalesReportsPanel.tsx` and `InventoryReportsPanel.tsx` to include:<br>  - **Sales tabs**: `By Variant`, `By Size`, `By Color` (in addition to existing `Top Products`, `Worst Products`, `By Category`, `By Brand`, etc.).<br>  - **Inventory tabs**: `Variant Stock`, `Slow-Moving`, `Low Stock`, `Out of Stock`, `Aging`, `Movements`, `Turnover`.<br>  - Filter bar (`Branch`, `Warehouse`, `Category`, `Brand`) and **Export CSV / Export PDF** action buttons. |

---

## Proposed File-Level Implementation Plan (Milestones A1–A5)

### Data Migration Strategy
- **Zero Destructive Schema Changes:** All required tables and columns (`AttributeDefinition`, `AttributeOption`, `ProductVariant`, `ProductVariantAttributeValue`, `InventoryItem`, `InventoryBalance`, `StockMovement`) already exist in PostgreSQL and are migrated.
- **No Parallel Tables:** We will strictly reuse the existing models and services.
- **Idempotent Retail Attribute Preset Helper:** A service function (`ensure_retail_attribute_presets(tenant)`) callable via API (`POST /api/v1/attributes/seed-retail-presets/`) will idempotently create/sync `Size` and `Color` `AttributeDefinition` (`data_type="choice"`, `is_variant_attribute=True`) and their standard clothing `AttributeOption` records for a tenant whenever requested.

### Milestone A1 — Variant Matrix + Bulk Variant Creation
1. **Backend (`apps/products/`)**:
   - `apps/products/services/attribute.py`: Synchronize `AttributeDefinition.choices` automatically when `AttributeOption` rows are added/updated, and add `seed_retail_variant_attributes(tenant)` for standard Clothing `Size` and `Color` options.
   - `apps/products/services/variant.py`:
     - Add `generate_variant_sku(product, options_by_attr, existing_skus)` and `generate_variant_barcode(tenant, product, variant_sku)`.
     - Add `preview_bulk_variants(*, product, attribute_option_ids_by_attr, default_selling_price=None, default_cost_price=None, auto_barcode=False)`.
     - Add `bulk_create_variants(*, product, items, warehouse=None, actor=None)` inside `@transaction.atomic`, creating `ProductVariant` + `ProductVariantAttributeValue` + `InventoryItem` + optional opening stock (`record_opening_stock`) and `reorder_level`.
     - Add `get_product_variant_matrix(*, product, warehouse=None, branch=None)` returning structured matrix axes, cells, and variant-level stock totals across warehouses.
   - `apps/products/serializers/variant.py`: Add `BulkVariantPreviewInputSerializer`, `BulkVariantCreateInputSerializer`, and enrich `ProductVariantSerializer` with computed `stock_summary` (`on_hand_quantity`, `available_quantity`, `is_low_stock`).
   - `apps/products/views/product.py` & `apps/products/views/attribute.py`:
     - Add `@action(detail=True, methods=["get"]) def matrix(...)`
     - Add `@action(detail=True, methods=["post"], url_path="variants/bulk-preview") def bulk_preview_variants(...)`
     - Add `@action(detail=True, methods=["post"], url_path="variants/bulk-create") def bulk_create_variants(...)`
     - Add `@action(detail=False, methods=["post"], url_path="seed-retail-presets") def seed_retail_presets(...)` on `AttributeDefinitionViewSet`.
2. **Frontend (`frontend/src/`)**:
   - `frontend/src/types/products.ts` & `frontend/src/api/services/products.ts`: Add TypeScript interfaces and API methods for `attributesApi`, `attributeOptionsApi`, `variantsApi`, `productsApi.getMatrix`, `productsApi.bulkPreviewVariants`, `productsApi.bulkCreateVariants`.
   - `frontend/src/constants/permissions.ts`: Add `attribute` (`products.attribute.*`) and `attributeOption` (`products.attribute_option.*`) permission constants.
   - `frontend/src/features/products/ProductVariantsTab.tsx`: Matrix view (`Size × Color` 2D grid + flat variant table toggle), inline/modal variant editor, status toggle, and stock summary badges.
   - `frontend/src/features/products/BulkVariantGeneratorModal.tsx`: Interactive step-by-step bulk variant generator with preset loader, option checkboxes, editable preview table, opening stock/warehouse inputs, and one-click creation.
   - `frontend/src/features/products/ProductDetailPage.tsx`: Add `Variants & Matrix` tab (`count` badge, quick actions for Bulk Generate & Print Barcodes).

### Milestone A2 — Variant-Level Stock Management & POS Variant Flow
1. **Backend (`apps/inventory/` & `apps/pos/`)**:
   - `apps/inventory/serializers/balance.py` & `movement.py`: Include `variant_id`, `product_base_name`, `variant_attributes` (`{"Size": "L", "Color": "Blue"}`), `branch_id`, `branch_name`, `category_name`, `brand_name`.
   - `apps/inventory/views/balance.py`: Add query filters `?category=`, `?brand=`, `?size=`, `?color=`, `?attribute_option=`, `?has_variant=` and prefetch `item__variant__attribute_values__attribute`, `item__variant__attribute_values__option`.
2. **Frontend (`frontend/src/features/inventory/` & `pos/`)**:
   - `frontend/src/components/patterns/ProductPicker.tsx`: Add optional variant selection support (`allowVariantSelection?: boolean`) so users picking a variant product can select a specific `ProductVariant` (with Size/Color badge & SKU).
   - `frontend/src/features/inventory/InventoryListPage.tsx`: Display variant attributes (`Size`, `Color` badges), filter by Warehouse / Size / Color / Low Stock, and add row actions for **Adjust Stock**, **Set Opening Stock**, and **Configure Reorder Level (`PATCH /inventory/{id}/settings/`)**.
   - `frontend/src/features/inventory/ReceiveStockPage.tsx` & `TransferFormPage.tsx`: Pass `variant_id` when a variant is selected.
   - `frontend/src/features/pos/POSTerminal.tsx`: Fix `addProduct` to pass `variant_id`, fix duplicate React keys for multi-variant products, display Size/Color badges on product cards, and support barcode scanner Enter-to-add.

### Milestone A3 — Barcode Label Printing
1. **Backend (`apps/products/`)**:
   - `apps/products/services/barcode_labels.py`:
     - `assign_missing_barcodes(*, tenant, product=None, variant_ids=None)`: Generates deterministic, tenant-unique Code128 barcode strings (e.g. `ERP-{TENANT_PREFIX}-{HASH/SEQ}`) for variants/products missing a barcode.
     - `generate_barcode_labels_pdf(*, tenant, items, template="thermal_50x25", include_price=True, include_store_name=True, include_sku=True, include_attributes=True)`: Uses `reportlab.pdfgen.canvas` and `reportlab.graphics.barcode.code128.Code128` to render print-ready PDFs for `thermal_50x25`, `thermal_38x25`, `a4_24`, and `a4_40`.
   - `apps/products/views/variant.py` & `product.py`:
     - `POST /api/v1/variants/barcode-labels/` (returns PDF or JSON preview data)
     - `POST /api/v1/variants/generate-barcodes/` (fills missing barcodes for given variant/product IDs).
2. **Frontend (`frontend/src/features/products/BarcodeLabelPrintModal.tsx`)**:
   - Modal with template size selector (`Thermal 50×25mm`, `Thermal 38×25mm`, `A4 Sheet 3×8 (24 labels)`, `A4 Sheet 4×10 (40 labels)`), field toggles, per-variant label count editor, visual Code128 SVG label preview, browser print button, and PDF download button.

### Milestone A4 — Retail-Specific Product Reports
1. **Backend (`apps/reports/`)**:
   - `apps/reports/selectors/products.py`:
     - Update `_line_aggregates` and `variant_report` to use `Coalesce("variant__cost_price", "product__cost_price")` and support `branch`, `warehouse`, `category`, `brand`, `sort_by`, and `limit`.
     - Add `attribute_sales_report(*, tenant, period, attribute_code, branch=None, warehouse=None, category=None, brand=None, product=None)` for **Sales by Size** (`attribute_code="size"`) and **Sales by Color** (`attribute_code="color"`).
   - `apps/reports/selectors/inventory.py`:
     - Add `variant_stock_report(*, tenant, warehouse=None, branch=None, category=None, brand=None, product=None, size=None, color=None, stock_status=None)`.
     - Add `slow_moving_report(*, tenant, period, warehouse=None, branch=None, category=None, brand=None, days_threshold=30)` and enrich `inventory_aging_report` with variant attributes and last-sold date.
   - `apps/reports/exports.py`: Add `PDFReportExportMixin` (using ReportLab) alongside `CSVExportMixin` so `?export=csv` and `?export=pdf` work uniformly on retail report endpoints.
   - `apps/reports/views/sales.py`, `apps/reports/views/inventory.py`, `apps/reports/urls.py`:
     - Register `/api/v1/reports/sales/by-size/`, `/api/v1/reports/sales/by-color/`, `/api/v1/reports/inventory/variants/`, `/api/v1/reports/inventory/slow-moving/`, and enable CSV/PDF export on all retail report views.
2. **Frontend (`frontend/src/features/reports/`)**:
   - Update `frontend/src/api/services/reports.ts`, `SalesReportsPanel.tsx`, and `InventoryReportsPanel.tsx` with new tabs (`By Variant`, `By Size`, `By Color`, `Variant Stock`, `Slow-Moving`), filter dropdowns (`Branch`, `Warehouse`, `Category`, `Brand`), and `Export CSV` / `Export PDF` buttons.

### Milestone A5 — Hardening, Automated Tests & `IMPLEMENTATION_REPORT.md`
- Add comprehensive backend pytest suites (`apps/products/tests/test_phase_a_matrix_bulk.py`, `apps/products/tests/test_phase_a_barcodes.py`, `apps/inventory/tests/test_phase_a_variant_stock.py`, `apps/reports/tests/test_phase_a_retail_reports.py`).
- Add frontend unit/component tests and verify zero TypeScript errors (`tsc --noEmit -p tsconfig.app.json`).
- Write `/Users/rajib/Desktop/ERPFORNEPAL/docs/phase-a/IMPLEMENTATION_REPORT.md` with API documentation, curl examples, test results, and manual QA walkthrough.
