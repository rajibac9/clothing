import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { tenantsApi } from "@/api/services/tenants";
import { getCurrentTenantId } from "@/api/tenantStore";
import { TenantProvider, useTenant } from "./TenantProvider";

const me = { is_platform_admin: false };
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ status: "authenticated", user: me }) }));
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
  const { unmount } = render(<QueryClientProvider client={client}><TenantProvider><Probe /></TenantProvider></QueryClientProvider>);
  return Object.assign(client, { leave: unmount });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  me.is_platform_admin = false;
  vi.mocked(tenantsApi.listMine).mockResolvedValue([shop("a"), shop("b")] as never);
  vi.mocked(tenantsApi.get).mockImplementation(async (id) => shop(id) as never);
  vi.mocked(tenantsApi.current).mockImplementation(async () => ({ tenant: shop(getCurrentTenantId()!), role: "owner", roles: [], permissions: [] }) as never);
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

it("comes back to the shop an owner worked in last", async () => {
  localStorage.setItem("erp.lastTenantId", "b");
  start();
  await screen.findByText("Shop b");
});

it("opens a shop that is not paused, and says so when every one is", async () => {
  const paused = (id: string) => ({ ...shop(id), status: "suspended" });
  localStorage.setItem("erp.lastTenantId", "a");
  vi.mocked(tenantsApi.listMine).mockResolvedValueOnce([paused("a"), shop("b")] as never);
  const first = start();
  await screen.findByText("Shop b");
  first.leave();
  vi.mocked(tenantsApi.listMine).mockResolvedValueOnce([paused("a")] as never);
  start();
  await screen.findByText("paused");
});

it("puts a platform admin in no shop by itself, not even the one an owner used on this computer", async () => {
  me.is_platform_admin = true;
  localStorage.setItem("erp.lastTenantId", "a");
  start();
  await screen.findByText("unchosen");
  expect(tenantsApi.current).not.toHaveBeenCalled();
});

it("keeps a platform admin in the shop they opened, until they leave", async () => {
  me.is_platform_admin = true;
  localStorage.setItem("erp.openShop", "z");
  const { leave } = start();
  await screen.findByText("Shop z");
  expect(getCurrentTenantId()).toBe("z");
  leave();
  expect(getCurrentTenantId()).toBeNull();
});

it("never empties a page that is already open, when the shop was opened twice at once", async () => {
  let slow!: (shops: never) => void;
  let answer!: (words: string) => void;
  vi.mocked(tenantsApi.listMine)
    .mockResolvedValueOnce([shop("a")] as never)
    .mockReturnValueOnce(new Promise((done) => (slow = done)) as never);
  function Page() {
    const { data } = useQuery({ queryKey: ["cash"], queryFn: () => new Promise<string>((done) => (answer = done)) });
    return <p>{data ?? "waiting"}</p>;
  }
  const page = <Page />; // like a route: not drawn again because the shop's details came in again
  function Inside() {
    return useTenant().status === "ready" ? page : <p>loading</p>;
  }
  // StrictMode starts every effect twice, as `npm run dev` does.
  render(<StrictMode><QueryClientProvider client={new QueryClient()}><TenantProvider><Inside /></TenantProvider></QueryClientProvider></StrictMode>);
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  await act(async () => slow([shop("a")] as never));
  await screen.findByText("waiting");
  await act(async () => answer("Rs 100"));
  await screen.findByText("Rs 100");
});
