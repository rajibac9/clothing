"use client";

/**
 * Where it goes, in the courier's own areas (ADR 0036): type a few letters and
 * take a suggestion, or choose the district and then the area, which are
 * grouped by branch with what delivery there costs. Either way fills in the other.
 */

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { searchAreas } from "@/lib/area-search.js";
import { formatNPR } from "@/lib/npr.js";
import { Field } from "./Field.jsx";
import styles from "./CheckoutView.module.css";

/** @typedef {import("@/lib/area-search.js").Place} Place */

/**
 * @param {{ districts: import("@/lib/contracts.js").DeliveryDistrict[], place: Place | null, onPlace: (place: Place | null) => void, error?: string }} props
 */
export function AreaPicker({ districts, place, onPlace, error }) {
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [looking, setLooking] = useState(""); // a district chosen, its area not yet
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const words = useDeferredValue(typed);
  const found = useMemo(() => (open ? searchAreas(districts, words) : []), [open, districts, words]);
  const district = place?.district ?? districts.find((d) => d.name === looking) ?? null;
  const shown = open && typed.trim().length > 1;

  /** @param {Place} p */
  function take(p) {
    onPlace(p);
    setTyped("");
    setOpen(false);
  }

  /** @param {React.KeyboardEvent} e */
  function onKey(e) {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter") {
      e.preventDefault(); // never sends the form from here
      if (shown && found[active]) take(found[active]);
    }
    if (!shown || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    if (found.length) setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
  }

  return (
    <>
      <div className={styles.search} ref={box}>
        <Field name="find" label="Find your area" hint="Type your tole, town or chowk.">
          {(aria) => (
            <input
              id="co-find" type="text" value={typed} maxLength={60} placeholder="Baneshwor, Thamel, Halanchowk" autoComplete="off" spellCheck={false}
              role="combobox" aria-expanded={shown} aria-controls="co-found" aria-autocomplete="list" aria-activedescendant={shown && found[active] ? `co-found-${active}` : undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                setActive(0);
                setOpen(true);
              }}
              onFocus={() => {
                setOpen(true);
                // to the top on a phone, or its keyboard covers what is found
                if (matchMedia("(pointer: coarse)").matches) box.current?.scrollIntoView();
              }} onBlur={() => setOpen(false)} onKeyDown={onKey} {...aria}
            />
          )}
        </Field>
        <ul id="co-found" role="listbox" aria-label="Areas found" className={styles.found} hidden={!shown || !found.length}>
          {found.map((p, i) => (
            // the box keeps the focus: the mouse press must not take it, or the list is gone before the click
            <li key={`${p.branch.name}/${p.area[0]}`} id={`co-found-${i}`} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => take(p)}>
              <span>
                <b>{p.area[0]}</b>
                <span className={styles.small}>{[p.branch.label !== p.area[0] ? p.branch.label : null, p.district.name].filter(Boolean).join(", ")}</span>
              </span>
              <span>{formatNPR(p.branch.fee)}</span>
            </li>
          ))}
        </ul>
        <p className={styles.small} role="status">
          {shown && !found.length && words === typed ? "Nothing by that name. Choose your district below, then the area closest to you." : ""}
        </p>
      </div>

      <div className={styles.pair}>
        <Field name="district" label="District">
          {(aria) => (
            <select
              name="district" id="co-district" required value={district?.name ?? ""} {...aria}
              onChange={(e) => {
                setLooking(e.target.value);
                onPlace(null);
              }}
            >
              <option value="" disabled>
                Choose
              </option>
              {districts.map((d) => (
                <option key={d.name}>{d.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field name="area" label="Area" error={error}>
          {(aria) => (
            <select
              name="area" id="co-area" required disabled={!district} value={place ? `${place.branch.name}\n${place.area[0]}` : ""} {...aria}
              onChange={(e) => {
                const [name, label] = e.target.value.split("\n");
                const branch = district?.branches.find((b) => b.name === name);
                const area = branch?.areas.find((a) => a[0] === label);
                if (district && branch && area) onPlace({ district, branch, area });
              }}
            >
              <option value="" disabled>
                {district ? "Choose" : "Choose the district first"}
              </option>
              {district?.branches.map((b) => (
                <optgroup key={b.name} label={`${b.label}${b.town ? ` (${b.town})` : ""} · ${formatNPR(b.fee)}`}>
                  {b.areas.map((a) => (
                    <option key={a[0]} value={`${b.name}\n${a[0]}`}>
                      {a[0]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
      </div>
      {place ? (
        <p className={styles.small} role="status">
          Delivery to {place.area[0]}: {formatNPR(place.branch.fee)}, {place.district.eta}, {place.district.cod ? "cash on delivery" : "paid before it is sent"}.
        </p>
      ) : (
        <p className={styles.small}>Not listed? Choose the closest one, and write your own below.</p>
      )}
    </>
  );
}
