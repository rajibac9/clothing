import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { tenantsApi } from "@/api/services/tenants";
import { getCurrentTenantId } from "@/api/tenantStore";
import { TenantProvider, useTenant } from "./TenantProvider";

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ status: "authenticated" }) }));
vi.mock("@/api/services/org", () => ({ branchesApi: { list: async () => ({ results: [] }) } }));
vi.mock("@/api/services/tenants", () => ({ tenantsApi: { listMine: vi.fn(), get: vi.fn(), current: vi.fn() } }));

const shop = (id: string) => ({ id, name: `Shop ${id}` });
let tenant: ReturnType<typeof useTenant>;
function Probe() {
  tenant = useTenant();
  return <p>{tenant.status === "ready" ? tenant.tenant?.name : tenant.status}</p>;
}
function start() {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><TenantProvider><Probe /></TenantProvider></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(tenantsApi.listMine).mockResolvedValue([shop("a"), shop("b")] as never);
  vi.mocked(tenantsApi.get).mockImplementation(async (id) => shop(id) as never);
  vi.mocked(tenantsApi.current).mockImplementation(async () => ({ tenant: shop(getCurrentTenantId()!), role: "superadmin", roles: [], permissions: [] }) as never);
});

it("leaves nothing of the last shop behind when another is opened", async () => {
  const client = start();
  await screen.findByText("Shop a");
  client.setQueryData(["settings", "website"], { story: "of shop a" });
  act(() => tenant.switchTenant("b"));
  expect(screen.getByText("loading")).toBeInTheDocument();
  await screen.findByText("Shop b");
  expect(client.getQueryData(["settings", "website"])).toBeUndefined();
});

it("says the shops could not be loaded, not that there are none, and tries again", async () => {
  vi.mocked(tenantsApi.listMine).mockRejectedValueOnce(new Error("offline"));
  start();
  await screen.findByText("error");
  act(() => tenant.retry());
  await screen.findByText("Shop a");
});

it("comes back to the last shop even when it is not on the first page of the list", async () => {
  localStorage.setItem("erp.lastTenantId", "z");
  start();
  await waitFor(() => expect(screen.getByText("Shop z")).toBeInTheDocument());
});
