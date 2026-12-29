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

Two themes and two list densities come from the same tokens, set by the
person in Settings, My Preferences (`app/theme.ts`). So a page never
writes `bg-white` or `text-white`: cards and inputs are `bg-surface`,
text on a solid colour is `text-on-fill`, the shade behind a dialog is
`bg-scrim`. White on a photo stays white.

One accent colour, for the main action and for where you are. A status
has a colour only when it means something; a figure only when it is a
problem. No capitals, no coloured icon tiles, no box inside a box.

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

**"Nothing here" may only be said once the server has said so.** Outside
those lists write `<NoneYet>No branches yet.</NoneYet>`, never a bare
`<p>`. `useQueryTrouble` knows which questions of the page failed or are
still open: `NoneYet`, `FullPageSpinner` and the notice above every page
(`LoadTrouble`, with Try again) all read it. An edit form waits for its
record (`if (isEdit && !record)`): an empty form, saved, wipes it.

A bin is a `RemoveButton`: it asks first. Removing usually only marks a
row, so lists and dropdowns go through `stillUsed()`.

## Lists remember

Search, filters, tab, order and page live in the address (`useListState`,
`useUrlState`), so Back, reload and a shared link all return to them.

## Finding things

`app/config/navigation.ts` is the whole menu, `app/config/actions.ts` the
New menu; the search box (Ctrl+K or /) reads both, plus the records.

## Accessibility

Visible focus rings (`:focus-visible` in `styles/index.css`), semantic
`<table>`/`<nav>`/`<dialog role="dialog">` markup, `aria-label` on
every icon-only button, `role="alert"`/`role="status"` on error text and
toasts. Checked with axe on 44 pages, light, dark and phone width; a
machine check, not a full WCAG audit.

## Responsive

Desktop/tablet-first (spec section 52's own priority for the main ERP
experience); the sidebar collapses to a drawer below `md`, a list's
rows become cards on a phone and small tables scroll inside their own box, and POS
retains a usable two-column layout down to tablet width.
