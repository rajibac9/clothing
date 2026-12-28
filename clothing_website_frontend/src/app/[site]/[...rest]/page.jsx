/**
 * A path below a real room that isn't there (/visit/x), inside the store's own
 * layout. Rendered as a page rather than through notFound(), which would leave
 * it blank until JavaScript runs. Any other unknown path never gets here: the
 * proxy sends it to global-not-found.jsx.
 */

import StoreNotFound from "../not-found.jsx";

export const metadata = { title: "Not found", robots: { index: false } };

export default function UnknownPath() {
  return <StoreNotFound />;
}
