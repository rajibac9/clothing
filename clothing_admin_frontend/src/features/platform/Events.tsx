import { Link } from "react-router-dom";

import { ShopMark } from "@/components/shop/ShopMark";
import { CardBody } from "@/components/ui/Card";
import type { PlatformEvent } from "@/types/platform";
import { formatDateTime, formatRelative } from "@/utils/format";

/** Who of us did what, newest first. */
export function Events({ events, withShop }: { events: PlatformEvent[]; withShop?: boolean }) {
  if (!events.length) return <CardBody className="text-sm text-slate-500">Nothing yet.</CardBody>;
  return (
    <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
      {events.map((e) => (
        <li key={e.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
          {withShop && <ShopMark name={e.shop_name} className="h-8 w-8 rounded-lg" />}
          <span className="min-w-0 flex-1 text-slate-600">
            {withShop && (
              <>
                <Link to={`/platform/shops/${e.shop}`} className="font-medium text-slate-900 hover:text-brand-600 hover:underline">
                  {e.shop_name}
                </Link>
                {": "}
              </>
            )}
            {e.who} <span className="lowercase">{e.what[0]}</span>
            {e.what.slice(1)}
            {e.note && <span className="block text-[13px] break-words text-slate-500">{e.note}</span>}
          </span>
          <time dateTime={e.at} title={formatDateTime(e.at)} className="shrink-0 text-slate-500">
            {formatRelative(e.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
