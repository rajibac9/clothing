/**
 * The ≤ 1 KB pre-paint clock script (BIBLE B §4).
 *
 * Runs inline in <head> before first paint, reads the device clock in
 * Kathmandu and the inlined weekly hours, and sets
 * `<html data-shop="open|closed" data-sky="predawn|day|evening|night" data-day="0…6">` (0 = Sunday),
 * plus `--until: "19:30"` when open, or `data-opens` + `--opens: "10:00"`
 * when the shop opens later today or tomorrow (CSS shows them via
 * `content: var(--…)`), so 21:00 reads "orders any time · shop opens 10:00".
 * Both status variants are already in the DOM; CSS shows the true one, so a
 * cached page never claims "open now" and nothing waits for hydration.
 *
 * The logic mirrors hours.js (`todayStatus`, `skyAt`); tests/unit/clock-script.test.js
 * checks the two agree minute by minute across a week.
 */

import { DAYS, toMinutes } from "./hours.js";

/** Hard size limit for the inlined script, in bytes. */
export const CLOCK_SCRIPT_MAX_BYTES = 1024;

// Times arrive as minutes after midnight (shorter than "HH:MM"); g() formats
// them back. Spans arrive sorted by opening time. Closures arrive as day
// numbers since 1970-01-01 (Kathmandu dates), compared with d/864e5|0.
const BODY =
  '(function(h,c){try{var d=new Date(Date.now()+207e5),m=d.getUTCHours()*60+d.getUTCMinutes(),' +
  'g=function(x){return("0"+(x/60|0)).slice(-2)+":"+("0"+x%60).slice(-2)},' +
  'f=function(){return c.indexOf(d/864e5|0)<0?h[d.getUTCDay()]:[]},' +
  'p=f(),e=document.documentElement,s=e.style,o,n,i=0;' +
  'e.dataset.day=d.getUTCDay();' +
  'for(;i<p.length;i++){var a=p[i][0];if(m>=a&&m<p[i][1])o=p[i][1];else if(a>m&&n==null)n=a}' +
  'if(!o&&n==null){d.setUTCDate(d.getUTCDate()+1);p=f();if(p[0])n=p[0][0]}' +
  'e.dataset.shop=o?"open":"closed";' +
  'if(o)s.setProperty("--until",\'"\'+g(o)+\'"\');' +
  'else if(n!=null){e.dataset.opens="";s.setProperty("--opens",\'"\'+g(n)+\'"\')}' +
  'e.dataset.sky=m>=300&&m<375?"predawn":m>=375&&m<1035?"day":m>=1035&&m<1110?"evening":"night"}catch(x){}})';

/**
 * Build the inline script for one shop's weekly hours.
 * `207e5` ms = 345 min = UTC+05:45.
 * @param {import("./hours.js").WeeklyHours} weekly Validated hours.
 * @param {string[]} [closedDates] Kathmandu dates the shop is shut all day
 *   (festivals), from `upcomingClosedDates()`.
 * @returns {string}
 * @throws {RangeError} When the result would exceed CLOCK_SCRIPT_MAX_BYTES.
 */
export function clockScript(weekly, closedDates = []) {
  // Escape "<" so data can never close the <script> element.
  // Days as an array in getUTCDay() order (shorter than keys). A day that is
  // not an array becomes null, so the script throws, is caught, and sets
  // nothing: the page then shows the no-JS line, never a wrong status.
  const days = DAYS.map((d) => {
    const spans = /** @type {any} */ (weekly)?.[d];
    if (!Array.isArray(spans)) return null;
    try {
      return spans.map(([a, b]) => [toMinutes(a), toMinutes(b)]).sort((x, y) => x[0] - y[0]);
    } catch {
      return null; // not "HH:MM": the script throws on this day and sets nothing
    }
  });
  const dates = closedDates
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .map((d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5);
  const data = `${JSON.stringify(days)},${JSON.stringify(dates)}`.replace(/</g, "\\u003c");
  const source = `${BODY}(${data})`;
  const bytes = new TextEncoder().encode(source).length;
  if (bytes > CLOCK_SCRIPT_MAX_BYTES) {
    throw new RangeError(`clock script is ${bytes} bytes (limit ${CLOCK_SCRIPT_MAX_BYTES})`);
  }
  return source;
}
