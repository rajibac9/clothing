import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { statementsApi } from "@/api/services/cash";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { CashParcel, Statement } from "@/types/cash";
import { StatementForm } from "./StatementForm";

vi.mock("@/api/services/cash", () => ({ statementsApi: { parcels: vi.fn(), enter: vi.fn() } }));

const parcel = (id: string, changes: Partial<CashParcel>) =>
  ({ id, shop_name: "Kalo Dhaago", order_number: `SO-${id}`, recipient_name: "Sita Rai", courier_order_id: `PND-${id}`, reference: `KALO-${id}`, state: "delivered", delivered_at: "2026-12-20T06:00:00Z", cash_due: "1000.00", fee_expected: "100.00", ...changes }) as CashParcel;
const onDone = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(statementsApi.parcels).mockResolvedValue({ parcels: [parcel("1", {}), parcel("2", { cash_due: "500.00" }), parcel("3", { state: "returned", cash_due: "0.00" })], more: false });
  vi.mocked(statementsApi.enter).mockResolvedValue({} as Statement);
  render(<QueryClientProvider client={new QueryClient()}><ToastProvider><StatementForm onDone={onDone} /></ToastProvider></QueryClientProvider>);
});

it("ticks what a pasted list names, asks about missing cash, and records once", async () => {
  await screen.findByText("PND-1");
  fireEvent.change(screen.getByLabelText("Paste their list"), { target: { value: "PND-1 1000\nPND-2 500" } });
  expect(screen.getByLabelText("PND-1")).toBeChecked();
  expect(screen.getByLabelText("PND-3")).not.toBeChecked();
  expect(screen.getByText(/They should have paid/)).toHaveTextContent("1,300");

  const record = screen.getByRole("button", { name: "Check and record" });
  expect(record).toBeDisabled(); // no statement number yet
  fireEvent.change(screen.getByLabelText(/Statement or transfer number/), { target: { value: "ST-9" } });
  expect(record).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Received for PND-2"), { target: { value: "400" } });
  expect(record).toBeDisabled();
  fireEvent.change(screen.getByLabelText("The rest of PND-2"), { target: { value: "owed" } });
  fireEvent.click(record);
  expect(statementsApi.enter).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Yes, record it" }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(vi.mocked(statementsApi.enter).mock.calls).toEqual([[expect.objectContaining({
    courier: "pickndrop", reference: "ST-9",
    lines: [{ shipment: "1", received: "1000.00", fee: "100.00", shortfall: "" }, { shipment: "2", received: "400.00", fee: "100.00", shortfall: "owed" }],
  })]]);
});
