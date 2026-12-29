/** The top bar and the keyboard open the same palette, through this event. */
export const COMMAND_PALETTE_OPEN_EVENT = "command-palette:open";

export const openCommandPalette = () => window.dispatchEvent(new Event(COMMAND_PALETTE_OPEN_EVENT));

export const COMMAND_KEY = typeof navigator !== "undefined" && /mac/i.test(navigator.platform) ? "⌘" : "Ctrl";

/** A single letter is a shortcut only while nobody is typing. */
export function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}
