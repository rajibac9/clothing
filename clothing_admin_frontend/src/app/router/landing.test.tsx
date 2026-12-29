import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { PlatformShell } from "@/components/layout/PlatformShell";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { LoginPage } from "@/pages/auth/LoginPage";

const me = { first_name: "Udaya", last_name: "", email: "u@example.com", is_platform_admin: false };
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ status: "authenticated", user: me, logout: vi.fn() }) }));

function at(address: string | { pathname: string; state: unknown }) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[address]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/app/*" element={<p>In a shop</p>} />
            <Route path="/platform" element={<PlatformShell />}>
              <Route index element={<p>Among the shops</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

it.each([
  [false, "In a shop"],
  [true, "Among the shops"],
])("one sign-in page: platform admin %s starts at %s", (admin, place) => {
  me.is_platform_admin = admin;
  at("/login");
  expect(screen.getByText(place)).toBeInTheDocument();
});

it("sends an owner who types the platform's address back to their shop", () => {
  me.is_platform_admin = false;
  at("/platform");
  expect(screen.getByText("In a shop")).toBeInTheDocument();
});

it("shows the platform's menu, and none of a shop's", () => {
  me.is_platform_admin = true;
  at("/platform");
  expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(expect.arrayContaining(["Overview", "Shops", "Courier money"]));
  expect(screen.queryByRole("link", { name: /Products|Point of sale/ })).toBeNull();
});
