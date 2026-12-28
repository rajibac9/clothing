/**
 * Shop hours and sky state in Asia/Kathmandu (UTC+05:45, no DST).
 *
 * The fixed offset is computed directly rather than through Intl time-zone
 * data, so the result is identical on every device and inside the ≤ 1 KB
 * pre-paint clock script (see clock-script.js, which mirrors this logic).
 */

/** Minutes east of UTC for Nepal. */
export const NPT_OFFSET_MIN = 345;

/** Week keys in JS `getUTCDay()` order. */
export const DAYS = /** @type {const} */ (["sun", "mon", "tue", "wed", "thu", "fri", "sat"]);

/** @typedef {typeof DAYS[number]} DayKey */
/** @typedef {[string, string]} Span "HH:MM" open and close, close > open, same day. */
/** @typedef {Record<DayKey, Span[]>} WeeklyHours Empty array = closed all day. */
/** @typedef {"predawn" | "day" | "evening" | "night"} Sky */

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Parse "HH:MM" to minutes after midnight.
 * @param {string} hhmm
 * @returns {number}
 */
export function toMinutes(hhmm) {
  const m = HHMM.exec(hhmm);
  if (!m) throw new TypeError(`Not an HH:MM time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Wall-clock day and minute in Kathmandu for an instant.
 * @param {Date} date
 * @returns {{ day: DayKey, minute: number }}
 */
export function kathmanduClock(date) {
  const local = new Date(date.getTime() + NPT_OFFSET_MIN * 60_000);
  return { day: DAYS[local.getUTCDay()], minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/**
 * Whether the shop is open at an instant.
 * @param {WeeklyHours} weekly
 * @param {Date} date
 * @returns {boolean}
 */
export function isOpenAt(weekly, date) {
  const { day, minute } = kathmanduClock(date);
  return (weekly[day] ?? []).some(([open, close]) => minute >= toMinutes(open) && minute < toMinutes(close));
}

/**
 * Kathmandu calendar date of an instant, "YYYY-MM-DD".
 * @param {Date} date
 * @returns {string}
 */
export function kathmanduDate(date) {
  return new Date(date.getTime() + NPT_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/**
 * Status line facts at an instant (mirrored by the clock script):
 * `until` = closing time of the span we are in; when closed, `opensLater` =
 * the earliest opening later today, else tomorrow's first opening (so 21:00
 * reads "shop opens 10:00"), else null. A date in `closedDates` (festival
 * closures, Kathmandu dates) is closed all day.
 * @param {WeeklyHours} weekly
 * @param {Date} date
 * @param {string[]} [closedDates]
 * @returns {{ open: boolean, until: string | null, opensLater: string | null }}
 */
export function todayStatus(weekly, date, closedDates = []) {
  const { day, minute } = kathmanduClock(date);
  let until = null;
  let opensLater = null;
  const spans = closedDates.includes(kathmanduDate(date)) ? [] : weekly[day] ?? [];
  for (const [open, close] of spans) {
    if (minute >= toMinutes(open) && minute < toMinutes(close)) until = close;
    else if (toMinutes(open) > minute && (opensLater === null || toMinutes(open) < toMinutes(opensLater))) opensLater = open;
  }
  if (until === null && opensLater === null) {
    const next = new Date(date.getTime() + 24 * 3600_000);
    const tomorrow = closedDates.includes(kathmanduDate(next)) ? [] : weekly[kathmanduClock(next).day] ?? [];
    const first = tomorrow.map((s) => s[0]).sort((x, y) => toMinutes(x) - toMinutes(y))[0];
    opensLater = first ?? null;
  }
  return { open: until !== null, until, opensLater: until === null ? opensLater : null };
}

/**
 * Next opening within the coming 7 days, or null if the shop never opens.
 * @param {WeeklyHours} weekly
 * @param {Date} date
 * @returns {{ day: DayKey, time: string, today: boolean } | null}
 */
export function nextOpening(weekly, date) {
  const { day, minute } = kathmanduClock(date);
  const start = DAYS.indexOf(day);
  for (let offset = 0; offset <= 7; offset++) {
    const key = DAYS[(start + offset) % 7];
    const spans = [...(weekly[key] ?? [])].sort((a, b) => toMinutes(a[0]) - toMinutes(b[0]));
    for (const [open] of spans) {
      if (offset > 0 || toMinutes(open) > minute) return { day: key, time: open, today: offset === 0 };
    }
  }
  return null;
}

/**
 * Sky state for exterior plates (BIBLE B §4): pre-dawn 05:00–06:15,
 * day 06:15–17:15, evening 17:15–18:30, night 18:30–05:00.
 * @param {Date} date
 * @returns {Sky}
 */
export function skyAt(date) {
  const { minute } = kathmanduClock(date);
  if (minute >= 300 && minute < 375) return "predawn";
  if (minute >= 375 && minute < 1035) return "day";
  if (minute >= 1035 && minute < 1110) return "evening";
  return "night";
}

const DAY_SHORT = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };

/**
 * One-line week, Nepal-style (the week starts on Sunday): consecutive days
 * with the same spans are grouped. "Sun–Fri 10:00–19:30 · Sat closed".
 * @param {WeeklyHours} weekly
 * @returns {string}
 */
export function summariseWeek(weekly) {
  const text = (/** @type {DayKey} */ d) =>
    (weekly[d] ?? []).length ? weekly[d].map(([a, b]) => `${a}–${b}`).join(", ") : "closed";
  /** @type {{ from: DayKey, to: DayKey, text: string }[]} */
  const groups = [];
  for (const day of DAYS) {
    const last = groups.at(-1);
    if (last && last.text === text(day)) last.to = day;
    else groups.push({ from: day, to: day, text: text(day) });
  }
  return groups
    .map((g) => `${g.from === g.to ? DAY_SHORT[g.from] : `${DAY_SHORT[g.from]}–${DAY_SHORT[g.to]}`} ${g.text}`)
    .join(" · ");
}

/**
 * The opening or closing time most open days share (first open / last close
 * of each day), for copy like "Shutter down at 19:30". Ties go to the later
 * time; null if the shop never opens.
 * @param {WeeklyHours} weekly
 * @param {"open" | "close"} edge
 * @returns {string | null}
 */
export function typicalTime(weekly, edge) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const day of DAYS) {
    const times = (weekly[day] ?? []).map((s) => (edge === "open" ? s[0] : s[1])).sort((a, b) => toMinutes(a) - toMinutes(b));
    if (!times.length) continue;
    const t = edge === "open" ? times[0] : times[times.length - 1];
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  let best = null;
  let bestN = 0;
  for (const [t, n] of counts) {
    if (n > bestN || (n === bestN && best !== null && toMinutes(t) > toMinutes(best))) [best, bestN] = [t, n];
  }
  return best;
}

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Most closures a shop may list (keeps the inline clock script small). */
export const MAX_CLOSURES = 10;

/**
 * @typedef {{ date: string, label: string }} Closure A whole-day closure, Kathmandu date.
 */

/**
 * Validate a list of festival / one-off closures.
 * @param {unknown} list
 * @returns {string[]}
 */
export function validateClosures(list) {
  if (!Array.isArray(list)) return ["must be a list of { date, label }"];
  const errors = [];
  if (list.length > MAX_CLOSURES) errors.push(`at most ${MAX_CLOSURES} closures`);
  const seen = new Set();
  list.forEach((c, i) => {
    if (!c || typeof c.date !== "string" || !ISO_DATE.test(c.date)) errors.push(`[${i}].date: YYYY-MM-DD`);
    else if (seen.has(c.date)) errors.push(`[${i}].date: duplicate ${c.date}`);
    else seen.add(c.date);
    if (!c || typeof c.label !== "string" || !c.label.trim() || c.label.length > 40) errors.push(`[${i}].label: 1–40 characters`);
  });
  return errors;
}

/**
 * Validate a weekly hours map. Returns readable errors (empty when valid).
 * @param {unknown} weekly
 * @returns {string[]}
 */
export function validateWeeklyHours(weekly) {
  if (!weekly || typeof weekly !== "object" || Array.isArray(weekly)) return ["must be an object keyed sun..sat"];
  const errors = [];
  const map = /** @type {Record<string, unknown>} */ (weekly);
  for (const key of Object.keys(map)) {
    if (!DAYS.includes(/** @type {DayKey} */ (key))) errors.push(`unknown day "${key}"`);
  }
  for (const day of DAYS) {
    const spans = map[day];
    if (!Array.isArray(spans)) {
      errors.push(`${day}: missing (use [] for closed)`);
      continue;
    }
    spans.forEach((span, i) => {
      if (!Array.isArray(span) || span.length !== 2 || !span.every((t) => typeof t === "string" && HHMM.test(t))) {
        errors.push(`${day}[${i}]: must be ["HH:MM","HH:MM"]`);
      } else if (toMinutes(span[1]) <= toMinutes(span[0])) {
        errors.push(`${day}[${i}]: close must be after open (overnight spans are not supported)`);
      }
    });
  }
  return errors;
}
