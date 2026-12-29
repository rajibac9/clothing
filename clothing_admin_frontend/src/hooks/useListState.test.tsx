import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { useListState } from "./useListState";
import { useUrlState } from "./useUrlState";

const at = (address: string) => ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>;

function setup(address = "/list") {
  return renderHook(
    () => {
      const list = useListState("name");
      const [status, setStatus] = useUrlState("status");
      const [tab, setTab] = useUrlState("tab", "all", "list");
      return { list, status, setStatus, tab, setTab, address: useLocation().search };
    },
    { wrapper: at(address) },
  );
}

describe("a list in the address", () => {
  it("opens where the address says", () => {
    const { result } = setup("/list?q=tee&page=3&sort=-name&status=active");
    expect(result.current.list.params).toEqual({ page: 3, page_size: 25, search: "tee", ordering: "-name" });
    expect(result.current.list.search).toBe("tee");
    expect(result.current.status).toBe("active");
  });

  it("writes a search once typing stops, and starts at page 1", async () => {
    const { result } = setup("/list?page=3");
    act(() => result.current.list.setSearch("sh"));
    act(() => result.current.list.setSearch("shirt"));
    expect(result.current.list.search).toBe("shirt");
    expect(result.current.list.params.search).toBeUndefined();
    await waitFor(() => expect(result.current.address).toBe("?q=shirt"));
    expect(result.current.list.params).toMatchObject({ page: 1, search: "shirt" });
  });

  it("keeps the search when a filter changes, and drops it when the tab does", () => {
    const { result } = setup("/list?q=tee&page=2");
    act(() => result.current.setStatus("active"));
    expect(result.current.address).toBe("?q=tee&status=active");
    act(() => result.current.setTab("paid"));
    expect(result.current.address).toBe("?status=active&tab=paid");
    act(() => result.current.setTab("all"));
    expect(result.current.address).toBe("?status=active");
    expect(result.current.list.search).toBe("");
  });

  it("takes several changes at once", () => {
    const { result } = setup("/list?status=active&tab=paid&page=4");
    act(() => {
      result.current.setStatus("");
      result.current.setTab("all");
    });
    expect(result.current.address).toBe("");
  });

  it("sorts one way, then the other, and survives a page that is not a number", () => {
    const { result } = setup("/list?page=x");
    expect(result.current.list.page).toBe(1);
    act(() => result.current.list.toggleOrdering("name"));
    expect(result.current.list.ordering).toBe("-name");
    act(() => result.current.list.toggleOrdering("name"));
    expect(result.current.address).toBe("");
  });
});
