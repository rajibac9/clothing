import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { RequirePermission } from "./RequirePermission";

const mockUseTenant = vi.fn();
vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => mockUseTenant(),
}));

// AccessDenied (the fail-closed branch) renders a react-router <Link>,
// which needs a Router context regardless of which branch a given test
// exercises.
function renderWithRouter(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("<RequirePermission>", () => {
  it("shows the route's own content when the permission is held", () => {
    mockUseTenant.mockReturnValue({ status: "ready", permissions: ["employees.employee.view"] });
    renderWithRouter(<RequirePermission code="employees.employee.view">Employee List</RequirePermission>);
    expect(screen.getByText("Employee List")).toBeInTheDocument();
  });

  it("shows a real 403 page, never a blank screen, when the permission is missing", () => {
    mockUseTenant.mockReturnValue({ status: "ready", permissions: [] });
    renderWithRouter(<RequirePermission code="employees.employee.view">Employee List</RequirePermission>);
    expect(screen.queryByText("Employee List")).not.toBeInTheDocument();
    // AccessDenied's own heading -- asserting the fail-closed path
    // actually renders something, not just that it hides the content.
    expect(screen.getByText(/access denied|don't have permission|403/i)).toBeInTheDocument();
  });

  it("passes when the tenant holds ANY code in an array of alternatives", () => {
    mockUseTenant.mockReturnValue({ status: "ready", permissions: ["accounting.journal.view"] });
    renderWithRouter(
      <RequirePermission code={["accounting.account.view", "accounting.journal.view"]}>Accounting</RequirePermission>,
    );
    expect(screen.getByText("Accounting")).toBeInTheDocument();
  });

  it("shows a loading state instead of a premature 403 while tenant context is still resolving", () => {
    mockUseTenant.mockReturnValue({ status: "loading", permissions: [] });
    renderWithRouter(<RequirePermission code="employees.employee.view">Employee List</RequirePermission>);
    expect(screen.queryByText("Employee List")).not.toBeInTheDocument();
    expect(screen.queryByText(/access denied/i)).not.toBeInTheDocument();
  });

  it("never grants access merely because an unrecognized code was checked", () => {
    mockUseTenant.mockReturnValue({ status: "ready", permissions: ["something.unrelated.view"] });
    renderWithRouter(<RequirePermission code="accounting.journal.post">Post Journal</RequirePermission>);
    expect(screen.queryByText("Post Journal")).not.toBeInTheDocument();
  });
});
