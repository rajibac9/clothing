import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { PieceName } from "@/components/patterns/PieceName";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { SearchInput } from "@/components/ui/SearchInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { StockCount, StockCountLine } from "@/types/inventory-count";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatDateTime, formatNumber } from "@/utils/format";

/** Counting on the shelf, phone in hand: every number is kept as soon as it is
 * typed. Finishing sets the stock to what was counted. */
export function StockCountPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [search, setSearch] = useState("");
  const [view, setView] = useState("");
  const [asking, setAsking] = useState<"finish" | "cancel" | null>(null);

  const key = ["stock-counts", "one", id];
  const { data: count, isLoading } = useQuery({ queryKey: key, queryFn: () => inventoryApi.getCount(id!) });
  const keep = (next: StockCount) => {
    queryClient.setQueryData(key, next);
    void queryClient.invalidateQueries({ queryKey: ["stock-counts"], refetchType: "none" });
  };

  const write = useMutation({
    // One after the other: two answers can't overwrite each other.
    scope: { id: `count-${id}` },
    mutationFn: ({ line, counted }: { line: StockCountLine; counted: string }) => inventoryApi.writeCounted(id!, [{ ...(line.variant_id ? { variant_id: line.variant_id } : { product_id: line.product_id }), counted_quantity: counted }]),
    onSuccess: keep,
    onError: (err) => push({ variant: "error", title: "That number wasn't kept", description: friendlyErrorMessage(err) }),
  });
  const end = useMutation({
    mutationFn: (how: "finish" | "cancel") => (how === "finish" ? inventoryApi.finishCount(id!) : inventoryApi.cancelCount(id!)),
    onSuccess: (next, how) => {
      keep(next);
      setAsking(null);
      if (how === "finish") void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      push({ variant: "success", title: how === "finish" ? "Stock is now what you counted" : "Count cancelled" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't do that", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !count) return <FullPageSpinner />;

  const done = count.status === "completed";
  const open = count.status === "draft" || count.status === "in_progress";
  const mayWrite = open && can(PERMISSIONS.inventoryCount.create);
  const counted = count.lines.filter((l) => l.counted_quantity !== null);
  const wrong = count.lines.filter((l) => Number(l.difference ?? 0) !== 0);
  const missing = wrong.reduce((sum, l) => sum + Math.max(0, -Number(l.difference)), 0);
  const extra = wrong.reduce((sum, l) => sum + Math.max(0, Number(l.difference)), 0);

  const views = done
    ? [
        { key: "wrong", label: "Didn't match", count: wrong.length },
        { key: "all", label: "Everything", count: count.lines.length },
      ]
    : [
        { key: "todo", label: "Still to count", count: count.lines.length - counted.length },
        { key: "all", label: "Everything", count: count.lines.length },
      ];
  const shownView = view || (done && wrong.length ? "wrong" : "all");
  const asked = search.trim().toLowerCase();
  const lines = count.lines
    .filter((l) => shownView === "all" || (shownView === "wrong" ? Number(l.difference ?? 0) !== 0 : l.counted_quantity === null))
    .filter((l) => !asked || `${l.product_name} ${l.sku}`.toLowerCase().includes(asked))
    .sort((a, b) => a.product_name.localeCompare(b.product_name, undefined, { numeric: true }));

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader
        title={`Count in ${count.warehouse_name}`}
        breadcrumbs={[{ label: "Stock counts", to: "/app/inventory/counts" }, { label: count.warehouse_name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={count.status} />
            <span>{formatDateTime(count.finalized_at ?? count.created_at)}</span>
            {count.notes && <span>{count.notes}</span>}
          </span>
        }
        action={
          open && (
            <>
              {can(PERMISSIONS.inventoryCount.finalize) && (
                <Button disabled={counted.length < count.lines.length || write.isPending} onClick={() => setAsking("finish")}>
                  Finish the count
                </Button>
              )}
              <MoreMenu actions={[mayWrite && { label: "Cancel this count", danger: true, onClick: () => setAsking("cancel") }]} />
            </>
          )
        }
      />

      {done ? (
        <Figures className="sm:grid-cols-3">
          <Figure label="Matched" value={formatNumber(count.lines.length - wrong.length)} note={`Out of ${formatNumber(count.lines.length)}`} />
          <Figure label="Pieces missing" value={formatNumber(missing)} warn={missing > 0} />
          <Figure label="Pieces extra" value={formatNumber(extra)} />
        </Figures>
      ) : (
        open && (
          <div>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-900">
                {formatNumber(counted.length)} of {formatNumber(count.lines.length)} counted
              </span>
              <span className="text-[13px] text-slate-500">{write.isPending ? "Saving..." : counted.length ? "Every number is saved" : "Numbers are saved as you type them"}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(counted.length / count.lines.length) * 100}%` }} />
            </div>
          </div>
        )
      )}

      <Tabs items={views} active={shownView} onChange={setView} />
      <SearchInput value={search} onChange={setSearch} placeholder="Find a piece or SKU" />

      <Card>
        <ul className="divide-y divide-slate-100 px-4 sm:px-5">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-4 py-2.5">
              <PieceName name={l.product_base_name ?? l.product_name} options={l.options} sku={l.sku} image={l.image_url} />
              {mayWrite ? <CountField key={l.counted_quantity ?? ""} line={l} onWrite={(value) => write.mutate({ line: l, counted: value })} /> : <Result line={l} done={done} />}
            </li>
          ))}
          {!lines.length && <li className="py-10 text-center text-sm text-slate-500">{asked ? "Nothing matches that." : shownView === "wrong" ? "Everything matched." : "Everything is counted. You can finish."}</li>}
        </ul>
      </Card>

      <ConfirmDialog
        open={!!asking}
        title={asking === "cancel" ? "Cancel this count?" : "Finish the count?"}
        description={asking === "cancel" ? "The numbers you wrote down are not used. Stock stays as it is." : "Stock is set to what you counted. Every difference is written in the stock history."}
        confirmLabel={asking === "cancel" ? "Cancel the count" : "Finish and update stock"}
        destructive={asking === "cancel"}
        loading={end.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => asking && end.mutate(asking)}
      />
    </div>
  );
}

function CountField({ line, onWrite }: { line: StockCountLine; onWrite: (value: string) => void }) {
  const before = line.counted_quantity === null ? "" : String(Number(line.counted_quantity));
  const [text, setText] = useState(before);
  const send = () => {
    if (text.trim() !== "" && text !== before && Number(text) >= 0) onWrite(text);
  };
  return (
    <input
      type="number"
      min="0"
      step="1"
      inputMode="numeric"
      aria-label={`Counted: ${line.product_name}`}
      placeholder="-"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={send}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        // The next empty shelf: no need to reach for it.
        const fields = [...document.querySelectorAll<HTMLInputElement>("main input[type=number]")];
        (fields[fields.indexOf(e.currentTarget) + 1] ?? e.currentTarget).focus();
        if (fields[fields.length - 1] === e.currentTarget) e.currentTarget.blur();
      }}
      className={cn("h-11 w-20 shrink-0 text-center text-base font-semibold", before && "text-success-700")}
    />
  );
}

function Result({ line, done }: { line: StockCountLine; done: boolean }) {
  const off = Number(line.difference ?? 0);
  return (
    <div className="shrink-0 text-right text-sm">
      <p className="font-medium text-slate-900">{line.counted_quantity === null ? "Not counted" : `${formatNumber(line.counted_quantity)} counted`}</p>
      {done && <p className={cn("text-[13px]", off < 0 ? "text-danger-600" : off > 0 ? "text-warning-700" : "text-slate-500")}>{off ? `${formatNumber(Math.abs(off))} ${off < 0 ? "missing" : "extra"}, ${formatNumber(line.expected_quantity ?? 0)} expected` : "Matches"}</p>}
    </div>
  );
}
