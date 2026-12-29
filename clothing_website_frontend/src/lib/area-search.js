/** Finding a delivery area by what a shopper types: "baneshwor", "lakeside pokhara". */

/** @typedef {import("./contracts.js").DeliveryDistrict} DeliveryDistrict */
/** @typedef {import("./contracts.js").DeliveryBranch} DeliveryBranch */
/** @typedef {{ district: DeliveryDistrict, branch: DeliveryBranch, area: import("./contracts.js").Area }} Place */

/** Nepali names are spelled loosely in English: Baneshwor, Baneswar, Baneshwar. @param {string} s */
export const sound = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v").replace(/o/g, "a").replace(/([^ ])h/g, "$1").replace(/(.)\1+/g, "$1");

/** Only the consonants, for a word spelled further off: Baneshowr. @param {string} s */
const bones = (s) => sound(s).replace(/(?<=[a-z])[aeiou]/g, "");

/**
 * The best places for these words, best first. Every word must be found: in the
 * area's name for a good match, or in its branch or district.
 * @param {DeliveryDistrict[]} districts
 * @param {string} typed
 * @param {number} [limit]
 * @returns {Place[]}
 */
export function searchAreas(districts, typed, limit = 8) {
  const close = search(districts, typed, limit, sound);
  return close.length ? close : search(districts, typed, limit, bones);
}

/** @param {DeliveryDistrict[]} districts @param {string} typed @param {number} limit @param {(s: string) => string} key @returns {Place[]} */
function search(districts, typed, limit, key) {
  const words = key(typed).split(" ").filter(Boolean);
  if (words.join("").length < (key === bones ? 3 : 2)) return [];
  /** @type {{ score: number, place: Place }[]} */
  const hits = [];
  for (const district of districts) {
    for (const branch of district.branches) {
      const around = ` ${key(`${branch.label} ${branch.town} ${district.name}`)}`;
      for (const area of branch.areas) {
        const name = ` ${key(area[0])}`;
        let score = 0;
        for (const w of words) {
          const here = name.startsWith(` ${w}`) ? 4 : name.includes(` ${w}`) ? 3 : name.includes(w) ? 1 : around.includes(` ${w}`) ? 0.5 : -1;
          if (here < 0) {
            score = -1;
            break;
          }
          score += here;
        }
        if (score > 0.5 * words.length) hits.push({ score: score - name.length / 100, place: { district, branch, area } });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map((h) => h.place);
}
