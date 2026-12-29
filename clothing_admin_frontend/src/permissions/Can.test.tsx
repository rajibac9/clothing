import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Can } from "./Can";

const mockUseTenant = vi.fn();
vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => mockUseTenant(),
}));

describe("<Can>", () => {
  it("renders its children when the tenant has the required permission", () => {
    mockUseTenant.mockReturnValue({ permissions: ["products.product.create"] });
    render(<Can code="products.product.create">Add Product</Can>);
    expect(screen.getByText("Add Product")).toBeInTheDocument();
  });

  it("renders nothing (the safe default) when the permission is missing", () => {
    mockUseTenant.mockReturnValue({ permissions: [] });
    render(<Can code="products.product.create">Add Product</Can>);
    expect(screen.queryByText("Add Product")).not.toBeInTheDocument();
  });

  it("renders an explicit fallback when provided and the permission is missing", () => {
    mockUseTenant.mockReturnValue({ permissions: [] });
    render(
      <Can code="products.product.create" fallback={<span>Read-only</span>}>
        Add Product
      </Can>,
    );
    expect(screen.getByText("Read-only")).toBeInTheDocument();
  });

  it("passes when ANY code in an array matches", () => {
    mockUseTenant.mockReturnValue({ permissions: ["reports.dashboard.view"] });
    render(<Can code={["reports.advanced.view", "reports.dashboard.view"]}>Reports</Can>);
    expect(screen.getByText("Reports")).toBeInTheDocument();
  });

  it("never grants access merely because an unrecognized code was checked", () => {
    // A code that doesn't match anything the backend returned must fail
    // closed, not open -- this is the property the whole permission
    // system depends on for safety (frontend checks are UX only, but
    // "UX only" still means fail closed, never fail open).
    mockUseTenant.mockReturnValue({ permissions: ["something.else.entirely"] });
    render(<Can code="products.product.delete">Delete</Can>);
    expect(screen.queryByText("Delete")).not.toBeInTheDocument();
  });
});
