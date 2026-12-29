import { PiecePhoto } from "@/components/patterns/PieceName";
import type { Colours } from "@/types/website";
import { formatMoney, resolveMediaUrl } from "@/utils/format";

/** A product page of this shop on a phone, in the colours being chosen. The photo is never tinted. */
export function ShopPreview({ colours: c, name, nameNe, piece, footLine }: { colours: Colours; name: string; nameNe: string; piece?: { name: string; price: string | null; photo: string | null }; footLine: string }) {
  return (
    <div role="img" aria-label="How a product page looks in these colors" className="mx-auto w-full max-w-[17.5rem] overflow-hidden rounded-[1.75rem] border-[6px] border-slate-900 shadow-pop dark:border-slate-300" style={{ background: c.ground, color: c.ink }}>
      <div className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
        <span className="wide truncate text-sm font-semibold">{name}</span>
        {nameNe && (
          <span lang="ne" className="shrink-0 text-[13px]">
            {nameNe}
          </span>
        )}
      </div>
      <div className="flex h-64 items-center justify-center px-6 py-2">
        {piece?.photo ? <img src={resolveMediaUrl(piece.photo)} alt="" className="max-h-full max-w-full object-contain" /> : <PiecePhoto name={piece?.name ?? name} className="h-48 w-36" />}
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <div>
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            <span className="h-2 w-2 shrink-0" style={{ background: c.earth }} />
            <span className="truncate">{piece?.name ?? "Your first piece"}</span>
          </p>
          <p className="mt-0.5 text-sm">{formatMoney(piece?.price ?? "4850")}</p>
        </div>
        <div className="flex gap-1.5 text-[13px]">
          {["S", "M", "L", "XL"].map((size, i) => (
            <span key={size} className="flex h-8 flex-1 items-center justify-center border" style={i === 1 ? { background: c.ink, color: c.ground, borderColor: c.ink } : { borderColor: `color-mix(in srgb, ${c.ink} 28%, transparent)` }}>
              {size}
            </span>
          ))}
        </div>
        <span className="flex h-10 items-center justify-center text-sm font-semibold" style={{ background: c.stone, color: c.ground }}>
          Add to Bag
        </span>
      </div>
      <p className="truncate px-4 py-3 text-[13px]" style={{ background: c.ink, color: c.ground }}>
        {footLine || name}
      </p>
    </div>
  );
}
