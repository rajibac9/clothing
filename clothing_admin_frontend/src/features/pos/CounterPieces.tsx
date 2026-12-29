import { useMutation, useQuery } from "@tanstack/react-query";
import { ScanBarcode, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { posApi } from "@/api/services/pos";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { POSProductLookup } from "@/types/pos";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney, resolveMediaUrl } from "@/utils/format";
import { groupStyles, plainQuantity, scanned, stockOf, type CounterStyle } from "./styles";

interface CounterPiecesProps {
  warehouseId: string | undefined;
  currency: string;
  busy: boolean;
  onPick: (piece: POSProductLookup) => void;
}

/** The left of the counter: scan, search, or tap a photo. */
export function CounterPieces({ warehouseId, currency, busy, onPick }: CounterPiecesProps) {
  const { push } = useToast();
  const [typed, setTyped] = useState("");
  const [choosing, setChoosing] = useState<CounterStyle | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const query = useDebouncedValue(typed.trim(), 200);

  const pieces = useQuery({
    queryKey: ["pos-search", warehouseId, query],
    queryFn: () => posApi.searchProducts(query, warehouseId),
    // Without the warehouse every piece would say that it is sold out.
    enabled: !!warehouseId,
    placeholderData: (before) => before,
  });
  const styles = useMemo(() => groupStyles(pieces.data ?? []), [pieces.data]);

  const pick = (piece: POSProductLookup) => {
    onPick(piece);
    setTyped("");
    setChoosing(null);
    field.current?.focus();
  };

  // A scanner types faster than the list follows, so Enter asks for exactly what was typed.
  const enter = useMutation({
    mutationFn: async (text: string) => ({ text, piece: scanned(await posApi.searchProducts(text, warehouseId), text) }),
    onSuccess: ({ text, piece }) => {
      if (!piece) push({ variant: "error", title: `No single piece is “${text}”`, description: "Pick it from the list, or type more of its name." });
      else if (stockOf(piece) <= 0) push({ variant: "error", title: `${piece.display_name} is sold out` });
      else pick(piece);
    },
    onError: (err) => push({ variant: "error", title: "That was not found", description: friendlyErrorMessage(err) }),
  });

  return (
    <section aria-label="Pieces" className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim() && !enter.isPending) enter.mutate(typed.trim());
        }}
      >
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input
          ref={field}
          type="text"
          autoFocus
          aria-label="Scan a tag or search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Scan a tag, or type a name or SKU"
          className="h-13 w-full pr-12 pl-12 text-base"
        />
        <ScanBarcode aria-hidden className="pointer-events-none absolute top-1/2 right-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
      </form>

      <div className="min-h-0 flex-1 lg:-mx-1 lg:overflow-y-auto lg:px-1 lg:pb-1">
        {pieces.isError ? (
          <Alert variant="danger">{friendlyErrorMessage(pieces.error)}</Alert>
        ) : !pieces.data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
            ))}
          </div>
        ) : !styles.length ? (
          <div className="rounded-xl border border-slate-200 bg-surface shadow-card">
            {query ? (
              <EmptyState icon={Search} title={`Nothing matches “${query}”`} description="Try a shorter name, or the SKU on the tag." />
            ) : (
              <EmptyState icon={ScanBarcode} title="No pieces to sell yet" description="Add a product and its stock first. It shows up here right away." />
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {styles.map((style) => (
              <li key={style.id}>
                <StyleTile style={style} currency={currency} disabled={busy} onOpen={() => (style.pieces.length === 1 ? pick(style.pieces[0]) : setChoosing(style))} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={!!choosing} onClose={() => setChoosing(null)} title={choosing?.name ?? ""} description="Which one is it?" size="md">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {choosing?.pieces.map((piece) => {
            const left = stockOf(piece);
            return (
              <button
                key={piece.variant_id ?? piece.product_id}
                type="button"
                disabled={left <= 0 || busy}
                onClick={() => pick(piece)}
                className="flex min-h-18 flex-col items-start justify-center rounded-lg border border-slate-300 px-3.5 py-2.5 text-left transition-colors hover:border-brand-500 hover:bg-brand-50 disabled:cursor-not-allowed disabled:border-dashed disabled:border-slate-200 disabled:bg-transparent disabled:text-slate-400"
              >
                <span className={cn("text-base leading-tight font-semibold", left > 0 && "text-slate-900")}>{piece.options || "One size"}</span>
                <span className="mt-0.5 text-[13px] text-slate-500">
                  {left > 0 ? `${plainQuantity(left)} left` : "Sold out"}
                  {choosing.from !== choosing.to && ` · ${formatMoney(piece.unit_price, currency)}`}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </section>
  );
}

function StyleTile({ style, currency, disabled, onOpen }: { style: CounterStyle; currency: string; disabled: boolean; onOpen: () => void }) {
  const gone = style.left <= 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={gone || disabled}
      className={cn(
        "group flex h-full w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface text-left shadow-card transition-[border-color,box-shadow] hover:border-slate-400 hover:shadow-pop disabled:cursor-not-allowed disabled:hover:border-slate-200 disabled:hover:shadow-card",
        gone && "opacity-55",
      )}
    >
      <span className="relative block aspect-square w-full overflow-hidden bg-slate-100">
        {style.image ? (
          <img src={resolveMediaUrl(style.image)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span aria-hidden className="wide flex h-full items-center justify-center text-3xl font-semibold text-slate-300">
            {style.name.slice(0, 1).toUpperCase()}
          </span>
        )}
      </span>
      <span className="flex flex-1 flex-col gap-1 px-3 py-2.5">
        <span className="line-clamp-2 text-sm leading-snug font-medium text-slate-900">{style.name}</span>
        <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-sm font-semibold text-slate-900">
            {style.from !== style.to && <span className="font-normal text-slate-500">from </span>}
            {formatMoney(String(style.from), currency)}
          </span>
          <span className={cn("text-[13px]", !gone && style.left <= 3 ? "text-warning-700" : "text-slate-500")}>{gone ? "Sold out" : `${plainQuantity(style.left)} left`}</span>
        </span>
      </span>
    </button>
  );
}
