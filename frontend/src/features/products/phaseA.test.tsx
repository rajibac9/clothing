import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@/constants/permissions";
import type { ProductVariantMatrix } from "@/types/products";

describe("Phase A — Clothing & Fancy Retail Edition frontend contracts", () => {
  it("exposes granular product variant permissions", () => {
    expect(PERMISSIONS.variant.view).toBe("products.variant.view");
    expect(PERMISSIONS.variant.create).toBe("products.variant.create");
  });

  it("correctly structures 2D Size x Color matrix payload cells and totals", () => {
    const sampleMatrix: ProductVariantMatrix = {
      product_id: "prod-1",
      product_name: "Classic Oxford Shirt",
      product_sku: "OXF-001",
      has_variants: true,
      axes: [
        {
          id: "attr-size",
          name: "Size",
          code: "size",
          options: [
            { id: "opt-m", value: "M", code: "m", sort_order: 3 },
            { id: "opt-l", value: "L", code: "l", sort_order: 4 },
          ],
        },
        {
          id: "attr-color",
          name: "Color",
          code: "color",
          options: [{ id: "opt-blk", value: "Black", code: "black", sort_order: 1 }],
        },
      ],
      row_axis: {
        id: "attr-size",
        name: "Size",
        code: "size",
        options: [
          { id: "opt-m", value: "M", code: "m", sort_order: 3 },
          { id: "opt-l", value: "L", code: "l", sort_order: 4 },
        ],
      },
      col_axis: {
        id: "attr-color",
        name: "Color",
        code: "color",
        options: [{ id: "opt-blk", value: "Black", code: "black", sort_order: 1 }],
      },
      cells: {
        "m:black": {
          id: "var-1",
          product_id: "prod-1",
          sku: "OXF-001-BLK-M",
          barcode: "2000001000019",
          display_name: "Classic Oxford Shirt — M / Black",
          status: "active",
          is_effectively_active: true,
          cost_price: "1100.0000",
          selling_price: "2150.0000",
          compare_at_price: null,
          effective_cost_price: "1100.0000",
          effective_selling_price: "2150.0000",
          effective_compare_at_price: null,
          attributes: [
            { attribute_code: "size", attribute_name: "Size", option_code: "m", option_value: "M" },
            { attribute_code: "color", attribute_name: "Color", option_code: "black", option_value: "Black" },
          ],
          on_hand_quantity: "12.0000",
          reserved_quantity: "1.0000",
          available_quantity: "11.0000",
          reorder_level: "3.0000",
          is_low_stock: false,
          is_out_of_stock: false,
        },
      },
      variants: [],
      totals: {
        total_variants: 1,
        active_variants: 1,
        total_on_hand: "12.0000",
        total_reserved: "1.0000",
        total_available: "11.0000",
        low_stock_variants: 0,
        out_of_stock_variants: 0,
      },
    };

    expect(sampleMatrix.has_variants).toBe(true);
    expect(sampleMatrix.cells["m:black"].sku).toBe("OXF-001-BLK-M");
    expect(sampleMatrix.cells["l:black"]).toBeUndefined();
  });
});
