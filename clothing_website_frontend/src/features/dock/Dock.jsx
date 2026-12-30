/**
 * The dock: every buy control for one piece, in plain DOM (law 5).
 *
 * Phone: 182 px under the garment (DESIGN_SYSTEM §4, STORYBOARD B "phone dock"):
 * info 62 · price 24 · select 44 · act 44 · pad 8. Desktop: a side column.
 *
 * Works without JS: it is a GET form to wa.me. Each orderable size is a radio
 * named `text` whose value is the whole order message, so submitting opens
 * WhatsApp with the piece, colour, size and price filled in. With several
 * colours, CSS `:has()` shows the chosen colour's sizes. DockIsland adds
 * Add to Bag, live stock and validation messages after hydration. Where the
 * site sells (ADR 0035) it also reveals Buy now, and WhatsApp steps back to a
 * small button beside them.
 */

import Link from "next/link";
import { codNote, sellsOnSite } from "@/lib/delivery.js";
import { isOneSize, normaliseWhatsAppNumber, pieceMessage, waLink } from "@/lib/whatsapp.js";
import { Price } from "@/ui/Price.jsx";
import { WhatsAppLogo } from "@/ui/WhatsAppLogo.jsx";
import { viberHref } from "@/ui/hrefs.js";
import { DockIsland } from "./DockIsland.jsx";
import styles from "./Dock.module.css";

const STATUS_TEXT = /** @type {const} */ ({ in_stock: "in stock", low_stock: "few left", out_of_stock: "gone" });

/**
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, world: import("@/worlds/schema.js").World,
 *           host: string, indexLabel?: string | null, linkName?: boolean }} props
 */
export function Dock({ piece, world, host, indexLabel = null, linkName = true }) {
  const number = /** @type {string} */ (normaliseWhatsAppNumber(world.contact.whatsapp));
  const url = `https://${host}/piece/${piece.slug}`;
  const viber = world.contact.orderChannel === "viber" ? viberHref(world.contact.viber) : null;
  const value = [piece.notes.fabric?.composition, piece.notes.fabric?.origin].filter(Boolean).join(" · ");
  const sizeLabel = (/** @type {string | null} */ code) => piece.sizes.find((s) => s.code === code)?.label ?? code ?? "";
  const colourName = (/** @type {string | null} */ code) => piece.colours.find((c) => c.code === code)?.name ?? null;
  const orderable = (/** @type {import("@/lib/contracts.js").VariantDTO} */ v) => v.status !== "out_of_stock" || piece.preorder;

  // One size group per colour (a piece with no colour axis is one group).
  const colourCodes = piece.colours.length ? piece.colours.map((c) => c.code) : [null];
  const groups = colourCodes
    .map((code) => ({ code, variants: piece.variants.filter((v) => (code === null ? true : v.colour === code)) }))
    .filter((g) => g.variants.length > 0);
  const anyOrderable = piece.variants.some(orderable);
  const only = piece.variants.length === 1 && orderable(piece.variants[0]) ? piece.variants[0].id : null;
  // the owner's own switch in the ERP (E-commerce → enabled): off = look, but ask before buying
  const paused = !world.commerce.enabled;
  const sells = sellsOnSite(world) && anyOrderable;
  const ask = paused ? waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, can I buy ${piece.name}? ${url}`) : null;
  const restock = anyOrderable ? null : waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, will ${piece.name} come back? ${url}`);

  const Name = linkName ? "p" : "h1"; // on its own page the piece is the heading
  return (
    <form
      className={styles.dock}
      action={`https://wa.me/${number}`}
      method="get"
      aria-label={`Buy ${piece.name}`}
      data-piece={piece.slug}
      data-preorder={piece.preorder ? "" : undefined}
    >
      <div className={styles.info} data-part="info">
        <Name className={styles.name} aria-label={piece.nameNe ? `${piece.name}, ${piece.nameNe}` : undefined}>
          {linkName ? <Link href={`/piece/${piece.slug}`}>{piece.name}</Link> : piece.name}
        </Name>
        {value ? <p className={`mono ${styles.value}`}>{value}</p> : null}
        {indexLabel ? <span className={`mono ${styles.index}`}>{indexLabel}</span> : null}
      </div>

      <p className={styles.priceRow} data-part="price">
        <Price amount={piece.price} compareAt={piece.compareAt} note={codNote(world.delivery?.zones)} vat={world.commerce.vat} />
        <span className={`mono ${styles.note}`} data-stock-note aria-live="polite" />
      </p>

      <div className={styles.select} data-part="select">
        {groups.length > 1 ? (
          <fieldset className={styles.colours}>
            <legend className="visually-hidden">Colour</legend>
            {groups.map((g, gi) => {
              const c = piece.colours.find((x) => x.code === g.code);
              return (
                <label key={g.code} className={styles.swatch} title={c?.name}>
                  <input
                    type="radio"
                    name={`colour-${piece.id}`}
                    form={`colour-${piece.id}`}
                    data-ci={gi}
                    defaultChecked={gi === 0}
                    aria-label={c?.name ?? String(g.code)}
                  />
                  <span style={c?.hex ? /** @type {any} */ ({ "--swatch": c.hex }) : undefined} data-nohex={c?.hex ? undefined : ""}>
                    {c?.hex ? null : (c?.name ?? "").slice(0, 2)}
                  </span>
                </label>
              );
            })}
          </fieldset>
        ) : null}
        {groups.map((g, gi) => (
          <fieldset key={g.code ?? "all"} className={styles.sizes} data-gi={gi}>
            <legend className="visually-hidden">Size{groups.length > 1 ? `, ${colourName(g.code)}` : ""}</legend>
            {g.variants.map((v) => {
              const size = sizeLabel(v.size);
              const ok = orderable(v);
              const message = pieceMessage({
                brand: world.brand.name,
                line: { name: piece.name, size: v.size ? size : null, colour: colourName(v.colour), price: v.price, sku: v.sku, url },
              });
              return (
                <label key={v.id} className={styles.pill} data-status={v.status}>
                  <input
                    type="radio"
                    name="text"
                    value={message}
                    required={ok}
                    disabled={!ok}
                    defaultChecked={v.id === only}
                    data-variant={v.id}
                    data-size={isOneSize(size) ? "" : size}
                    data-available={v.available}
                  />
                  <span>
                    {size || "One"}
                    <span className="visually-hidden" data-status-text>
                      {`, ${v.status === "out_of_stock" && piece.preorder ? "made to order" : STATUS_TEXT[v.status]}`}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>

      <div className={styles.act} data-part="act">
        {paused ? null : (
          <button type="button" className={styles.secondary} data-add hidden>
            Add to Bag
          </button>
        )}
        {sells ? (
          <button type="button" className={styles.primary} data-buy hidden>
            Buy now
          </button>
        ) : null}
        {paused ? (
          <a className={styles.primary} href={ask ?? undefined} rel="noopener">
            Ask the shop on WhatsApp
          </a>
        ) : !anyOrderable ? (
          restock ? (
            <a className={styles.primary} href={restock} rel="noopener">
              Gone · ask on WhatsApp
            </a>
          ) : null
        ) : viber ? (
          <a className={`${styles.primary} ${styles.chat}`} href={viber} rel="noopener" title="Order on Viber" data-viber>
            <ChatIcon />
            <span>Order on Viber</span>
          </a>
        ) : (
          <button type="submit" className={`${styles.primary} ${styles.chat}`} title="Order on WhatsApp">
            <WhatsAppLogo />
            <span>Order on WhatsApp</span>
          </button>
        )}
      </div>
      <DockIsland />
    </form>
  );
}

/** A speech bubble with a phone in it: seen only once Viber is the small button. */
function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3 21 1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  );
}
