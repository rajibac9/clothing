import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { useUrlState } from "@/hooks/useUrlState";

import { PayShops } from "./PayShops";
import { StatementForm } from "./StatementForm";
import { Statements } from "./Statements";

/** The couriers pay the cash of every shop into the platform's account; from here it goes on to the shops. */
export function CourierMoneyPage() {
  const [tab, setTab] = useUrlState("tab", "pay", "list");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Courier money" description="Couriers pay the cash of all shops into your account. Enter what they paid, then pass it on to each shop." />
      <Tabs
        items={[
          { key: "pay", label: "Pay the shops" },
          { key: "enter", label: "Enter a statement" },
          { key: "statements", label: "All statements" },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "pay" && <PayShops />}
      {tab === "enter" && <StatementForm onDone={() => setTab("pay")} />}
      {tab === "statements" && <Statements />}
    </div>
  );
}
