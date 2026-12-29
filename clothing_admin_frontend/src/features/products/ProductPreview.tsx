import { ImagePlus } from "lucide-react";

import { formatMoney, resolveMediaUrl } from "@/utils/format";

interface ProductPreviewProps {
  name: string;
  line: string;
  photo: string | null;
  selling: number;
  was: number;
  cost: number;
  vatIncluded: boolean;
}

/** What the shopper will see, while it is being written, and what the shop earns by it. */
export function ProductPreview({ name, line, photo, selling, was, cost, vatIncluded }: ProductPreviewProps) {
  const off = was > selling && selling > 0 ? Math.round(((was - selling) / was) * 100) : 0;
  const keeps = selling > 0 && cost > 0 ? selling - cost : null;

  return (
    <aside aria-label="How it looks" className="flex flex-col gap-4 lg:sticky lg:top-6">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="relative aspect-[4/5] bg-slate-100">
          {photo ? (
            <img src={resolveMediaUrl(photo)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500">
              <ImagePlus aria-hidden className="h-8 w-8" strokeWidth={1.25} />
              <p className="text-[13px]">The first photo goes here</p>
            </div>
          )}
          {off > 0 && <span className="absolute top-3 left-3 rounded-md bg-surface px-2 py-1 text-[13px] font-semibold text-slate-900 shadow-card">{off}% off</span>}
        </div>
        <div className="px-4 py-4">
          <p className={name ? "font-semibold break-words text-slate-900" : "font-semibold text-slate-500"}>{name || "Its name"}</p>
          {line && <p className="mt-0.5 text-[13px] leading-snug text-slate-500">{line}</p>}
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span className={selling > 0 ? "wide text-xl font-semibold text-slate-900" : "wide text-xl font-semibold text-slate-500"}>{formatMoney(selling)}</span>
            {off > 0 && <s className="text-sm text-slate-500">{formatMoney(was)}</s>}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{vatIncluded ? "VAT is in the price" : "VAT is added at checkout"}</p>
        </div>
      </div>

      {keeps !== null && (
        <p role="status" className="flex items-baseline justify-between gap-3 px-1 text-sm">
          <span className="text-slate-500">You keep on each one</span>
          <span className={keeps > 0 ? "font-semibold text-success-600" : "font-semibold text-danger-600"}>
            {formatMoney(keeps)} <span className="font-normal text-slate-500">({Math.round((keeps / selling) * 100)}%)</span>
          </span>
        </p>
      )}
    </aside>
  );
}
