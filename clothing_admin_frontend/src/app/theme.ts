/** How this person likes to see the app: "My Preferences". The server keeps it;
 * the browser remembers it so that the first paint is already right. */
export interface Look {
  theme: string;
  table_density: string;
}

const KEY = "erp.look";
const dark = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
let look: Look = { theme: "system", table_density: "comfortable" };

function paint() {
  const root = document.documentElement;
  root.dataset.theme = look.theme === "dark" || (look.theme === "system" && dark?.matches) ? "dark" : "light";
  root.dataset.density = look.table_density;
}

export const currentLook = (): Look => look;

export function applyLook(next: Partial<Look>): void {
  look = { theme: next.theme ?? look.theme, table_density: next.table_density ?? look.table_density };
  localStorage.setItem(KEY, JSON.stringify(look));
  paint();
}

/** Before the first render. */
export function startLook(): void {
  try {
    look = { ...look, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    // Something else wrote there: the defaults are fine.
  }
  dark?.addEventListener("change", paint);
  paint();
}
