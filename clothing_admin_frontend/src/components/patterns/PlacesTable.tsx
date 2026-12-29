import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useQueryTrouble } from "@/hooks/useQueryTrouble";
import { Building2, type LucideIcon } from "lucide-react";

export interface Place {
  id: string;
  name: string;
  code?: string;
  city?: string;
  is_default?: boolean;
  is_active?: boolean;
}

interface PlacesTableProps<T extends Place> {
  places: T[] | undefined;
  icon?: LucideIcon;
  empty: { title: string; description: string };
  /** What is said under the name, next to the city. */
  note?: (place: T) => string;
  canChange: boolean;
  canStop: boolean;
  onEdit: (place: T) => void;
  onFirst: (place: T) => void;
  onStop: (place: T) => void;
}

/** Branches and warehouses: a name, where it is, and which one comes first. */
export function PlacesTable<T extends Place>({ places, icon: Icon = Building2, empty, note, canChange, canStop, onEdit, onFirst, onStop }: PlacesTableProps<T>) {
  const { waiting, failed } = useQueryTrouble();
  if (!places) return <Card className="p-5">{waiting || !failed.length ? <TableSkeleton cols={3} /> : <EmptyState icon={Icon} title="This didn't load" />}</Card>;
  if (!places.length) return <Card><EmptyState icon={Icon} {...empty} /></Card>;
  return (
    <Card>
      <ul className="divide-y divide-slate-100">
        {places.map((p) => (
          <li key={p.id} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
            <Icon aria-hidden className="h-5 w-5 shrink-0 text-slate-400" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                {p.name}
                {p.is_default && <Badge status="info">First choice</Badge>}
              </p>
              <p className="text-[13px] text-slate-500">{[note?.(p), p.city, p.code].filter(Boolean).join(" · ")}</p>
            </div>
            <StatusBadge value={p.is_active === false ? "inactive" : "active"} />
            <MoreMenu
              label={`More for ${p.name}`}
              actions={[
                canChange && { label: "Edit", onClick: () => onEdit(p) },
                canChange && !p.is_default && p.is_active !== false && { label: "Make it the first choice", onClick: () => onFirst(p) },
                canStop && p.is_active !== false && !p.is_default && { label: "Stop using it", danger: true, onClick: () => onStop(p) },
              ]}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
