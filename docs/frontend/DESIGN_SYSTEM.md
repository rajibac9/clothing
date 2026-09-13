# Design System (Phase 26)

Tailwind CSS 4 (`@tailwindcss/vite`, CSS-first config via `@theme` in
`src/styles/index.css` — no `tailwind.config.js` needed at this version).

## Tokens

Semantic status colors only (spec section 55) —
`success`/`warning`/`danger`/`info`, plus a `brand` scale for primary
actions. No page invents its own color; `utils/statusVariant.ts` maps
every domain status string (`draft`, `pending`, `completed`,
`cancelled`, ...) this project's backends actually use to one of the
five `<Badge>` variants.

## Components (`src/components/ui/`)

`Button`, `Input`/`Textarea`/`Select` (all via one `FieldWrapper` for
consistent label/hint/error rendering), `Card`, `Badge`, `Modal`,
`ConfirmDialog`, `Dropdown`, `Tabs`, `Alert`, `Toast`/`ToastProvider`,
`Skeleton`/`TableSkeleton`, `EmptyState`, `Pagination`, `SearchInput`,
`Switch`, `StatCard`. Every feature page composes these rather than
hand-rolling its own button or modal.

## Tables (`src/components/tables/DataTable.tsx`)

The one list-table implementation: search/sort/pagination wiring,
loading (skeleton rows), empty (with a named next action, spec section
46), and error states all live here once. `ResourceListPage` and
`CatalogListPage` (`src/components/patterns/`) are the two higher-level
page shapes built on top of it — most list pages in this app are one of
these two plus a `columns` array.

## States, everywhere

Every data-driven view goes through the same four states: loading
(skeleton, never a frozen screen), empty (names the next action), error
(a friendly message via `utils/apiError.ts`, never a raw stack trace),
and success. This is enforced structurally by `DataTable`/
`ResourceListPage` rather than left to each page to remember.

## Accessibility

Visible focus rings (`:focus-visible` in `styles/index.css`), semantic
`<table>`/`<nav>`/`<dialog role="dialog">` markup, `aria-label` on
icon-only buttons, `role="alert"`/`role="status"` on error text and
toasts. Not a full WCAG audit — the basics spec section 53 asks for.

## Responsive

Desktop/tablet-first (spec section 52's own priority for the main ERP
experience); the sidebar collapses to a drawer below `md`, wide tables
scroll inside their own container rather than the page body, and POS
retains a usable two-column layout down to tablet width.
