import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import type { WebsiteTabProps } from "./types";

export function ContactTab({ draft, set }: WebsiteTabProps) {
  return (
    <>
      <Card>
        <CardHeader title="How shoppers reach you" description="Shown on every page." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Input label="WhatsApp number" required type="tel" placeholder="98XXXXXXXX" value={draft.contact.whatsapp} onChange={(e) => set("contact", { ...draft.contact, whatsapp: e.target.value })} />
          <Input label="Viber number" type="tel" hint="Only if you also use Viber" value={draft.contact.viber ?? ""} onChange={(e) => set("contact", { ...draft.contact, viber: e.target.value || null })} />
          <Input label="Complaints phone" type="tel" value={draft.policy.complaints_phone ?? ""} onChange={(e) => set("policy", { ...draft.policy, complaints_phone: e.target.value || null })} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Your promise and your story" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Days to return a piece"
            required
            type="number"
            min={7}
            max={365}
            hint="7 or more"
            value={draft.policy.return_days || ""}
            onChange={(e) => set("policy", { ...draft.policy, return_days: Number(e.target.value) })}
          />
          <Input
            label="Open since (AD)"
            type="number"
            min={1800}
            max={2200}
            hint={draft.since ? `BS ${draft.since.bs}` : "Leave empty if you'd rather not say"}
            value={draft.since?.ad ?? ""}
            onChange={(e) => set("since", e.target.value ? { ad: Number(e.target.value), bs: Number(e.target.value) + 57 } : null)}
          />
          <Input label="DoCSCP registration number" maxLength={60} hint="Your e-commerce registration, if you have one" value={draft.legal.docscp_no ?? ""} onChange={(e) => set("legal", { ...draft.legal, docscp_no: e.target.value || null })} />
        </CardBody>
      </Card>
    </>
  );
}
