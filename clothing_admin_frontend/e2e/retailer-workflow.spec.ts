import { expect, test } from "@playwright/test";

/**
 * The complete retailer workflow (Phase 26 spec section 80), adapted to
 * this project's own real constraint: tenant/business creation is a
 * platform-admin-only operation (Phase 02 spec section 26), so there is
 * no "Create Business" step for an E2E test to drive through the UI --
 * see apps/tenants/management/commands/seed_e2e_fixtures.py, which
 * seeds the one deterministic tenant + owner account this spec logs in
 * as. Run that command once (or after resetting the dev DB) before
 * running this suite -- see e2e/README.md.
 *
 * Runs against a REAL backend and a REAL Vite dev server, end to end,
 * with no network call mocked -- this is the one test in the whole
 * suite whose entire job is proving the two halves genuinely work
 * together.
 */

const E2E_EMAIL = "e2e-owner@erpfornepal.test";
const E2E_PASSWORD = "E2eTest!Passw0rd";

// A fresh, collision-free name every run (Postgres unique constraints
// on code/SKU would otherwise fail the second time this spec runs
// against the same seeded tenant).
const RUN_ID = Date.now().toString(36);
const PRODUCT_NAME = `E2E Test Product ${RUN_ID}`;
const PRODUCT_SKU = `E2E-${RUN_ID}`;
const CUSTOMER_NAME = `E2E Customer ${RUN_ID}`;
const BRANCH_NAME = `E2E Branch ${RUN_ID}`;
const WAREHOUSE_NAME = `E2E Warehouse ${RUN_ID}`;
const CATEGORY_NAME = `E2E Category ${RUN_ID}`;

test.describe.serial("Retailer end-to-end workflow", () => {
  test("login, build a catalog, sell a product, take payment, and see it reflected everywhere", async ({ page }) => {
    test.setTimeout(120_000); // a whole working day in one test
    page.on("response", (res) => {
      const u = res.url();
      if (u.includes("/auth/token/refresh") || u.includes("/auth/me") || u.includes("/customers/") || res.status() >= 400) {
        console.log("[net]", res.status(), u);
      }
    });
    // ---- Login -------------------------------------------------------
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_EMAIL);
    await page.getByLabel("Password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/app\/dashboard/);

    // ---- Create Branch -------------------------------------------------
    await page.goto("/app/settings/branches");
    await page.getByRole("button", { name: "New branch" }).click();
    await page.getByLabel("Name").fill(BRANCH_NAME);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByText(BRANCH_NAME).first()).toBeVisible();

    // ---- Create Warehouse ----------------------------------------------
    await page.goto("/app/inventory/warehouses");
    await page.getByRole("button", { name: "New warehouse" }).click();
    await page.getByLabel("Name").fill(WAREHOUSE_NAME);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByText(WAREHOUSE_NAME).first()).toBeVisible();

    // ---- Create Category -------------------------------------------------
    await page.goto("/app/products/categories");
    await page.getByRole("button", { name: "Add category" }).first().click();
    await page.getByRole("dialog").getByLabel("Name").fill(CATEGORY_NAME);
    await page.getByRole("dialog").getByRole("button", { name: "Add category" }).click();
    await expect(page.getByText(CATEGORY_NAME).first()).toBeVisible();

    // ---- Create Product --------------------------------------------------
    await page.goto("/app/products/new");
    await page.getByLabel("Product name").fill(PRODUCT_NAME);
    await page.getByLabel("SKU").fill(PRODUCT_SKU);
    await page.getByLabel(/^Selling price/).fill("25.00");
    await page.getByLabel("Status").selectOption({ label: "Active" });
    await page.getByRole("button", { name: "Create product" }).click();
    await expect(page).toHaveURL(/\/app\/products\/[0-9a-f-]{36}$/);
    await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();

    // ---- Add Stock ---------------------------------------------------
    await page.goto("/app/inventory/receive");
    await page.getByLabel("Warehouse").selectOption({ label: WAREHOUSE_NAME });
    await page.getByPlaceholder("Search by name or SKU...").fill(PRODUCT_SKU);
    await page.getByRole("button", { name: PRODUCT_NAME }).first().click();
    await page.getByLabel(`How many of ${PRODUCT_NAME}`).fill("50");
    await page.getByRole("main").getByRole("button", { name: /^Receive|^Put/ }).click();
    await expect(page).toHaveURL(/\/app\/inventory$/);

    const stockBeforeSale = await inventoryBalance(page, PRODUCT_SKU);
    expect(stockBeforeSale).toBe(50);

    // ---- Create Customer -----------------------------------------------
    await page.goto("/app/customers/new");
    await page.getByLabel("First name").fill(CUSTOMER_NAME);
    await page.getByLabel("Last name").fill("Customer");
    await page.getByRole("button", { name: "Create customer" }).click();
    await expect(page).toHaveURL(/\/app\/customers\/[0-9a-f-]{36}$/);

    // ---- Make a Sale -----------------------------------------------------
    await page.goto("/app/sales/new");
    await page.getByPlaceholder("Search by name, phone, or customer #...").fill(CUSTOMER_NAME);
    await page.getByText(CUSTOMER_NAME, { exact: false }).first().click();
    await page.getByLabel("Warehouse").selectOption({ label: WAREHOUSE_NAME });
    await page.getByPlaceholder("Search by name or SKU...").fill(PRODUCT_SKU);
    await page.getByRole("button", { name: PRODUCT_NAME }).first().click();
    await page.getByRole("button", { name: "Save as a draft" }).click();
    await expect(page).toHaveURL(/\/app\/sales\/[0-9a-f-]{36}$/);

    // Confirm the order -- this is the transition that locks pricing;
    // fulfilling it is what actually moves stock (Phase 12's own
    // separation between "confirmed" and "fulfilled").
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Confirm the order" }).click();
    await dialog.getByRole("button", { name: "Confirm the order" }).click();

    await page.getByRole("button", { name: "Take from stock" }).first().click();
    await dialog.getByRole("button", { name: "Take from stock" }).click();
    await expect(page.getByRole("cell", { name: /^FUL-/ })).toBeVisible();

    // ---- Receive Payment -------------------------------------------------
    await page.getByRole("button", { name: "Record payment" }).click();
    await expect(page).toHaveURL(/\/app\/payments\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: /^Payment for/ })).toBeVisible(); // the address changes before the page does
    await page.getByRole("button", { name: "Record payment" }).click();
    await dialog.getByLabel("Payment method").selectOption({ label: "Cash" });
    await dialog.getByRole("button", { name: "Confirm payment" }).click();
    await expect(page.getByText(/paid/i).first()).toBeVisible();

    // ---- Inventory decreased ----------------------------------------
    const stockAfterSale = await inventoryBalance(page, PRODUCT_SKU);
    expect(stockAfterSale).toBe(49);

    // ---- Dashboard updates -------------------------------------------
    await page.goto("/app/dashboard");
    await expect(page.getByText(/^Sold today/).first()).toBeVisible();

    // ---- Report updates --------------------------------------------------
    await page.goto("/app/reports");
    await expect(page.getByText(/net sales|gross sales/i).first()).toBeVisible();
  });
});

/** Reads the on-hand quantity for a product straight from the real
 * Inventory list page -- the same page a store manager would check,
 * never a direct API/DB read that would bypass what the UI itself
 * shows. */
async function inventoryBalance(page: import("@playwright/test").Page, sku: string): Promise<number> {
  await page.goto("/app/inventory");
  // Not /search/i -- that also matches the topbar's own global search
  // input ("Search products, customers, invoices...") and would be a
  // strict-mode violation (two matches).
  await page.getByPlaceholder("Search product, SKU, barcode...").fill(sku);
  // Product.sku is normalized to uppercase on save (apps/products/models/
  // product.py), so the row's accessible name won't match the
  // lower/mixed-case RUN_ID this spec generates unless matched case-insensitively.
  const row = page.getByRole("row", { name: new RegExp(sku, "i") });
  await expect(row).toBeVisible();
  const cells = await row.getByRole("cell").allTextContents();
  // On Hand is rendered by InventoryListPage's own column order --
  // parsed defensively rather than hard-coding a cell index.
  const quantityCell = cells.find((c) => /^\d+(\.\d+)?$/.test(c.trim()));
  return quantityCell ? Number(quantityCell) : NaN;
}
