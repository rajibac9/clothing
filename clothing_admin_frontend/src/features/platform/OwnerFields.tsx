import { Input } from "@/components/ui/Field";
import type { NewOwner } from "@/types/platform";

import { meantEmail, phoneRemark } from "./ownerChecks";

export const NO_OWNER: Required<NewOwner> = { email: "", first_name: "", last_name: "", phone: "" };

/** Who the shop belongs to. Only the email is needed. */
export function OwnerFields({ owner, onChange, error }: { owner: Required<NewOwner>; onChange: (owner: Required<NewOwner>) => void; error?: string }) {
  const field = (key: keyof NewOwner) => ({ value: owner[key], onChange: (e: { target: { value: string } }) => onChange({ ...owner, [key]: e.target.value }) });
  const meant = meantEmail(owner.email);
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      <div>
        <Input label="Email" type="email" required autoComplete="off" maxLength={254} placeholder="rita@example.com" error={error} hint="They sign in with it." {...field("email")} />
        {meant && (
          <p role="status" className="mt-1.5 text-[13px] text-warning-700">
            Did you mean{" "}
            <button type="button" onClick={() => onChange({ ...owner, email: meant })} className="font-semibold underline underline-offset-2">
              {meant}
            </button>
            ?
          </p>
        )}
      </div>
      <Input label="Phone" type="tel" autoComplete="off" maxLength={32} placeholder="98XXXXXXXX" hint={phoneRemark(owner.phone) ?? "To call them, if the email never arrives."} {...field("phone")} />
      <Input label="First name" autoComplete="off" maxLength={150} {...field("first_name")} />
      <Input label="Last name" autoComplete="off" maxLength={150} {...field("last_name")} />
    </div>
  );
}
