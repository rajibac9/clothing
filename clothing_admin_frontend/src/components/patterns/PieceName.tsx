import { resolveMediaUrl } from "@/utils/format";
import { cn } from "@/utils/cn";

/** A photo to know it by, or its first letter while it has none. */
export function PiecePhoto({ name, image, className }: { name: string; image?: string | null; className?: string }) {
  const box = cn("h-12 w-10 shrink-0 rounded-md bg-slate-100", className);
  if (image) return <img src={resolveMediaUrl(image)} alt="" loading="lazy" className={cn(box, "object-cover")} />;
  return (
    <span aria-hidden className={cn(box, "wide flex items-center justify-center text-base font-semibold text-slate-400")}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** One piece in a list: the photo, its name, and which size and color. */
export function PieceName({ name, options, sku, image }: { name?: string | null; options?: string; sku?: string; image?: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PiecePhoto name={name || "?"} image={image} />
      <div className="min-w-0">
        <p className="font-medium text-slate-900">{name || "A deleted product"}</p>
        <p className="text-[13px] text-slate-500">{[options, sku].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
}
