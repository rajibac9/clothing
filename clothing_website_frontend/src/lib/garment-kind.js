/**
 * What a piece is. The owner may say so (`Product.metadata.storefront.kind`);
 * otherwise it is read from the piece's name, then from its category's name.
 * Any store gets sensible rails with no setup; an unknown piece hangs with the
 * shirts.
 */

export const SHAPES = /** @type {const} */ ([
  "tee", "polo", "shirt", "knit", "hoodie", "jacket", "trucker", "biker", "puffer", "blazer", "coat", "trousers", "shorts",
  "dress", "jumpsuit", "skirt", "kurta", "drape", "accessory",
]);

/** @typedef {typeof SHAPES[number]} Shape */

/** First match wins, so the narrower words come first. @type {[RegExp, Shape][]} */
const RULES = [
  // the last word says what it is: a leather belt is not a biker jacket
  [/\b(?:shoes?|sneakers?|trainers?|boots?|sandals?|slippers?|heels?|loafers?|flats|bags?|totes?|clutch|belts?|caps?|hats?|beanies?|gloves?|socks|wallets?|watch(?:es)?|earrings?|necklaces?|bracelets?|sunglasses)$/i, "accessory"],
  [/sari|saree|shawl|scarf|dupatta/i, "drape"],
  [/kurt[ai]|sherwani|daura|ethnic/i, "kurta"],
  [/jumpsuit|playsuit/i, "jumpsuit"],
  [/dress|gown/i, "dress"],
  [/skirt|lehenga/i, "skirt"],
  [/hoodie/i, "hoodie"],
  [/sweat|knit|sweater|jumper|cardigan/i, "knit"],
  [/overcoat|\bcoat|trench|parka/i, "coat"],
  [/\bsuit\b|blazer/i, "blazer"],
  [/overshirt|shirt|blouse/i, "shirt"],
  [/puffer|down jacket/i, "puffer"],
  [/biker|leather/i, "biker"],
  [/denim jacket|trucker/i, "trucker"],
  [/jacket|bomber|track/i, "jacket"],
  [/shorts/i, "shorts"],
  [/trouser|jeans|pants|cargo|chino|legging|bottoms/i, "trousers"],
  [/polo/i, "polo"],
  [/tees?\b|\bt-?shirt|\btank\b|\btops?\b|set\b/i, "tee"],
  [/shoe|sneaker|\bboots?\b|sandal|footwear|\bbags?\b|\btote\b|\bbelt\b|jewel|accessor/i, "accessory"],
];

/** @param {unknown} v @returns {v is Shape} */
export const isShape = (v) => SHAPES.includes(/** @type {any} */ (v));

/**
 * The kind a piece of text names, or null when it names none.
 * @param {string} text
 * @returns {Shape | null}
 */
function named(text) {
  if (/\bt-?shirt/i.test(text)) return "tee";
  return RULES.find(([re]) => re.test(text))?.[1] ?? null;
}

/**
 * @param {string} name piece name
 * @param {{ kind?: string | null, category?: string | null }} [more] the owner's own word for it, and its category's name
 * @returns {Shape}
 */
export function garmentShape(name, { kind = null, category = null } = {}) {
  if (isShape(kind)) return kind;
  // "Jackets & Blazers" is read a part at a time: the first part names the shelf
  const shelf = (category ?? "").split(/[&,/]|\band\b/i).map(named).find(Boolean);
  return named(name) ?? shelf ?? "shirt";
}
