import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { ProtectedRoute } from "./ProtectedRoute";

const mockUseAuth = vi.fn();
vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/app/*" element={<ProtectedRoute>Dashboard Content</ProtectedRoute>} />
      </Routes>
    </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("<ProtectedRoute>", () => {
  it("renders the protected content once authenticated", () => {
    mockUseAuth.mockReturnValue({ status: "authenticated" });
    renderAt("/app/dashboard");
    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();
  });

  it("redirects an unauthenticated visitor to /login rather than showing any app content", () => {
    mockUseAuth.mockReturnValue({ status: "unauthenticated" });
    renderAt("/app/dashboard");
    expect(screen.queryByText("Dashboard Content")).not.toBeInTheDocument();
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("offers to try again, and never the login page, when the server can't be reached", async () => {
    const retry = vi.fn();
    mockUseAuth.mockReturnValue({ status: "unreachable", retry });
    renderAt("/app/dashboard");
    expect(screen.queryByText("Login Page")).not.toBeInTheDocument();
    screen.getByRole("button", { name: "Try again" }).click();
    expect(retry).toHaveBeenCalledOnce();
  });

  it("shows a loading state instead of redirecting while auth status is still resolving", () => {
    mockUseAuth.mockReturnValue({ status: "loading" });
    renderAt("/app/dashboard");
    expect(screen.queryByText("Dashboard Content")).not.toBeInTheDocument();
    expect(screen.queryByText("Login Page")).not.toBeInTheDocument();
  });
});
