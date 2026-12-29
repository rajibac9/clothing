import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { productsApi } from "@/api/services/products";
import { CommandPalette } from "./CommandPalette";

const Address = () => <output>{useLocation().pathname}</output>;

const mockUseTenant = vi.fn();
vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => mockUseTenant(),
}));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function renderPalette() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <CommandPalette />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("<CommandPalette>", () => {
  it("stays closed until Ctrl+K/Cmd+K is pressed", () => {
    mockUseTenant.mockReturnValue({ permissions: ["sales.order.create"] });
    renderPalette();
    expect(screen.queryByPlaceholderText(/type a command/i)).not.toBeInTheDocument();
  });

  it("opens on Ctrl+K and never lists an action the current user's own permissions don't grant", async () => {
    // Only sales.order.create -- every OTHER gated action (New Product,
    // New Purchase Order, ...) must be absent, the same fail-closed
    // property the rest of this app's permission gates enforce.
    mockUseTenant.mockReturnValue({ permissions: ["sales.order.create"] });
    renderPalette();

    await userEvent.keyboard("{Control>}k{/Control}");

    expect(await screen.findByText("New Sale")).toBeInTheDocument();
    expect(screen.queryByText("New Product")).not.toBeInTheDocument();
    expect(screen.queryByText("New Purchase Order")).not.toBeInTheDocument();
  });

  it("always shows an ungated action (no permission attached) regardless of what the user holds", async () => {
    mockUseTenant.mockReturnValue({ permissions: [] });
    renderPalette();
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    mockUseTenant.mockReturnValue({ permissions: [] });
    renderPalette();
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByPlaceholderText(/type a command/i)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByPlaceholderText(/type a command/i)).not.toBeInTheDocument();
  });

  it("opens a page with the keyboard, and offers it first next time", async () => {
    mockUseTenant.mockReturnValue({ permissions: ["inventory.stock.view", "inventory.transfer.view"], tenant: { id: "a" } });
    renderPalette();
    await userEvent.keyboard("/");
    await userEvent.type(await screen.findByRole("combobox"), "transf{Enter}");
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("/app/inventory/transfers");
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("group", { name: "Recent" })).toHaveTextContent("Transfers");
  });

  it("finds records, and asks only for what the person may see", async () => {
    const find = vi.spyOn(productsApi, "list").mockResolvedValue({ count: 1, next: null, previous: null, results: [{ id: "p1", name: "Rani pink kurta", sku: "RANI" }] } as never);
    mockUseTenant.mockReturnValue({ permissions: ["products.product.view"] });
    renderPalette();
    await userEvent.keyboard("{Control>}k{/Control}");
    await userEvent.type(await screen.findByRole("combobox"), "rani");
    expect(await screen.findByText("Rani pink kurta")).toBeInTheDocument();
    expect(find).toHaveBeenCalledExactlyOnceWith({ search: "rani", page_size: 5 });
  });

  it("filters the visible actions as the user types", async () => {
    mockUseTenant.mockReturnValue({ permissions: ["sales.order.create", "products.product.create"] });
    renderPalette();
    await userEvent.keyboard("{Control>}k{/Control}");

    await userEvent.type(await screen.findByPlaceholderText(/type a command/i), "product");

    expect(screen.getByText("New Product")).toBeInTheDocument();
    expect(screen.queryByText("New Sale")).not.toBeInTheDocument();
  });
});
