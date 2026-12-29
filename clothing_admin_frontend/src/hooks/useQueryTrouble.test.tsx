import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/api/client";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { LoadTrouble } from "@/components/layout/LoadTrouble";
import { NoneYet } from "@/components/ui/NoneYet";

function Branches({ ask, enabled = true }: { ask: () => Promise<string[]>; enabled?: boolean }) {
  const { data } = useQuery({ queryKey: ["branches"], queryFn: ask, enabled });
  return data?.length ? <p>{data.join()}</p> : <NoneYet>No branches yet.</NoneYet>;
}

function show(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LoadTrouble />
      {page}
    </QueryClientProvider>,
  );
}

describe("a page never says 'nothing' for 'not known'", () => {
  it("says it once the server has", async () => {
    show(<Branches ask={async () => []} />);
    expect(screen.queryByText("No branches yet.")).toBeNull();
    expect(await screen.findByText("No branches yet.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says a failure is a failure, and asks again", async () => {
    const ask = vi.fn<() => Promise<string[]>>().mockRejectedValueOnce(new ApiError("", 0)).mockResolvedValue(["Jhamsikhel"]);
    show(<Branches ask={ask} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the internet");
    expect(screen.queryByText("No branches yet.")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Jhamsikhel")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is not held up by a question nobody asked", () => {
    show(<Branches ask={async () => []} enabled={false} />);
    expect(screen.getByText("No branches yet.")).toBeInTheDocument();
  });

  it("does not wait for ever for a deleted record", async () => {
    const Order = () => {
      const { data } = useQuery({ queryKey: ["order"], queryFn: () => Promise.reject(new ApiError("", 404)) });
      return data ? null : <FullPageSpinner />;
    };
    show(<Order />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("We can't find this")).toBeInTheDocument());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
