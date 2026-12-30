/**
 * A shop's logo mark, in the colour of the text beside it (ADR 0043). It is the shop's
 * own data: one SVG path on a 64 x 64 board. A shop without one shows its name alone.
 */

/** @param {{ path?: string | null, className?: string }} props */
export function Mark({ path, className }) {
  if (!path) return null;
  return (
    <svg className={className} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" focusable="false" data-mark>
      <path fillRule="evenodd" d={path} />
    </svg>
  );
}
