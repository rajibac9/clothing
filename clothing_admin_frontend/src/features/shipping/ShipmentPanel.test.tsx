import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { couriersApi, shipmentsApi } from "@/api/services/shipping";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { Shipment, ShipmentOptions } from "@/types/shipping";
import { ShipmentPanel } from "./ShipmentPanel";

vi.mock("@/permissions/useCan", () => ({ useCan: () => ({ can: () => true, canAny: () => true, permissions: [] }) }));
vi.mock("@/api/services/shipping", () => ({
  shipmentsApi: { ofOrder: vi.fn(), options: vi.fn(), send: vi.fn(), check: vi.fn(), handOver: vi.fn(), settle: vi.fn(), cancelled: vi.fn() },
  couriersApi: { branches: vi.fn() },
}));

const OPTIONS: ShipmentOptions = {
  live: true,
  problem: null,
  cod_amount: "4620.00",
  charged_to_shopper: "100.00",
  name: "Sita Rai",
  phone: "9812345678",
  area: "Baluwatar, Kathmandu",
  landmark: "the bakery",
  pin: null,
  instruction: "",
  couriers: [
    { courier: "ncm", name: "Nepal Can Move", express: false, suggestions: [{ name: "TINKUNE", why: "same district", sure: false, usual_fee: null }] },
    { courier: "pickndrop", name: "Pick & Drop", express: true, suggestions: [{ name: "BALUWATAR", why: "covers Baluwatar", sure: true, usual_fee: 100 }] },
  ],
};
const parcel = (changes: Partial<Shipment>) =>
  ({ id: "p1", courier: "pickndrop", courier_name: "Pick & Drop", state: "booked", reference: "ABC-000001", branch: "BALUWATAR", recipient: { name: "Sita Rai", phone: "9812345678", area: "Baluwatar", landmark: "the bakery" }, cod_amount: "4620.00", charge: "100.00", courier_order_id: "PND-1", tracking_url: "https://pickndropnepal.com/track/PND-1", courier_status: "Open", problem: "", delivered_at: null, cancels: true, finds: true, ...changes }) as Shipment;

function start(parcels: Shipment[], options: Partial<ShipmentOptions> = {}) {
  vi.mocked(shipmentsApi.ofOrder).mockResolvedValue(parcels);
  vi.mocked(shipmentsApi.options).mockResolvedValue({ ...OPTIONS, ...options });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ShipmentPanel salesOrderId="so1" /></ToastProvider></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(couriersApi.branches).mockResolvedValue([{ name: "BALUWATAR", district: "Kathmandu", usual_fee: 100 }, { name: "KIRTIPUR", district: "Kathmandu", usual_fee: 100 }]);
});

it("starts with the courier and branch that surely fit, and books what the form says", async () => {
  vi.mocked(shipmentsApi.send).mockResolvedValue(parcel({}));
  start([]);
  const book = await screen.findByRole("button", { name: "Book with Pick & Drop" });
  await waitFor(() => expect(book).toBeEnabled());
  expect(screen.getByText(/The rider collects/)).toHaveTextContent("4,620");
  fireEvent.click(book);
  fireEvent.click(book);
  await waitFor(() => expect(shipmentsApi.send).toHaveBeenCalled());
  expect(shipmentsApi.send).toHaveBeenCalledTimes(1);
  expect(shipmentsApi.send).toHaveBeenCalledWith({ sales_order: "so1", courier: "pickndrop", branch: "BALUWATAR", name: "Sita Rai", phone: "9812345678", area: "Baluwatar, Kathmandu", landmark: "the bakery", weight_kg: "1", express: false, instruction: "" });
});

it("hands the shopper's pin on in the note for the rider", async () => {
  const link = "Map: https://www.google.com/maps?q=27.725,85.3407";
  start([], { pin: { latitude: "27.725", longitude: "85.3407" }, instruction: link });
  expect(await screen.findByLabelText("Note for the rider")).toHaveValue(link);
  expect(screen.getByText(/The shopper pinned their door/)).toBeInTheDocument();
});

it("books only to a branch the courier knows", async () => {
  start([]);
  const branch = await screen.findByLabelText(/Pick & Drop branch/);
  const book = screen.getByRole("button", { name: "Book with Pick & Drop" });
  await waitFor(() => expect(book).toBeEnabled());
  fireEvent.change(branch, { target: { value: "Kirti" } });
  expect(book).toBeDisabled();
  expect(await screen.findByText("Pick a branch from the list.")).toBeInTheDocument();
  fireEvent.change(branch, { target: { value: "kirtipur" } });
  expect(book).toBeEnabled();
});

it("chooses no branch when it is not sure", async () => {
  start([], { couriers: [OPTIONS.couriers[0]] });
  expect(await screen.findByLabelText(/Nepal Can Move branch/)).toHaveValue("");
  expect(screen.getByRole("button", { name: "Book with Nepal Can Move" })).toBeDisabled();
});

it("does not offer to send again while nobody knows whether it was booked", async () => {
  vi.mocked(shipmentsApi.settle).mockResolvedValue(parcel({ state: "failed" }));
  start([parcel({ state: "unsure", courier_order_id: "", problem: "The courier did not answer." })]);
  expect(await screen.findByText("ABC-000001")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Book with/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "It is not there" }));
  expect(shipmentsApi.settle).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Yes, I looked: not there" }));
  await waitFor(() => expect(shipmentsApi.settle).toHaveBeenCalledWith("p1", ""));
});

it("looks for a lost parcel by our reference", async () => {
  vi.mocked(shipmentsApi.check).mockResolvedValue(parcel({}));
  start([parcel({ state: "unsure", courier_order_id: "", problem: "The courier did not answer." })]);
  fireEvent.click(await screen.findByRole("button", { name: "Look for it there" }));
  await waitFor(() => expect(shipmentsApi.check).toHaveBeenCalledWith("p1"));
});

it("asks once more before it cancels with the courier", async () => {
  vi.mocked(shipmentsApi.cancelled).mockResolvedValue(parcel({ state: "cancelled" }));
  start([parcel({})]);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel the parcel" }));
  expect(shipmentsApi.cancelled).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Yes, cancel the parcel" }));
  await waitFor(() => expect(shipmentsApi.cancelled).toHaveBeenCalledWith("p1"));
});

it("with a courier that can't be told, only records that staff cancelled it", async () => {
  start([parcel({ courier: "ncm", courier_name: "Nepal Can Move", cancels: false, finds: false })]);
  fireEvent.click(await screen.findByRole("button", { name: "Cancelled with them" }));
  expect(screen.getByRole("button", { name: "Yes, Nepal Can Move cancelled it" })).toBeInTheDocument();
  expect(screen.getByText(/or a rider still comes/)).toBeInTheDocument();
});

it("says why a refused parcel was refused, and lets staff try again", async () => {
  start([parcel({ state: "failed", problem: "Vendor not linked" })]);
  expect(await screen.findByText("Vendor not linked")).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Book with Pick & Drop" })).toBeInTheDocument();
});
