import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { platformApi } from "@/api/services/platform";
import { PageHeader } from "@/components/layout/PageHeader";
import { ShopLabel } from "@/components/shop/ShopMark";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { NewOwner, ShopRow } from "@/types/platform";
import { friendlyErrorMessage } from "@/utils/apiError";

import { looksLikeEmail } from "./ownerChecks";
import { NO_OWNER, OwnerFields } from "./OwnerFields";
import { toldToast } from "./told";

const CITIES = ["Kathmandu", "Lalitpur", "Bhaktapur", "Pokhara", "Butwal", "Biratnagar"];

/** Shops that match what is being typed, so that nobody is added twice. */
function useKnown(text: string) {
  const asked = useDebouncedValue(text.trim().toLowerCase(), 400);
  const { data } = useQuery({
    queryKey: ["platform-known", asked],
    // Only a help: without an answer the form works all the same.
    queryFn: () => platformApi.shops({ search: asked, page_size: 10 }).then((found) => found.results, () => []),
    enabled: asked.length >= 3,
    staleTime: 60_000,
  });
  return asked === text.trim().toLowerCase() ? (data ?? []) : [];
}

export function NewShopPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [owner, setOwner] = useState(NO_OWNER);
  const [tried, setTried] = useState(false);

  const email = owner.email.trim().toLowerCase();
  const sameName = useKnown(name).find((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase());
  const owns = useKnown(looksLikeEmail(email) ? email : "").filter((s) => s.owners.some((o) => o.email.toLowerCase() === email));
  const wrongName = tried && !name.trim() ? "Write the name of the shop." : undefined;
  const wrongEmail = !tried ? undefined : !email ? "Write the owner's email." : !looksLikeEmail(email) ? "This email is not complete." : undefined;

  const add = useMutation({
    mutationFn: () => platformApi.addShop({ name: name.trim(), city: city.trim(), owner: { ...owner, email: owner.email.trim() } }),
    onSuccess: (shop) => {
      queryClient.setQueryData(["platform-shop", shop.id], shop);
      push(toldToast(shop, owner.email, `${shop.name} is ready`));
      navigate(`/platform/shops/${shop.id}`, { replace: true });
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader title="Add a shop" breadcrumbs={[{ label: "Shops", to: "/platform/shops" }, { label: "Add a shop" }]} description="Two things are enough: its name, and the email of its owner." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <form
          ref={form}
          noValidate
          className="flex min-w-0 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (name.trim() && looksLikeEmail(email)) add.mutate();
            // The first field that is wrong, once it is marked.
            else window.setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
          }}
        >
          {add.error && (
            <Alert variant="danger" title="The shop was not added">
              {friendlyErrorMessage(add.error)}
            </Alert>
          )}
          <Card>
            <CardHeader title="The shop" />
            <CardBody className="flex flex-col gap-5">
              <div>
                <Input label="Name" required autoFocus autoComplete="off" maxLength={120} placeholder="Kalo Dhaago" error={wrongName} hint="As it stands on its bills and its website." value={name} onChange={(e) => setName(e.target.value)} />
                {sameName && (
                  <Remark>
                    There is already a shop called <ShopLink shop={sameName} />. Add another only if it really is a different one.
                  </Remark>
                )}
              </div>
              <div>
                <Input label="City" autoComplete="off" maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} />
                <div role="group" aria-label="Cities" className="mt-2 flex flex-wrap gap-1.5">
                  {CITIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={city === c}
                      onClick={() => setCity(city === c ? "" : c)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[13px] text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 aria-pressed:border-brand-500 aria-pressed:bg-brand-50 aria-pressed:text-brand-800"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Its owner" description="They can do everything in the shop, and add their own staff." />
            <CardBody>
              <OwnerFields owner={owner} onChange={setOwner} error={wrongEmail} />
              {owns.length > 0 && (
                <Remark>
                  This person already owns{" "}
                  {owns.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 && ", "}
                      <ShopLink shop={s} />
                    </span>
                  ))}
                  . They will find both shops behind the same sign-in.
                </Remark>
              )}
            </CardBody>
          </Card>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={add.isPending}>
              Add the shop
            </Button>
            <Button type="button" size="lg" variant="ghost" onClick={() => navigate("/platform/shops")}>
              Cancel
            </Button>
          </div>
        </form>
        <aside aria-label="What will happen" className="flex flex-col gap-6 lg:sticky lg:top-0">
          <ShopLabel name={name} city={city} placeholder="The shop’s name" />
          <WhatHappens name={name.trim()} city={city.trim()} owner={owner} returning={owns.length > 0} />
        </aside>
      </div>
    </div>
  );
}

function Remark({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-2.5 rounded-lg bg-warning-50 px-3 py-2 text-[13px] text-warning-800">
      {children}
    </p>
  );
}

function ShopLink({ shop }: { shop: ShopRow }) {
  return (
    <Link to={`/platform/shops/${shop.id}`} className="font-semibold underline underline-offset-2">
      {shop.name}
    </Link>
  );
}

/** The same words the server sends: apps/platform_admin/emails.py. */
function WhatHappens({ name, city, owner, returning }: { name: string; city: string; owner: Required<NewOwner>; returning: boolean }) {
  const shop = name || "The shop";
  const who = owner.first_name.trim();
  return (
    <ol className="flex flex-col text-sm text-slate-600">
      <Step title="The shop opens, on trial">
        One location{city && ` in ${city}`}, with clothing categories, sizes and colours filled in. Products can go in at once.
      </Step>
      <Step title={`${who || "The owner"} gets an email`}>
        <div className="mt-2 rounded-lg border border-slate-200 bg-surface px-3.5 py-3 text-[13px] shadow-card">
          <p className="truncate text-slate-500">To {owner.email.trim() || "the owner"}</p>
          <p className="mt-0.5 font-semibold break-words text-slate-900">{shop}: your shop is ready</p>
          <p className="mt-2 break-words">
            Namaste {who || owner.email.trim() || "…"}, you are an owner of {name || "the shop"}. {returning ? "Sign in with the password you already have." : "Choose your password here. The link works for 7 days."}
          </p>
        </div>
      </Step>
      <Step title="Then it is your turn" last>
        On the shop&rsquo;s page you switch its couriers on and see what is still missing before it can sell.
      </Step>
    </ol>
  );
}

function Step({ title, children, last }: { title: string; children: ReactNode; last?: boolean }) {
  return (
    <li className="relative pb-5 pl-6 last:pb-0">
      {!last && <span aria-hidden className="absolute top-4 bottom-[-0.25rem] left-[5px] border-l-2 border-dashed border-slate-300" />}
      <span aria-hidden className="absolute top-1 left-0 h-3 w-3 rotate-45 rounded-[2px] bg-slate-400" />
      <p className="font-semibold text-slate-900">{title}</p>
      <div className="mt-0.5 leading-relaxed">{children}</div>
    </li>
  );
}
