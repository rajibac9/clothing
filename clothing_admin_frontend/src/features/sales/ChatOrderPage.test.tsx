import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { chatOrdersApi } from "@/api/services/chatOrders";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { ChatOrderForm, PhoneLookup } from "@/types/chatOrders";
import { ChatOrderPage } from "./ChatOrderPage";
import { EMPTY, findPlaces, missing, places, toOrder, totals, type Draft } from "./chatOrder";

vi.mock("@/permissions/useCan", () => ({ useCan: () => ({ can: () => true, canAny: () => true, permissions: [] }) }));
vi.mock("@/api/services/chatOrders", () => ({ chatOrdersApi: { form: vi.fn(), lookup: vi.fn(), create: vi.fn() } }));
vi.mock("@/features/shipping/ShipmentPanel", () => ({ ShipmentPanel: () => <p>Book the rider</p> }));
vi.mock("@/components/patterns/ProductPicker", () => ({
  ProductPicker: ({ onChange }: { onChange: (p: object) => void }) => (
    <button type="button" onClick={() => onChange({ id: "p1", variant_id: "v1", name: "Linen Shirt, M", sku: "LS-M", selling_price: "2500.0000" })}>
      Pick the shirt
    </button>
  ),
}));

const FORM: ChatOrderForm = {
  warehouse: "Main Store",
  areas: [
    { name: "Kathmandu", eta: "1 day", branches: [{ name: "BALUWATAR", label: "Baluwatar", town: "Kathmandu", fee: "100.0000", areas: [["Baluwatar"], ["Naya Baluwa"]] }] },
    { name: "Kaski", eta: "3 days", branches: [{ name: "POKHARA", label: "Pokhara", town: "Pokhara", fee: null, areas: [["Lakeside", 28.2, 83.9]] }] },
  ],
  sources: [{ value: "whatsapp", label: "WhatsApp" }, { value: "phone", label: "Phone" }],
  payment_methods: [{ id: "m1", name: "Bank" }],
};
const KNOWN: PhoneLookup = {
  customer: { name: "Sita Rai", email: "", blocked: false },
  address: { district: "Kathmandu", branch: "BALUWATAR", area: "Baluwatar", municipality: "Kathmandu", tole: "Saraswati Marg", landmark: "the bakery" },
  counts: { orders: 4, returned: 1, cancelled: 0 },
  recent: [{ id: "old", number: "SO-7", at: new Date().toISOString(), status: "CONFIRMED", source: "Website", total: "2600.00" }],
};
const ALL = places(FORM);
const shirt = { product: { id: "p1", variant_id: "v1", name: "Linen Shirt", selling_price: "2500.0000" }, quantity: 2, price: "2500.00" };
const ready: Draft = { ...EMPTY, source: "phone", phone: "+977 981-2345678", name: "Sita Rai", place: ALL[0], tole: "Saraswati Marg", items: [shirt] };

describe("a chat order on paper", () => {
  it("finds an area by the start of any word, the nearest name first", () => {
    expect(findPlaces(ALL, "balu").map((p) => p.area)).toEqual(["Baluwatar", "Naya Baluwa"]);
    expect(findPlaces(ALL, "lakeside pok").map((p) => p.label)).toEqual(["Lakeside, Pokhara, Kaski"]);
    expect([findPlaces(ALL, "uwatar"), findPlaces(ALL, " ")]).toEqual([[], []]);
  });

  it("adds up in paisa and says what is missing", () => {
    expect(missing(ready)).toBeNull();
    expect(totals({ ...ready, discount: "0.10", paid: "1000" })).toEqual({ goods: 500000, total: 509990, left: 409990 });
    expect(missing({ ...ready, phone: "9812" })).toBe("Enter their mobile number.");
    expect(missing({ ...ready, place: ALL[2] })).toBe("Enter the delivery fee.");
    expect(missing({ ...ready, discount: "5050" })).toBe("The discount is more than the goods cost.");
    expect(missing({ ...ready, paid: "6000", paidWith: "m1" })).toBe("They can't have paid more than the total.");
    expect(missing({ ...ready, paid: "100" })).toBe("Say how they paid.");
    expect(missing({ ...ready, collects: true, place: null, tole: "" })).toBeNull();
  });

  it("sends a price only when somebody changed it, and no address when they collect", () => {
    expect(toOrder(ready, "k")).toMatchObject({ phone: "9812345678", delivery_fee: null, lines: [{ variant_id: "v1", quantity: 2 }], address: { branch: "BALUWATAR", area: "Baluwatar" } });
    expect(toOrder(ready, "k").lines[0]).not.toHaveProperty("unit_price");
    expect(toOrder({ ...ready, items: [{ ...shirt, price: "2400" }] }, "k").lines[0].unit_price).toBe("2400.00");
    expect(toOrder({ ...ready, collects: true }, "k")).toMatchObject({ address: null, delivery_fee: null });
  });
});

describe("the chat order screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(chatOrdersApi.form).mockResolvedValue(FORM);
    vi.mocked(chatOrdersApi.lookup).mockResolvedValue(KNOWN);
    render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><ToastProvider><ChatOrderPage /></ToastProvider></QueryClientProvider></MemoryRouter>);
  });

  it("fills in a known customer, warns of this week's order, and makes one order", async () => {
    vi.mocked(chatOrdersApi.create).mockResolvedValue({ id: "so9", order_number: "SO-9", total_amount: "5100.00" });
    fireEvent.click(await screen.findByLabelText("WhatsApp"));
    fireEvent.change(screen.getByLabelText(/Mobile number/), { target: { value: "9812345678" } });
    expect(await screen.findByText("They already ordered this week")).toBeInTheDocument();
    expect(screen.getByText(/4 orders, 1 came back/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use these details" }));
    expect(screen.getByLabelText(/Street or tole/)).toHaveValue("Saraswati Marg");

    const make = screen.getByRole("button", { name: "Make the order" });
    expect(make).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Pick the shirt" }));
    fireEvent.click(screen.getByRole("button", { name: "Pick the shirt" }));
    expect(screen.getByText("Cash for the rider").nextElementSibling).toHaveTextContent("5,100");
    fireEvent.click(make);
    expect(await screen.findByText("Book the rider")).toBeInTheDocument();
    expect(vi.mocked(chatOrdersApi.create).mock.calls).toHaveLength(1);
    expect(vi.mocked(chatOrdersApi.create).mock.calls[0][0]).toMatchObject({ source: "whatsapp", name: "Sita Rai", lines: [{ variant_id: "v1", quantity: 2 }] });

    fireEvent.click(screen.getByRole("button", { name: "Next order" }));
    expect(await screen.findByLabelText(/Mobile number/)).toHaveValue("");
  });

  it("keeps the same key when the answer was lost, so a second press can't order twice", async () => {
    vi.mocked(chatOrdersApi.create).mockRejectedValue(new Error("offline"));
    fireEvent.click(await screen.findByLabelText("Phone"));
    fireEvent.click(screen.getByLabelText("They collect it"));
    fireEvent.change(screen.getByLabelText(/Mobile number/), { target: { value: "9812345678" } });
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Sita" } });
    fireEvent.click(screen.getByRole("button", { name: "Pick the shirt" }));
    const make = screen.getByRole("button", { name: "Make the order" });
    fireEvent.click(make);
    await waitFor(() => expect(chatOrdersApi.create).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(make).toBeEnabled());
    fireEvent.click(make);
    await waitFor(() => expect(chatOrdersApi.create).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(chatOrdersApi.create).mock.calls;
    expect(first[0].request_key).toBe(second[0].request_key);
  });
});
