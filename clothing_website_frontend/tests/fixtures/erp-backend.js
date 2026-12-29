/**
 * A fake ERP backend for driver tests.
 *
 * DERIVED, NOT RECORDED: shapes follow the DRF serializers in
 * ../clothing/backend as audited on 2026-12-20 (ProductSerializer,
 * ProductVariantSerializer, get_product_variant_matrix, BranchSerializer,
 * WarehouseSerializer, CategorySerializer, TenantContextSerializer, settings
 * read serializers). Replace with recorded responses once the read-only
 * service account exists (BUILD_PLAN M1 🔒).
 *
 * It deliberately includes everything the driver must NOT leak: cost_price,
 * on/reserved quantities, reorder levels, warehouse names, a transit
 * warehouse, archived/inactive variants and unpublished products.
 */

export const BASE = "http://erp.test/api/v1/";
export const MEDIA = "http://erp.test";
export const TENANT = "11111111-1111-1111-1111-111111111111";
const WH_SHOP = "aaaaaaaa-0000-0000-0000-000000000001";
const WH_TRANSIT = "aaaaaaaa-0000-0000-0000-000000000002";
const CAT = "cccccccc-0000-0000-0000-000000000001";
const P_TEE = "eeeeeeee-0000-0000-0000-000000000001";
const P_DRAFTISH = "eeeeeeee-0000-0000-0000-000000000002";
const P_NOTAX = "eeeeeeee-0000-0000-0000-000000000003";

/** @param {number} expSeconds */
export function fakeJwt(expSeconds) {
  const b64 = (/** @type {object} */ o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ user_id: 7, exp: expSeconds })}.sig`;
}

const envelope = (/** @type {unknown} */ data) => ({ success: true, message: "", data });
const page = (/** @type {unknown[]} */ results, next = null) => ({ count: results.length, next, previous: null, results });

const attr = (/** @type {string} */ code, /** @type {string} */ opt, /** @type {string} */ value) => ({
  attribute_code: code,
  attribute_name: code === "size" ? "Size" : "Color",
  option_code: opt,
  option_value: value,
});

/** @param {string} id @param {string} sku @param {string} size @param {string} onHand @param {string} reserved @param {object} [extra] */
function matrixVariant(id, sku, size, onHand, reserved, extra = {}) {
  const available = (Number(onHand) - Number(reserved)).toFixed(4);
  return {
    id, product_id: P_TEE, sku, barcode: "", display_name: `Boxy tee - Kalo / ${size}`, status: "active",
    is_effectively_active: true, selling_price: null, compare_at_price: null,
    effective_selling_price: "2450.0000", effective_compare_at_price: null,
    attributes: [attr("color", "blk", "Kalo"), attr("size", size.toLowerCase(), size)],
    on_hand_quantity: onHand, reserved_quantity: reserved, available_quantity: available, reorder_level: "2.0000",
    is_low_stock: false, is_out_of_stock: Number(onHand) <= 0,
    warehouses: [{ balance_id: "b", warehouse_id: WH_SHOP, warehouse_name: "Balaju godown", branch_id: null, branch_name: null,
      on_hand_quantity: onHand, reserved_quantity: reserved, available_quantity: available, reorder_level: "2.0000", is_low_stock: false }],
    cost_price: "900.0000", effective_cost_price: "900.0000",
    ...extra,
  };
}

const TEE_VARIANTS = [
  matrixVariant("v-s", "KD-TEE-BLK-S", "S", "6.0000", "0.0000"),
  matrixVariant("v-m", "KD-TEE-BLK-M", "M", "1.0000", "1.0000"),
  matrixVariant("v-l", "KD-TEE-BLK-L", "L", "30.0000", "5.0000"),
  matrixVariant("v-xl", "KD-TEE-BLK-XL", "XL", "2.0000", "0.0000"),
  matrixVariant("v-xxl", "KD-TEE-BLK-XXL", "XXL", "9.0000", "0.0000", { status: "inactive", is_effectively_active: false }),
];

const sizeAxis = {
  id: "ax-size", code: "size", name: "Size",
  options: [
    { id: "o1", code: "s", value: "S", sort_order: 1 },
    { id: "o2", code: "m", value: "M", sort_order: 2 },
    { id: "o3", code: "l", value: "L", sort_order: 3 },
    { id: "o4", code: "xl", value: "XL", sort_order: 4 },
    { id: "o5", code: "xxl", value: "XXL", sort_order: 5 },
  ],
};

const product = (/** @type {object} */ over) => ({
  id: P_TEE, name: "Boxy tee", slug: "boxy-tee", sku: "KD-TEE", barcode: "", short_description: "", description: "",
  category_id: CAT, brand_id: null, unit_id: null, product_type: "physical",
  cost_price: "900.0000", selling_price: "2450.0000", compare_at_price: null, tax_inclusive: true, status: "active",
  has_variants: true,
  metadata: {
    storefront: {
      published: true, approved: true, name_ne: "बक्सी टी",
      plinth_note: "240 gsm, dropped shoulder. Washes soft after three.",
      care_note: "Cold wash inside out. Dry in shade.",
      fabric: { composition: "100% cotton", gsm: 240, origin: "Knitted in Birgunj" },
      fit: { profile: "boxy", model_note: "Model is 178 cm and wears M.", size_tip_out: null,
        chart: { unit: "cm", rows: [{ size: "S", chest: 104 }] } },
      media: { light_side: "left", hook_tip_y: 0.04 },
      seo: { description: "Heavy black cotton tee, boxy cut.", keywords_ne: ["टी-सर्ट"] },
    },
  },
  primary_image: null,
  images: [
    { id: 2, image_url: "/media/t/1/tee-cut.webp", alt_text: "cutout: Boxy tee on a hanger", sort_order: 2, is_primary: false },
    { id: 1, image_url: "/media/t/1/tee.jpg", alt_text: "Boxy tee, front", sort_order: 1, is_primary: true },
    { id: 3, image_url: "/media/t/1/hem.jpg", alt_text: "detail: Hem, twin needle", sort_order: 3, is_primary: false },
    { id: 4, image_url: "https://evil.example/x.jpg", alt_text: "off-origin", sort_order: 4, is_primary: false },
    { id: 5, image_url: null, alt_text: "private", sort_order: 5, is_primary: false },
  ],
  attributes: [],
  created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
  ...over,
});

/** @param {{ tenantSettings?: object, ecommerce?: object, tax?: object }} [opts] */
export function createFakeErp(opts = {}) {
  const calls = /** @type {string[]} */ ([]);
  let logins = 0;
  let tokenExp = Math.floor(Date.now() / 1000) + 900;
  let rejectNextWith401 = false;

  const routes = /** @type {Record<string, (url: URL) => unknown>} */ ({
    "tenants/current/": () => envelope({
      tenant: {
        id: TENANT, name: "Closet Nepal", slug: "closet-nepal", legal_name: "Closet Nepal Pvt. Ltd.", email: "hi@kd.test", phone: "",
        logo: "", country: "NP", timezone: "Asia/Kathmandu", currency: "NPR", language: "en", status: "active",
        settings: opts.tenantSettings ?? {
          fashion_space: {
            archetype: "streetwear",
            tokens: { ground: "#e4e2dd", ink: "#111111", stone: "#6b6762", earth: "#8a3b1e" },
            story: "b-shutter",
            scene: { dressing: "concrete" },
            since: { ad: 2019, bs: 2076 },
            contact: { whatsapp: "+977 980-0000001" },
            delivery: { zones: [{ code: "valley", label: "Kathmandu Valley", short: "Valley", fee: "100.00", eta: "1–2 days", cod: true }] },
            policy: { return_days: 7, complaints_phone: "+977 980-0000001" },
            locations: { JHM: { frontage: "shutter", landmark: "Opposite the bakery" } },
            hours: { JHM: { sun: [["10:00", "19:30"]], mon: [["10:00", "19:30"]], tue: [["10:00", "19:30"]], wed: [["10:00", "19:30"]],
              thu: [["10:00", "19:30"]], fri: [["10:00", "19:30"]], sat: [] } },
            commerce: { warehouse_id: null },
          },
        },
        created_at: "", updated_at: "",
      },
      role: "member", membership_status: "active", roles: ["STOREFRONT_READ"], permissions: ["products.product.view"],
    }),
    "business/": () => envelope({ tenant: {}, business_type: "fashion", registration_number: "R-1", tax_number: "601234567" }),
    "settings/business/": () => envelope({ name: "Closet Nepal", display_name: "Closet Nepal", support_email: "hello@kd.test" }),
    "settings/ecommerce/": () => envelope({ enabled: true, auto_publish_products: false, require_publish_approval: true, ...opts.ecommerce }),
    "settings/tax/": () => envelope({ tax_enabled: true, prices_include_tax: true, tax_display_mode: "included", ...opts.tax }),
    "branches/": () => page([
      { id: "br-1", name: "Jhamsikhel shop", code: "JHM", address_line_1: "Jhamsikhel Road", address_line_2: "", city: "Lalitpur",
        latitude: "27.678900", longitude: "85.307100", is_active: true, is_default: true },
      { id: "br-2", name: "Office", code: "OFF", address_line_1: "Baneshwor", address_line_2: "", city: "Kathmandu",
        latitude: null, longitude: null, is_active: true, is_default: false },
    ]),
    "warehouses/": () => page([
      { id: WH_TRANSIT, name: "In transit", warehouse_type: "transit", is_active: true, is_default: false },
      { id: WH_SHOP, name: "Balaju godown", warehouse_type: "central", is_active: true, is_default: true },
    ]),
    "categories/": () => page([{ id: CAT, name: "Winter drop", slug: "winter-drop", description: "Heavy cotton.", parent_id: null, image: "", sort_order: 1, is_active: true }]),
    "products/": (url) =>
      url.searchParams.get("page") === "2"
        ? page([
            product({ id: P_NOTAX, slug: "no-vat-jacket", name: "Jacket", tax_inclusive: false }),
          ])
        : page(
            [product({}), product({ id: P_DRAFTISH, slug: "unpublished-hoodie", name: "Hoodie", metadata: { storefront: { published: false } } })],
            /** @type {any} */ (`${BASE}products/?page=2&page_size=100&status=active`),
          ),
    [`products/${P_TEE}/matrix/`]: () => envelope({
      product_id: P_TEE, product_name: "Boxy tee", product_sku: "KD-TEE", has_variants: true,
      axes: [sizeAxis, { id: "ax-c", code: "color", name: "Color", options: [{ id: "c1", code: "blk", value: "Kalo", sort_order: 1 }] }],
      row_axis: sizeAxis, col_axis: null, cells: {}, variants: TEE_VARIANTS,
      totals: { total_variants: 5, active_variants: 4, total_on_hand: "48.0000", total_reserved: "6.0000", total_available: "42.0000", low_stock_variants: 0, out_of_stock_variants: 0 },
    }),
    [`products/${P_TEE}/variants/`]: () => page(TEE_VARIANTS.map((v) => ({
      id: v.id, product_id: P_TEE, sku: v.sku, metadata: { storefront: { color_hex: "#1B1B1D" } }, status: v.status, cost_price: "900.0000",
    }))),
  });

  /** @type {typeof fetch} */
  const fetchImpl = async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname.replace("/api/v1/", "");
    calls.push(`${init?.method ?? "GET"} ${path}${url.search}`);
    if (path === "auth/login/") {
      logins++;
      return Response.json(envelope({ access: fakeJwt(tokenExp), user: { id: "u" } }));
    }
    const headers = new Headers(init?.headers);
    if (!headers.get("authorization")?.startsWith("Bearer ")) return Response.json({ success: false }, { status: 401 });
    if (rejectNextWith401) {
      rejectNextWith401 = false;
      return Response.json({ success: false, message: "Token expired" }, { status: 401 });
    }
    if (headers.get("x-tenant-id") !== TENANT) return Response.json({ success: false, message: "Tenant not found." }, { status: 404 });
    const route = routes[path];
    return route ? Response.json(route(url)) : Response.json({ success: false, message: "Not found." }, { status: 404 });
  };

  return {
    fetch: fetchImpl,
    calls,
    get logins() {
      return logins;
    },
    /** @param {number} exp */
    setTokenExp(exp) {
      tokenExp = exp;
    },
    expireNextRequest() {
      rejectNextWith401 = true;
    },
    ids: { WH_SHOP, WH_TRANSIT, P_TEE },
  };
}

export const ERP_ENV = {
  BACKEND_MODE: "erp",
  DJANGO_API_BASE_URL: BASE,
  MEDIA_ORIGIN: MEDIA,
  ERP_SERVICE_EMAIL: "storefront-bot@kd.test",
  ERP_SERVICE_PASSWORD: "x",
  ERP_TENANT_ID: TENANT,
  STORE_HOSTS: "closetnepal.com.np",
};
