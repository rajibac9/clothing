/**
 * The clock-true status line. Every variant is in the HTML; the pre-paint
 * clock script (lib/clock-script.js) sets html[data-shop], [data-opens],
 * --until and --opens, and base.css shows the true variant. Without JS only
 * the "nojs" line shows, which never claims the shop is open.
 */

/**
 * @param {{ location: import("@/worlds/schema.js").Location, className?: string }} props
 */
export function ShopStatus({ location, className = "" }) {
  const where = location.frontage === "shutter" ? "" : ` · ${location.landmark ?? location.name}`;
  return (
    <p className={`mono ${className}`}>
      <span data-when="open">
        Open now · until <span className="clock-until" /> · orders any time{where}
      </span>
      <span data-when="closed-later">
        Orders any time · shop opens <span className="clock-opens" />{where}
      </span>
      <span data-when="closed">Orders any time · shop closed now{where}</span>
      <span data-when="nojs">Orders any time · shop hours below{where}</span>
    </p>
  );
}
