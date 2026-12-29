import { Link } from "react-router-dom";

import { PiecePhoto } from "@/components/patterns/PieceName";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { NoneYet } from "@/components/ui/NoneYet";
import { formatMoney } from "@/utils/format";
import type { WebsiteTabProps } from "./types";

export function ProductsTab({ saved }: Pick<WebsiteTabProps, "saved">) {
  const { hidden, pieces } = saved;
  return (
    <>
      {hidden.length > 0 && (
        <Card>
          <CardHeader title={`${hidden.length} not on the website`} description="Open one and use its Website tab to show it." />
          <ul className="divide-y divide-slate-100 pb-2">
            {hidden.map((h) => (
              <li key={h.id} className="px-4 py-2.5 text-sm sm:px-5">
                <Link to={`/app/products/${h.id}`} className="font-medium text-slate-900 hover:underline">
                  {h.name}
                </Link>
                <p className="text-[13px] text-slate-500">{h.reason}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader title={`${pieces.length} on the website`} />
        {pieces.length === 0 ? (
          <NoneYet>Nothing yet.</NoneYet>
        ) : (
          <CardBody>
            <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 xl:grid-cols-8">
              {pieces.map((p) => (
                <li key={p.id} className="min-w-0">
                  <Link to={`/app/products/${p.id}`} className="group block text-[13px]">
                    <PiecePhoto name={p.name} image={p.photo} className="mb-2 aspect-[4/5] h-auto w-full rounded-lg object-contain p-1.5" />
                    <span className="block truncate font-medium text-slate-900 group-hover:underline">{p.name}</span>
                    {p.price && <span className="block text-slate-500">{formatMoney(p.price)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </CardBody>
        )}
      </Card>
    </>
  );
}
