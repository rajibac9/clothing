# Design System (Phase 26)

Tailwind CSS 4 (`@tailwindcss/vite`, CSS-first config via `@theme` in
`src/styles/index.css` — no `tailwind.config.js` needed at this version).

## Tokens

Everything is in `src/styles/index.css`. The type is Anek (Latin and
Devanagari in one family); `.wide` is its wide cut, for page titles and
large figures only. `success`/`warning`/`danger`/`info` are for status,
`brand` for links and where you are, `primary` for the main button.
`utils/statusVariant.ts` maps each status of the backend to a `<Badge>`.

Two themes and two list densities come from the same tokens, chosen in
Settings, How it looks (`app/theme.ts`). So a page never writes
`bg-white` or `text-white`: cards are `bg-surface`, a window or menu above
them `bg-raised`, the menu's rail `bg-rail`, a field `bg-field`, text on a
solid colour `text-on-primary` or `text-on-fill`. White on a photo, or on a
price tag that is printed, stays white. Shadows: `shadow-card`,
`shadow-pop`, `shadow-btn`.

Every text field gets its look from one rule in `index.css`; the class
`bare` opts out.

## How a page is put together

- One main button. What is rare or cannot be undone goes in `MoreMenu`.
- A title belongs to what is under it: no line between them, no box in a
  box. Lists inside a card are divided by a hairline.
- A colour only when it means something, a figure's colour only when it is
  a problem. No coloured icon tiles.
- Nothing smaller than `text-xs`; small labels are 13px.
- Money and numbers are grouped in lakhs (`utils/format.ts`): Rs 12,34,567.

## Words

Sentence case everywhere ("New order", not "New Order"). Short words a
shop owner uses: piece, size and color, take from stock, still to pay.
Never a code, an id, a class name or a word like "variant", "matrix" or
"line item" on the screen, also not in a message the backend writes.

## The weave

Every shop has its own piece of Dhaka cloth, worked out from its name
(`components/shop/weave.ts`): `ShopMark` beside the name, `ShopLabel` on
the page that adds a shop, `ClothStack` beside the sign-in form.

## Components

`src/components/ui/`: `Button`, `Input`/`Textarea`/`Select` (label, hint
and mistake through one `FieldWrapper`), `PasswordInput`, `CountrySelect`,
`Switch`, `Card`, `Badge`, `StatusBadge`, `Modal`, `ConfirmDialog`,
`Dropdown`, `MoreMenu`, `RemoveButton`, `Tabs` (`inner` for a choice under
a choice), `Alert`, `ToastProvider`, `Skeleton`, `EmptyState`, `NoneYet`,
`Pagination`, `SearchInput`, and:

- `Figures`/`Figure`: figures that belong together, on one card.
- `Fact`: a small label with what is known under it.
- `SumRow`: one row of a bill, down to the total.
- `SaveBar`: comes up when something was changed, for a page of settings.

`src/components/patterns/`: `Panel` (a list with its add button),
`PieceName`/`PiecePhoto` and `PieceLines` (a piece is always its photo, its
name, and its size and color), `SearchPicker` and the pickers built on it
(a person never types an id), `PlacesTable`, `AddressesPanel`, `AddByName`.

`features/reports/shared/ReportTable.tsx` draws every report: sortable
columns, a bar beside the figure that matters, and no column that says
nothing.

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

A page must stay up when a question fails: `data?.results`, never
`data!.results`. If one breaks all the same, `RouteError` takes its place
and the menu stays.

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
