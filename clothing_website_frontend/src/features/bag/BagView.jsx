"use client";

/**
 * The bag on /bag. The browser holds only slugs, variant ids and quantities;
 * every name, price and the total come back from /api/bag/summary. The whole
 * bag leaves as one WhatsApp (or Viber) message, with no total in it: the shop
 * confirms with delivery. Choosing an area shows its fee and days, added up by
 * the server; no name, phone or address is asked for here (ADR 0027). Where the
 * site sells, the way on is Checkout, which asks for the area (ADR 0036), and WhatsApp is a link under it (ADR 0035).
 *
 * While a change is being priced the last answer stays on screen, so nothing
 * jumps and the focus stays on the button; if the shop can't be reached the bag
 * is still there, still orderable, with a way to try again.
 */

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { feeText } from "@/lib/delivery.js";
import { formatNPR } from "@/lib/npr.js";
import { bagMessage, sizeWords, waLink } from "@/lib/whatsapp.js";
import { viberHref } from "@/ui/hrefs.js";
import { taxLabel } from "@/ui/Price.jsx";
import { bagReference, getBag, getServerBag, getZone, setQuantity, setZone, subscribe } from "./store.js";
import styles from "./BagView.module.css";

/** @typedef {import("@/lib/bag.js").BagSummary} BagSummary */

const TIMEOUT_MS = 15_000;
/** Coming back to the tab after this long, prices and stock are asked for again. */
const STALE_MS = 60_000;

/**
 * @param {{ brand: string, whatsapp: string, viber?: string | null, vat?: boolean, open?: boolean,
 *           checkout?: boolean, zones?: import("@/worlds/schema.js").DeliveryZone[], empty?: React.ReactNode }} props
 *   viber = the number, only when the shop takes its orders there; open = the shop sells online now;
 *   checkout = it can be ordered on the site itself; zones = where it delivers; empty = the way back to the clothes, under an empty bag
 */
export function BagView({ brand, whatsapp, viber = null, vat = true, open = true, checkout = false, zones = [], empty = null }) {
  const bag = useSyncExternalStore(subscribe, getBag, getServerBag);
  const [answer, setAnswer] = useState(/** @type {{ for: unknown, zone: string | null, summary: BagSummary } | null} */ (null));
  const [failed, setFailed] = useState(/** @type {unknown} */ (null)); // the bag it failed for
  const [again, setAgain] = useState(0);
  const [cut, setCut] = useState(/** @type {Record<string, number>} */ ({})); // lines the shop has fewer of
  const [copied, setCopied] = useState(false);
  const chosen = useSyncExternalStore(subscribe, getZone, () => null);
  const zone = !checkout && zones.some((z) => z.code === chosen) ? chosen : null; // the checkout asks for the exact area
  const list = useRef(/** @type {HTMLUListElement | null} */ (null));

  useEffect(() => {
    if (!bag || bag.length === 0) return;
    let live = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const asked = Date.now();
    fetch("/api/bag/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines: bag, zone }),
      cache: "no-store",
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((/** @type {BagSummary} */ summary) => {
        if (!live) return;
        setAnswer({ for: bag, zone, summary });
        setFailed(null);
        const short = summary.lines.filter((l) => l.quantity < l.asked);
        if (short.length) {
          setCut((c) => ({ ...c, ...Object.fromEntries(short.map((l) => [l.variant, l.quantity])) }));
          short.forEach((l) => setQuantity(l.variant, l.quantity)); // the bag says what can be sold
        }
      })
      .catch(() => live && setFailed(bag))
      .finally(() => clearTimeout(timer));
    const onBack = () => {
      if (document.visibilityState === "visible" && Date.now() - asked > STALE_MS) setAgain((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onBack);
    return () => {
      live = false;
      clearTimeout(timer);
      ctrl.abort();
      document.removeEventListener("visibilitychange", onBack);
    };
  }, [bag, again, zone]);

  if (bag === null) {
    return (
      <p>
        Checking the bag…
        <noscript> The bag needs JavaScript. Every piece can still be ordered on WhatsApp from its own page.</noscript>
      </p>
    );
  }
  if (bag.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.nothing}>Nothing in the bag yet.</p>
        {empty ?? (
          <p>
            <Link href="/">Back to the clothes →</Link>
          </p>
        )}
      </div>
    );
  }

  const error =
    failed === bag ? (
      <div role="alert" className={styles.failed}>
        <p>{answer ? "The latest prices could not be loaded, so these may be a little old." : "The prices could not be loaded. Your bag is safe."}</p>
        <button
          type="button"
          onClick={() => {
            setFailed(null);
            setAgain((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    ) : null;
  if (!answer) return error ?? <p aria-live="polite">Adding it up…</p>;

  const held = new Map(bag.map((i) => [i.variant, i.quantity]));
  const lines = answer.summary.lines.filter((l) => held.has(l.variant)).map((l) => ({ ...l, now: Math.min(held.get(l.variant) ?? 0, l.most) }));
  const gone = answer.summary.unavailable.filter((u) => held.has(u.variant));
  const pricing = (answer.for !== bag || answer.zone !== zone) && failed !== bag;
  const delivery = answer.zone === zone ? (answer.summary.delivery ?? null) : null;

  const remove = (/** @type {string} */ variant) => {
    setQuantity(variant, 0);
    list.current?.focus({ preventScroll: true }); // its own button is about to go
  };

  const text = bagMessage({
    brand,
    reference: bagReference(),
    delivery: zones.find((z) => z.code === zone) ?? null,
    lines: lines.map((l) => ({
      name: l.name, size: l.size, colour: l.colour, price: l.unitPrice, sku: l.sku, quantity: l.now, url: `${window.location.origin}/piece/${l.piece}`,
    })),
  });
  const chat = viberHref(viber);
  const send = waLink(whatsapp, text);
  const here = checkout;

  return (
    <div className={styles.bag}>
      {error}
      <ul className={styles.lines} ref={list} tabIndex={-1} aria-label="In the bag">
        {lines.map((l) => (
          <li key={l.variant} className={styles.line}>
            <Link href={`/piece/${l.piece}`} className={styles.photo} data-hung={l.photo?.cut && !l.photo.stands ? "" : undefined} data-stands={l.photo?.stands ? "" : undefined} tabIndex={-1} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
              {l.photo ? <img src={l.photo.src} alt="" width={400} height={500} decoding="async" /> : null}
            </Link>
            <div className={styles.what}>
              <Link href={`/piece/${l.piece}`} className={styles.name}>
                {l.name}
              </Link>
              <p className="mono">
                {[l.colour, l.size ? sizeWords(l.size) : null].filter(Boolean).join(" · ")}
                {l.status === "low_stock" ? ` · ${l.available} left` : ""}
              </p>
              {cut[l.variant] === l.now ? <p className={styles.small}>Only {l.now} left, so the bag holds {l.now}.</p> : null}
            </div>
            <div className={styles.qty} role="group" aria-label={`Quantity of ${l.name}`}>
              <button type="button" onClick={() => (l.now > 1 ? setQuantity(l.variant, l.now - 1) : remove(l.variant))} aria-label="One less">
                −
              </button>
              <span aria-live="polite">{l.now}</span>
              <button type="button" onClick={() => setQuantity(l.variant, l.now + 1)} disabled={l.now >= l.most} aria-label="One more">
                +
              </button>
            </div>
            <p className={styles.total} data-pricing={l.now === l.quantity ? undefined : ""}>
              {formatNPR(l.lineTotal)}
            </p>
            <button type="button" className={styles.remove} onClick={() => remove(l.variant)}>
              Remove<span className="visually-hidden"> {l.name}</span>
            </button>
          </li>
        ))}
        {gone.map((u) => (
          <li key={u.variant} className={`${styles.line} ${styles.gone}`}>
            <p>
              {u.name ? [u.name, u.size ? sizeWords(u.size) : null].filter(Boolean).join(", ") : "One piece"}{" "}
              {u.reason === "out_of_stock" ? "sold out since you added it." : "is no longer in the shop."}{" "}
              {u.reason === "out_of_stock" ? <Link href={`/piece/${u.piece}`}>See other sizes</Link> : null}
            </p>
            <button type="button" className={styles.remove} onClick={() => remove(u.variant)}>
              Remove<span className="visually-hidden"> {u.name ?? "it"}</span>
            </button>
          </li>
        ))}
      </ul>

      {lines.length ? (
        <aside className={styles.order} aria-label="Your order">
          {zones.length && !here ? (
            <fieldset className={styles.zones}>
              <legend>Where should it go?</legend>
              {zones.map((z) => (
                <label key={z.code} className={styles.zone}>
                  <input type="radio" name="zone" value={z.code} checked={zone === z.code} onChange={() => setZone(z.code)} />
                  <span>
                    <b>{z.label}</b>
                    <span className={styles.small}>
                      {z.eta} · {z.cod ? "cash on delivery" : "pay before delivery"}
                    </span>
                  </span>
                  <span className={styles.fee}>{feeText(z)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}

          <div className={styles.sum} aria-live="polite" aria-busy={pricing}>
            {delivery ? (
              <p className={styles.small}>
                {formatNPR(answer.summary.total)} and {formatNPR(delivery.fee)} delivery
              </p>
            ) : null}
            <p data-pricing={pricing ? "" : undefined}>
              Total <strong>{formatNPR(delivery?.grandTotal ?? answer.summary.total)}</strong>{" "}
              {taxLabel(vat) ? <span className="mono">{taxLabel(vat)}</span> : null}
            </p>
            {delivery ? null : <p className={styles.small}>{here ? "Delivery is added at checkout, by area." : "Delivery is added by area."}</p>}
          </div>

          {!open ? (
            <p>The shop isn’t taking online orders just now. Your bag will be here when it is.</p>
          ) : here || chat || send ? (
            <>
              <div className={styles.go}>
                {here ? (
                  <Link className={styles.send} href="/checkout">
                    Checkout
                  </Link>
                ) : null}
                {chat ? (
                  <a
                    className={here ? styles.second : styles.send}
                    href={chat}
                    rel="noopener"
                    onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}
                  >
                    {here ? "Or copy the bag and open Viber" : "Copy the bag and open Viber"}
                  </a>
                ) : (
                  <a className={here ? styles.second : styles.send} href={send ?? undefined} rel="noopener">
                    {here ? "Or send the bag on WhatsApp" : "Send the bag on WhatsApp"}
                  </a>
                )}
              </div>
              {chat ? (
                <p className={styles.small} aria-live="polite">
                  {copied ? "Copied: paste it into the chat." : "This copies your list, ready to paste into the chat."}
                </p>
              ) : null}
              <ol className={styles.steps}>
                {here ? (
                  <>
                    <li>Tell us where it goes. We email you a code to confirm it’s you.</li>
                    <li>The shop calls to confirm it.</li>
                    <li>
                      {zones.every((z) => z.cod)
                        ? "You pay in cash when it arrives."
                        : "You pay when it arrives, or before it is sent: it depends on the area."}
                    </li>
                  </>
                ) : (
                  <>
                <li>The list is written for you. Add your name and address, then send.</li>
                <li>The shop checks the pieces and confirms the total.</li>
                <li>{delivery ? (delivery.cod ? "You pay in cash when it arrives." : "You pay first, then it is sent.") : "You pay only after the shop confirms."}</li>
                  </>
                )}
              </ol>
            </>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}
