import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { platformApi } from "@/api/services/platform";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ShopMark } from "@/components/shop/ShopMark";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Figure, Figures } from "@/components/ui/Figures";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import type { NewOwner, ShopDetail } from "@/types/platform";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatNumber, formatRelative } from "@/utils/format";

import { Events } from "./Events";
import { GettingReady } from "./GettingReady";
import { useOpenShop } from "./openShop";
import { NO_OWNER, OwnerFields } from "./OwnerFields";
import { ShopCouriers } from "./ShopCouriers";
import { ShopState } from "./ShopState";
import { toldToast } from "./told";

/** One shop from outside: who owns it, what it is connected to, and what we did there. */
export function ShopPage() {
  const { id = "" } = useParams();
  const { data: shop } = useQuery({ queryKey: ["platform-shop", id], queryFn: () => platformApi.shop(id) });
  if (!shop) return <FullPageSpinner />;
  return <Shop key={shop.id} shop={shop} />;
}

/** After a change: the page shows the answer, and every list asks again. */
function useSaved(id: string) {
  const queryClient = useQueryClient();
  return (shop: ShopDetail) => {
    queryClient.setQueryData(["platform-shop", id], shop);
    void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("platform-") && q.queryKey[0] !== "platform-shop" });
  };
}

function Shop({ shop }: { shop: ShopDetail }) {
  const open = useOpenShop();
  const saved = useSaved(shop.id);
  const { push } = useToast();
  const [pausing, setPausing] = useState(false);
  const activate = useMutation({
    mutationFn: () => platformApi.setStatus(shop.id, { status: "active" }),
    onSuccess: (fresh) => {
      saved(fresh);
      push({ variant: "success", title: `${fresh.name} is active` });
    },
    onError: (err) => push({ variant: "error", title: "Nothing was changed", description: friendlyErrorMessage(err) }),
  });
  const closed = shop.status === "suspended" || shop.status === "inactive";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        mark={<ShopMark name={shop.name} className="h-12 w-12 rounded-xl" />}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {shop.name} <ShopState status={shop.status} />
          </span>
        }
        breadcrumbs={[{ label: "Shops", to: "/platform/shops" }, { label: shop.name }]}
        description={`${shop.city ? `${shop.city}. ` : ""}Joined ${formatDate(shop.created_at)}.`}
        action={
          <>
            {shop.status !== "active" && (
              <Button variant="outline" loading={activate.isPending} onClick={() => activate.mutate()}>
                {closed ? "Open it again" : "End the trial"}
              </Button>
            )}
            {!closed && (
              <Button variant="outline" onClick={() => setPausing(true)}>
                Pause
              </Button>
            )}
            <Button onClick={() => open(shop.id)}>Open the shop</Button>
          </>
        }
      />
      {closed && (
        <Alert variant="warning" title="Nobody can work in this shop">
          Its owner and staff can&rsquo;t get in, and its website takes no orders. Nothing was deleted.
        </Alert>
      )}
      {!closed && <GettingReady shop={shop} />}
      <Figures className="lg:grid-cols-4">
        <Figure label="Sold in 30 days" value={formatMoney(shop.sales)} note={shop.last_order_at ? `Last order ${formatRelative(shop.last_order_at)}` : "No order yet"} />
        <Figure label="Website orders waiting" value={formatNumber(shop.waiting_orders)} note={`${formatNumber(shop.online_orders)} website ${shop.online_orders === 1 ? "order" : "orders"} in all`} warn={shop.waiting_orders > 0} />
        <Figure label="Products" value={formatNumber(shop.products)} note="On sale or being prepared" />
        <Figure label="People" value={formatNumber(shop.team)} note="Owners and staff who can sign in" />
      </Figures>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Owners shop={shop} />
          <Connections shop={shop} />
        </div>
        <div className="flex flex-col gap-5">
          <ShopCouriers shop={shop} />
          <History id={shop.id} />
        </div>
      </div>
      {pausing && <Pause shop={shop} onClose={() => setPausing(false)} />}
    </div>
  );
}

function Owners({ shop }: { shop: ShopDetail }) {
  const saved = useSaved(shop.id);
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const [owner, setOwner] = useState(NO_OWNER);
  const add = useMutation({
    mutationFn: (sent: NewOwner) => platformApi.addOwner(shop.id, sent),
    onSuccess: (fresh, sent) => {
      saved(fresh);
      push(toldToast(fresh, sent.email, sent.first_name === undefined ? "A new link is on its way" : "Owner added"));
      setAdding(false);
      setOwner(NO_OWNER);
    },
    onError: (err) => {
      if (!adding) push({ variant: "error", title: "No link was sent", description: friendlyErrorMessage(err) });
    },
  });

  return (
    <Card>
      <CardHeader
        title={shop.owners.length > 1 ? "Owners" : "Owner"}
        action={
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            Add an owner
          </Button>
        }
      />
      {shop.owners.length === 0 && <CardBody className="text-sm text-slate-500">Nobody owns this shop yet.</CardBody>}
      <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
        {shop.owners.map((o) => (
          <li key={o.email} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
            <span className="min-w-0">
              <span className="block font-medium break-words text-slate-900">{o.name || o.email}</span>
              <span className="block text-[13px] break-words text-slate-500">{[o.name && o.email, o.phone].filter(Boolean).join(", ")}</span>
              <span className="block text-[13px] text-slate-500">
                {!o.has_password ? "Has not chosen a password yet" : o.last_login ? `Last signed in ${formatRelative(o.last_login)}` : "Has never signed in"}
              </span>
            </span>
            {!o.has_password && (
              <Button size="sm" variant="outline" loading={add.isPending && add.variables?.email === o.email} onClick={() => add.mutate({ email: o.email })}>
                Send a new link
              </Button>
            )}
          </li>
        ))}
      </ul>
      {adding && (
        <Modal
          open
          onClose={() => setAdding(false)}
          title="Add an owner"
          description="An owner can do everything in the shop. Staff are added by the owner, inside the shop."
          footer={
            <>
              <Button variant="outline" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" form="new-owner" loading={add.isPending}>
                Add
              </Button>
            </>
          }
        >
          <form
            id="new-owner"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate(owner);
            }}
          >
            {add.error && <Alert variant="danger">{friendlyErrorMessage(add.error)}</Alert>}
            <OwnerFields owner={owner} onChange={setOwner} />
          </form>
        </Modal>
      )}
    </Card>
  );
}

function Connections({ shop }: { shop: ShopDetail }) {
  return (
    <Card>
      <CardHeader title="Website and payments" />
      <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
        {shop.sites.length === 0 && (
          <div className="px-4 py-3 sm:px-5">
            <dt className="font-medium text-slate-900">Website</dt>
            <dd className="text-[13px] text-slate-500">None yet. Open the shop and add it under Online store, Stores.</dd>
          </div>
        )}
        {shop.sites.map((s) => (
          <div key={s.domain} className="px-4 py-3 sm:px-5">
            <dt className="font-medium break-words text-slate-900">{s.domain}</dt>
            <dd className="text-[13px] text-slate-500">{!s.is_active ? "Turned off" : s.last_seen_at ? `Asked us for something ${formatRelative(s.last_seen_at)}` : "Never connected"}</dd>
          </div>
        ))}
        <div className="px-4 py-3 sm:px-5">
          <dt className="font-medium text-slate-900">Fonepay QR</dt>
          <dd className="text-[13px] text-slate-500">
            {shop.pays_by_qr ? (
              "Connected. Payments go straight to the shop's own bank account."
            ) : (
              <>
                Not connected. Put the shop&rsquo;s merchant keys in the server&rsquo;s settings file, with this shop number:{" "}
                <code className="font-mono break-all text-slate-900 select-all">{shop.id}</code>
              </>
            )}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function History({ id }: { id: string }) {
  const [size, setSize] = useState(8);
  const { data } = useQuery({ queryKey: ["platform-events", id, size], queryFn: () => platformApi.events(id, { page_size: size }), placeholderData: (before) => before });
  return (
    <Card>
      <CardHeader title="What we did here" description="Written down by the server each time one of us opens or changes this shop." />
      {data && <Events events={data.results} />}
      {data && data.count > data.results.length && size < 100 && (
        <CardBody>
          <Button size="sm" variant="outline" onClick={() => setSize(100)}>
            Show more
          </Button>
        </CardBody>
      )}
    </Card>
  );
}

function Pause({ shop, onClose }: { shop: ShopDetail; onClose: () => void }) {
  const saved = useSaved(shop.id);
  const { push } = useToast();
  const [note, setNote] = useState("");
  const pause = useMutation({
    mutationFn: () => platformApi.setStatus(shop.id, { status: "suspended", note: note.trim() }),
    onSuccess: (fresh) => {
      saved(fresh);
      push({ variant: "success", title: `${fresh.name} is paused` });
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`Pause ${shop.name}?`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form="pause-shop" loading={pause.isPending}>
            Pause the shop
          </Button>
        </>
      }
    >
      <form
        id="pause-shop"
        className="flex flex-col gap-4 text-sm text-slate-600"
        onSubmit={(e) => {
          e.preventDefault();
          pause.mutate();
        }}
      >
        {pause.error && <Alert variant="danger">{friendlyErrorMessage(pause.error)}</Alert>}
        <p>The owner and staff can&rsquo;t get in, and the website stops taking orders at once. Nothing is deleted, and you can open it again at any time.</p>
        <Textarea label="Why" required maxLength={300} hint="Only the platform's people see this." value={note} onChange={(e) => setNote(e.target.value)} />
      </form>
    </Modal>
  );
}
