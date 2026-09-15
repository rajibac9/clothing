import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommandPalette } from "./CommandPalette";

const mockUseTenant = vi.fn();
vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => mockUseTenant(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPalette() {
  return render(
    <MemoryRouter>
      <CommandPalette />
    </MemoryRouter>,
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
    expect(await screen.findByText("Go to Dashboard")).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    mockUseTenant.mockReturnValue({ permissions: [] });
    renderPalette();
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByPlaceholderText(/type a command/i)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByPlaceholderText(/type a command/i)).not.toBeInTheDocument();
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
