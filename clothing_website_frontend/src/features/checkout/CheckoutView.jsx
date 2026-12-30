"use client";

/**
 * Ordering on the site (ADR 0033): who, then where, in the courier's own areas
 * with a pin on the map (ADR 0036). One form, one button: the first tap emails a
 * six-digit code, the second places the order with it. Every price is the
 * server's; the order says the total the shopper saw, and if that has changed
 * nothing is ordered. WhatsApp is always the other way.
 *
 * The order's `key` stays the same however often it is sent, so a double tap,
 * or a try again after a lost answer, is still one order.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { formatNPR } from "@/lib/npr.js";
import { bagMessage, sizeWords, waLink } from "@/lib/whatsapp.js";
import { taxLabel } from "@/ui/Price.jsx";
import { bagReference, getArea, getBag, getServerBag, replaceBag, setArea, subscribe } from "../bag/store.js";
import { AreaPicker } from "./AreaPicker.jsx";
import { Field } from "./Field.jsx";
import { PinMap } from "./PinMap.jsx";
import { post, TIMEOUT_MS } from "./post.js";
import styles from "./CheckoutView.module.css";

/** @typedef {import("@/lib/contracts.js").QuoteDTO} QuoteDTO */
/** @typedef {import("@/lib/contracts.js").DeliveryDistrict} DeliveryDistrict */
/** @typedef {import("./post.js").Refusal} Refusal */

const FIELDS = ["name", "phone", "email", "municipality", "ward", "tole", "landmark", "note"];
/** Where a district's map opens when nothing closer is known. @type {[number, number]} */
const KATHMANDU = [27.7083, 85.3206];

/** The area kept from last time, as "branch\narea". @param {DeliveryDistrict[] | null} districts @param {string | null} kept */
function placeOf(districts, kept) {
  const [name, label] = (kept ?? "").split("\n");
  for (const district of districts ?? []) {
    const branch = district.branches.find((b) => b.name === name);
    const area = branch?.areas.find((a) => a[0] === label);
    if (branch && area) return { district, branch, area };
  }
  return null;
}

/** The closest point known for an area, and how much of the map to show round it. @param {import("./AreaPicker.jsx").Place} place @returns {{ start: [number, number], startZoom: number }} */
function mapFor({ district, branch, area }) {
  if (area.length === 3) return { start: [area[1], area[2]], startZoom: 16 };
  if (branch.at) return { start: branch.at, startZoom: 14 };
  return { start: district.at ?? KATHMANDU, startZoom: 11 };
}

/** randomUUID needs https; a phone testing over Wi-Fi has none. */
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
}

/** @typedef {QuoteDTO["paymentMethods"][number]} Way */
const first = (/** @type {Way} */ way) => Number(way.payNow) > 0;
/** @type {Record<Way["code"], { name: string, says: (way: Way) => string }>} */
const WAYS = {
  cod: {
    name: "Cash on delivery",
    says: (way) => (first(way) ? `${formatNPR(way.payNow)} now for the delivery, by QR code. ${formatNPR(way.payLater)} to the rider when it arrives.` : "You pay when it arrives."),
  },
  fonepay: { name: "Pay now by QR code", says: () => "Scan one code with your bank or wallet app. Nothing to pay at the door." },
  advance: { name: "Pay before delivery", says: () => "Nothing to pay now. The shop calls, tells you how to pay, and sends it when your payment has arrived." },
  esewa: { name: "eSewa", says: () => "Coming soon" },
};

/** What to tell the shopper when the backend's own words are not enough. @type {Record<string, string>} */
const SAYS = {
  offline: "We couldn’t reach the shop. Check your connection and try again: it will not order twice.",
  unavailable: "The shop’s order desk isn’t answering. Try again in a minute, or send the bag on WhatsApp.",
  check_form: "Please look at the marked boxes.",
  key_reused: "An earlier try may have gone through. Look for our email before you order again.",
};

/**
 * @param {{ brand: string, whatsapp: string, vat: boolean, map: { tiles: string, credit: { text: string, href: string } }, empty?: React.ReactNode }} props
 */
export function CheckoutView({ brand, whatsapp, vat, map, empty = null }) {
  const router = useRouter();
  const bag = useSyncExternalStore(subscribe, getBag, getServerBag);
  const kept = useSyncExternalStore(subscribe, getArea, () => null);
  const [districts, setDistricts] = useState(/** @type {DeliveryDistrict[] | "failed" | null} */ (null));
  const [askAreas, setAskAreas] = useState(0);
  const place = useMemo(() => (Array.isArray(districts) ? placeOf(districts, kept) : null), [districts, kept]);
  const branch = place?.branch.name ?? "";
  const [pin, setPin] = useState(/** @type {[number, number] | null} */ (null));

  const [quoted, setQuoted] = useState(/** @type {{ for: unknown, branch: string, quote: QuoteDTO } | null} */ (null));
  const [again, setAgain] = useState(0);
  const [wanted, setWanted] = useState(/** @type {Way["code"] | null} */ (null));
  const [problem, setProblem] = useState(/** @type {Refusal | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState(/** @type {string | null} */ (null));
  const [demoCode, setDemoCode] = useState(/** @type {string | null} */ (null)); // a demo shop sends no email
  const [placed, setPlaced] = useState(false);
  const key = useRef("");
  const proof = useRef(/** @type {{ email: string, value: string } | null} */ (null));
  const form = useRef(/** @type {HTMLFormElement | null} */ (null));
  const alert = useRef(/** @type {HTMLParagraphElement | null} */ (null));
  const codeBox = useRef(/** @type {HTMLInputElement | null} */ (null));

  const lines = (bag ?? []).map((i) => ({ variant: i.variant, quantity: i.quantity }));
  const asked = JSON.stringify(lines);

  useEffect(() => {
    let live = true;
    fetch("/api/checkout/areas", { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((rows) => live && setDistricts(rows), () => live && setDistricts("failed"));
    return () => {
      live = false;
    };
  }, [askAreas]);

  useEffect(() => {
    if (asked === "[]") return;
    let live = true;
    post("quote", { lines: JSON.parse(asked), branch }).then(
      (quote) => live && setQuoted({ for: asked, branch, quote }),
      (/** @type {Refusal} */ e) => live && setProblem(e),
    );
    return () => {
      live = false;
    };
  }, [asked, branch, again]);

  useEffect(() => {
    if (sentTo) codeBox.current?.focus();
  }, [sentTo]);

  if (placed) return <p role="status">Your order is in. Opening it…</p>;
  if (bag === null) {
    return (
      <p>
        Checking the bag…
        <noscript> Ordering here needs JavaScript. Every piece can still be ordered on WhatsApp from its own page.</noscript>
      </p>
    );
  }
  if (bag.length === 0) {
    return (
      <>
        <p>Nothing in the bag yet.</p>
        {empty ?? (
          <p>
            <Link href="/">See the clothes</Link>
          </p>
        )}
      </>
    );
  }

  const quote = quoted?.quote ?? null;
  const fresh = quoted !== null && quoted.for === asked && quoted.branch === branch;
  const ways = place && quoted?.branch === branch ? quoted.quote.paymentMethods.filter((m) => m.available) : []; // the area decides how it can be paid
  const pay = ways.find((m) => m.code === wanted) ?? ways[0] ?? null;
  const closed = fresh && quote?.problem === "checkout_closed";
  const lineTrouble = fresh && quote?.problem === "check_lines";
  const fields = problem?.fields ?? {};
  const text = problem ? (SAYS[problem.error] ?? problem.message ?? SAYS.unavailable) : null;

  const send = waLink(
    whatsapp,
    bagMessage({
      brand,
      reference: bagReference(),
      delivery: place && { label: `${place.area[0]}, ${place.district.name}`, fee: place.branch.fee, eta: place.district.eta },
      lines: (quote?.lines ?? []).flatMap((l) =>
        l.name && l.price ? [{ name: l.name, size: l.size, colour: l.colour, price: l.price, sku: l.sku, quantity: l.quantity, url: `${window.location.origin}/piece/${l.slug}` }] : [],
      ),
    }),
  );

  const typed = () => Object.fromEntries(FIELDS.map((f) => [f, String(new FormData(form.current ?? undefined).get(f) ?? "").trim()]));

  /** @param {Refusal} e */
  function refused(e) {
    if (e.error === "key_reused") key.current = "";
    if (e.error === "email_not_verified") {
      proof.current = null;
      setSentTo(null);
    }
    if (["total_changed", "pay_now_changed", "check_lines", "payment_unavailable", "checkout_closed", "choose_area"].includes(e.error)) setAgain((n) => n + 1);
    if (e.fields?.area) setAskAreas((n) => n + 1); // the courier's list has changed
    setProblem(e);
    const first = Object.keys(e.fields ?? {})[0];
    const box = first ? form.current?.elements.namedItem(first) : e.error === "bad_code" ? codeBox.current : null;
    if (box instanceof HTMLElement) box.focus();
    else requestAnimationFrame(() => alert.current?.focus());
  }

  /** @param {string} email */
  async function sendCode(email) {
    const { demoCode: shown } = await post("email", { email });
    setDemoCode(shown ?? null);
    proof.current = null;
    setSentTo(email);
  }

  /** @param {() => Promise<void>} work */
  async function during(work) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (e) {
      refused(/** @type {Refusal} */ (/** @type {any} */ (e)?.error ? e : { error: "unavailable" }));
    } finally {
      setBusy(false);
    }
  }

  const submit = (/** @type {React.FormEvent} */ event) => {
    event.preventDefault();
    if (!quote?.total || !fresh || !place || !pay) return;
    const { email, name, phone, note, ...address } = typed();
    const total = quote.total;
    void during(async () => {
      if (proof.current?.email !== email) {
        if (sentTo !== email) return sendCode(email);
        const { emailProof } = await post("verify", { email, code: codeBox.current?.value ?? "" });
        proof.current = { email, value: emailProof };
      }
      key.current ||= newKey();
      const order = await post("place", {
        key: key.current, emailProof: proof.current?.value, name, phone, note, total, lines, payment: pay.code, payNow: pay.payNow,
        address: { ...address, branch, area: place.area[0], pin },
      });
      setPlaced(true);
      replaceBag([]);
      router.replace(`/order/${order.id}`);
    });
  };

  /** @param {string} name @param {string} label @param {React.InputHTMLAttributes<HTMLInputElement> & { hint?: string, key?: string }} [more] */
  const field = (name, label, { hint, key: made, ...more } = {}) => (
    <Field key={made} name={name} label={label} hint={hint} error={fields[name]}>
      {(aria) => <input name={name} id={`co-${name}`} type="text" maxLength={100} required {...more} {...aria} />}
    </Field>
  );

  return (
    <div className={styles.checkout}>
      <form ref={form} className={styles.form} onSubmit={submit} aria-label="Your order">
        {closed ? (
          <p className={styles.notice} role="status">
            The shop isn’t taking orders on the site just now. Send the bag on WhatsApp instead.
          </p>
        ) : (
          <>
            <fieldset className={styles.group}>
              <legend>Who is it for?</legend>
              {field("name", "Full name", { autoComplete: "name", maxLength: 150 })}
              {field("phone", "Mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", maxLength: 30, hint: "The shop calls this number before it sends anything." })}
            </fieldset>

            <fieldset className={styles.group}>
              <legend>Where should it go?</legend>
              {districts === "failed" ? (
                <div role="alert" className={styles.notice}>
                  <p>The list of areas could not be loaded.</p>
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => {
                      setDistricts(null);
                      setAskAreas((n) => n + 1);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : districts === null ? (
                <p role="status">Loading the areas…</p>
              ) : (
                <AreaPicker
                  districts={districts}
                  place={place}
                  error={fields.area ?? fields.branch}
                  onPlace={(p) => {
                    setArea(p ? `${p.branch.name}\n${p.area[0]}` : "");
                    setPin(null); // it was for the place before
                  }}
                />
              )}
              {field("tole", "Street address or tole", { autoComplete: "street-address", maxLength: 120, hint: "House number, street, tole." })}
              <div className={styles.pair}>
                {/* the branch's own town, to be corrected: made anew when the branch changes */}
                {field("municipality", "City or municipality", { key: branch, defaultValue: place?.branch.town, autoComplete: "address-level2" })}
                {field("ward", "Ward number (optional)", { required: false, inputMode: "numeric", pattern: "[1-9]|[12][0-9]|3[0-3]", title: "A number from 1 to 33", maxLength: 2 })}
              </div>
              {field("landmark", "Nearest landmark", { maxLength: 160, hint: "What the rider should look for: a temple, a school, a shop." })}
              {place ? (
                <PinMap
                  key={kept}
                  {...mapFor(place)}
                  district={place.district}
                  pin={pin}
                  onPin={setPin}
                  tiles={map.tiles}
                  credit={map.credit}
                  error={fields.pin}
                />
              ) : null}
              {field("note", "Anything else? (optional)", { required: false, maxLength: 500 })}
            </fieldset>

            <fieldset className={styles.group}>
              <legend>How will you pay?</legend>
              <div className={styles.choices}>
                {ways.map((way) => (
                  <label key={way.code} className={styles.choice}>
                    <input type="radio" name="payment" value={way.code} checked={way === pay} onChange={() => setWanted(way.code)} />
                    <span>
                      <b>{WAYS[way.code].name}</b>
                      <span className={styles.small}>{WAYS[way.code].says(way)}</span>
                    </span>
                  </label>
                ))}
                {ways.length ? null : <p className={styles.small}>{place ? "Looking up how you can pay there…" : "Choose your area first: it decides how you can pay."}</p>}
                <label className={styles.choice} data-soon="">
                  <input type="radio" name="payment" value="esewa" disabled />
                  <span>
                    <b>eSewa</b>
                    <span className={styles.small}>Coming soon</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <fieldset className={styles.group}>
              <legend>Confirm it’s you</legend>
              {field("email", "Email", { type: "email", autoComplete: "email", maxLength: 254, hint: "We send a six-digit code here, and news of your order." })}
              {sentTo ? (
                <div className={styles.code}>
                  <Field name="code" label={`The code we sent to ${sentTo}`} hint={demoCode ? `This is a demo shop, so no email goes out. Your code is ${demoCode}.` : undefined} error={problem?.error === "bad_code" ? problem.message : fields.code}>
                    {(aria) => (
                      <input ref={codeBox} name="code" id="co-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6}\s*" title="Six digits" maxLength={8} required {...aria} />
                    )}
                  </Field>
                  <button type="button" className={styles.link} disabled={busy} onClick={() => during(() => sendCode(typed().email))}>
                    Send a new code
                  </button>
                </div>
              ) : null}
            </fieldset>
          </>
        )}

        {text && problem?.error !== "bad_code" ? (
          <p role="alert" ref={alert} tabIndex={-1} className={styles.notice}>
            {text}
          </p>
        ) : null}

        <div className={styles.go}>
          {closed ? null : (
            <button type="submit" className={styles.place} disabled={busy || !fresh || lineTrouble || (place !== null && !pay)}>
              {busy ? "One moment…" : sentTo ? `Place the order · ${quote?.total ? formatNPR(quote.total) : ""}${pay && first(pay) ? ", then pay" : ""}` : "Email me the code"}
            </button>
          )}
          {send ? (
            <a className={closed ? styles.place : styles.second} href={send} rel="noopener">
              {closed ? "Send the bag on WhatsApp" : "Or order on WhatsApp"}
            </a>
          ) : null}
        </div>
      </form>

      <aside className={styles.sum} aria-label="What you are ordering" aria-busy={!fresh}>
        <ul>
          {quote?.lines.map((l) => (
            <li key={l.variantId}>
              <span>
                <b>{l.name ?? "A piece no longer in the shop"}</b>
                <span className={styles.small}>
                  {[l.colour, l.size ? sizeWords(l.size) : null, `${l.quantity} ${l.quantity === 1 ? "piece" : "pieces"}`].filter(Boolean).join(" · ")}
                </span>
                {l.problem ? <span className={styles.trouble}>{l.problem === "not_enough" ? `Only ${l.available} left` : l.problem === "out_of_stock" ? "Sold out" : "Not for sale now"}</span> : null}
              </span>
              <span>{l.total ? formatNPR(l.total) : null}</span>
            </li>
          )) ?? <li>Adding it up…</li>}
        </ul>
        {lineTrouble ? (
          <p className={styles.notice}>
            Your bag needs a look before you order. <Link href="/bag">Open the bag</Link>
          </p>
        ) : null}
        {quote ? (
          <dl aria-live="polite">
            <dt>Pieces</dt>
            <dd>{formatNPR(quote.subtotal)}</dd>
            <dt>Delivery</dt>
            <dd>{quote.delivery ? formatNPR(quote.delivery.fee) : "Choose your area"}</dd>
            <dt className={styles.total}>Total</dt>
            <dd className={styles.total}>{formatNPR(quote.total ?? quote.subtotal)}</dd>
            {pay && first(pay) && Number(pay.payLater) > 0 ? (
              <>
                <dt>To pay now, by QR code</dt>
                <dd>{formatNPR(pay.payNow)}</dd>
                <dt>Cash for the rider</dt>
                <dd>{formatNPR(pay.payLater)}</dd>
              </>
            ) : null}
            {taxLabel(vat) && quote.vatIncluded ? (
              <>
                <dt className={styles.small}>13% VAT, already in the price</dt>
                <dd className={styles.small}>{formatNPR(quote.vatIncluded)}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
        <p className={styles.small}>
          <Link href="/bag">Change the bag</Link>
        </p>
      </aside>
    </div>
  );
}
