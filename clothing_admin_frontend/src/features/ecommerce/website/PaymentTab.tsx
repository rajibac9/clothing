import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import type { WebsiteTabProps } from "./types";

export function PaymentTab({ saved, draft, set }: WebsiteTabProps) {
  return (
    <Card>
      <CardHeader title="Payment by QR" description="Shoppers scan one Fonepay code with nearly any bank app. The money goes straight to your own account." />
      <CardBody className="flex flex-col gap-2">
        {!saved.fonepay_ready && (
          <Alert variant="info" title="First you need a Fonepay merchant account">
            Ask your bank for one with dynamic QR. The platform admin then adds its keys.
          </Alert>
        )}
        <Switch
          label="Shoppers can pay by QR"
          description="An order is held for 15 minutes and counts once it is paid"
          checked={draft.payments.online}
          disabled={!saved.fonepay_ready && !draft.payments.online}
          onChange={(online) => set("payments", { online, advance: online ? draft.payments.advance : "none" })}
        />
        <Switch
          label="Ask for the delivery fee first on cash orders"
          description="They pay the fee by QR when they order, and the rider collects the rest"
          checked={draft.payments.advance === "delivery"}
          disabled={!draft.payments.online}
          onChange={(on) => set("payments", { ...draft.payments, advance: on ? "delivery" : "none" })}
        />
      </CardBody>
    </Card>
  );
}
